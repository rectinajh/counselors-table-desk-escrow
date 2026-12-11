import { existsSync } from "node:fs";

import { config as loadDotenv } from "dotenv";
import { MeshWallet, UTxO, YaciProvider } from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import { hasBundledBlueprint } from "./contract.js";
import { DeskEscrowContract, feeOf, type Seat } from "./deskEscrow.js";
import { resolveNetwork, topupOnDevnet } from "./node.js";

// End-to-end DeskEscrow round-trip against a real local devnet (Yaci DevKit):
// open → deposit (Stark, Lannister, Targaryen) → oracle settle.
// Gated like the GiftCard suite: runs only when INDEXER_URL points at a live
// devnet and the on-chain blueprint is bundled; otherwise it skips so
// `just test` stays green without a devnet.

for (const path of ["../.env", ".env.local", ".env"]) {
  if (existsSync(path)) loadDotenv({ path, override: false });
}

const indexerUrl = (process.env.INDEXER_URL ?? "").trim();
const adminUrl = (process.env.YACI_ADMIN_URL ?? "http://localhost:10000").trim();
const canRun = indexerUrl !== "" && hasBundledBlueprint();
const requireDevnet = (process.env.CARDANO_INIT_REQUIRE_DEVNET ?? "").trim() !== "";

if (requireDevnet && indexerUrl !== "" && !hasBundledBlueprint()) {
  describe("DeskEscrow round-trip on a Yaci devnet", () => {
    it("must run under CARDANO_INIT_REQUIRE_DEVNET (devnet is live)", () => {
      throw new Error(
        "Devnet is live but no bundled blueprint — build the on-chain component first.",
      );
    });
  });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function poll<T>(
  fn: () => Promise<T>,
  ok: (v: T) => boolean,
  tries = 60,
  ms = 1000,
): Promise<T> {
  let last!: T;
  for (let i = 0; i < tries; i++) {
    last = await fn();
    if (ok(last)) return last;
    await wait(ms);
  }
  throw new Error("timed out waiting for the devnet to reach the expected state");
}

async function confirmed(provider: YaciProvider, txHash: string): Promise<UTxO[]> {
  for (let i = 0; i < 60; i++) {
    try {
      const utxos = await provider.fetchUTxOs(txHash);
      if (utxos.length > 0) return utxos;
    } catch {
      // not indexed yet
    }
    await wait(1000);
  }
  throw new Error(`tx ${txHash} was not confirmed on the devnet in time`);
}

function lovelace(u: UTxO): bigint {
  return BigInt(u.output.amount.find((a) => a.unit === "lovelace")?.quantity ?? "0");
}

async function fundedWallet(provider: YaciProvider): Promise<MeshWallet> {
  const brewed = MeshWallet.brew();
  const words = Array.isArray(brewed) ? brewed : String(brewed).split(" ");
  const wallet = new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: { type: "mnemonic", words },
  });
  await wallet.init();
  const address = await wallet.getChangeAddress();
  // Yaci topup amounts are in ADA. Small UTxO doubles as collateral.
  // Serialized + retried via topupOnDevnet (faucet UTxO is shared).
  await topupOnDevnet(provider, address, "10");
  await topupOnDevnet(provider, address, "200");
  await poll(
    () => provider.fetchAddressUTxOs(address),
    (utxos) => utxos.length >= 2,
  );
  return wallet;
}

async function signSubmit(
  built: { sign: () => Promise<{ submit: () => Promise<unknown> }> },
): Promise<string> {
  const signed = await built.sign();
  const res = (await signed.submit()) as string | { txHash?: string };
  const hash = typeof res === "string" ? res : res?.txHash;
  if (!hash) throw new Error("submit returned no txHash");
  return hash;
}

(canRun ? describe : describe.skip)("DeskEscrow round-trip on a Yaci devnet", () => {
  it("opens a table, takes three deposits, settles winner + platform fee", async () => {
    const provider = new YaciProvider(indexerUrl, adminUrl);
    // Sequential funding — even with faucet mutex, five parallel wallets
    // thrash the indexer for no gain on a local 1s-slot chain.
    const stark = await fundedWallet(provider);
    const lannister = await fundedWallet(provider);
    const targaryen = await fundedWallet(provider);
    const oracle = await fundedWallet(provider);
    const owner = await fundedWallet(provider);
    const seatWallets = [stark, lannister, targaryen] as const;
    const seatAddresses = (await Promise.all(
      seatWallets.map((w) => w.getChangeAddress()),
    )) as [string, string, string];
    const oracleAddress = await oracle.getChangeAddress();
    const ownerAddress = await owner.getChangeAddress();

    const network = await resolveNetwork(
      {
        network: "preview",
        networkId: 0,
        provider: { kind: "yaci", url: indexerUrl, adminUrl },
        mnemonic: [],
      },
      provider,
    );
    const contractFor = (wallet: MeshWallet) =>
      new DeskEscrowContract({ provider, network, wallet });

    const stake = 5_000_000n;
    const feeBps = 250;
    const desk = contractFor(owner);
    const { built: openBuilt, datum } = await desk.openTable({
      tableId: `devnet-${Date.now()}`,
      seatAddresses,
      stake,
      feeBps,
      feeAddress: ownerAddress,
      oracleAddress,
      ownerAddress,
      deadlineMs: Date.now() + 24 * 3600 * 1000,
    });
    const openTx = await signSubmit(openBuilt);
    await confirmed(provider, openTx);

    let current = datum;
    let deskUtxo = await desk.getDeskUtxo(openTx);
    expect(deskUtxo, "open should create the desk UTxO").toBeDefined();

    for (const seat of [0, 1, 2] as Seat[]) {
      const c = contractFor(seatWallets[seat]);
      const { built, datum: next } = await c.deposit(deskUtxo!, current, seat);
      const tx = await signSubmit(built);
      await confirmed(provider, tx);
      deskUtxo = await c.getDeskUtxo(tx);
      expect(deskUtxo, `deposit ${seat} should continue the desk UTxO`).toBeDefined();
      current = next;
    }
    expect(current.phase).toBe("Seated");
    expect(lovelace(deskUtxo!)).toBe(2_000_000n + stake * 3n);

    const settleBuilt = await contractFor(oracle).settle(deskUtxo!, current, 0, {
      winnerAddress: seatAddresses[0],
      feeAddress: ownerAddress,
    });
    const settleTx = await signSubmit(settleBuilt);
    const outs = await confirmed(provider, settleTx);

    const pot = stake * 3n;
    const fee = feeOf(pot, feeBps);
    const toWinner = outs.find(
      (u) => u.output.address === seatAddresses[0] && lovelace(u) === pot - fee,
    );
    expect(toWinner, "winner receives pot minus fee").toBeDefined();
    const toFee = outs.find(
      (u) => u.output.address === ownerAddress && lovelace(u) >= fee,
    );
    expect(toFee, "platform fee output").toBeDefined();
    const stillLocked = outs.find((u) => u.output.address === desk.scriptAddress());
    expect(stillLocked, "settle closes the desk").toBeUndefined();
  }, 300_000);
});
