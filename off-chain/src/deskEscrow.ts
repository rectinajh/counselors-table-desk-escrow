import {
  BuiltTx,
  cst,
  IFetcher,
  ISubmitter,
  NetworkInput,
  mConStr0,
  mConStr1,
  mConStr2,
  guard,
  output,
  resolvePaymentKeyHash,
  resolveScriptHash,
  spend,
  stringToHex,
  TxBuilder,
  TxWallet,
  UTxO,
} from "@meshsdk/core";

import {
  Blueprint,
  bundledBlueprint,
  findValidator,
  LANGUAGE_VERSION,
} from "./contract.js";

/** Stark=0 · Lannister=1 · Targaryen=2 (Ice & Fire houses; same seats as Celo strip) */
export type Seat = 0 | 1 | 2;

export const SEAT_LABELS = ["Stark", "Lannister", "Targaryen"] as const;

export type DeskPhase = "Open" | "Seated" | "Closed";

/** Mirrors on-chain `DeskDatum` field intent (pkhs are 28-byte hex). */
export type DeskDatumFields = {
  tableIdHex: string;
  seats: [string, string, string];
  stake: bigint;
  feeBps: number;
  feePkh: string;
  oraclePkh: string;
  ownerPkh: string;
  deadlineMs: number;
  deposited: [boolean, boolean, boolean];
  phase: DeskPhase;
};

export type DeskEscrowProvider = IFetcher & ISubmitter;

export type DeskEscrowContractInput = {
  provider: DeskEscrowProvider;
  network: NetworkInput;
  wallet: TxWallet;
};

// Aiken Bool → Plutus Constr: False = 0, True = 1
const mBool = (b: boolean) => (b ? mConStr1([]) : mConStr0([]));

function phaseConstr(phase: DeskPhase) {
  if (phase === "Open") return mConStr0([]);
  if (phase === "Seated") return mConStr1([]);
  return mConStr2([]);
}

/** Encode DeskDatum as Mesh Constr (inline datum). */
export function encodeDeskDatum(d: DeskDatumFields) {
  return mConStr0([
    d.tableIdHex,
    [d.seats[0], d.seats[1], d.seats[2]],
    Number(d.stake),
    d.feeBps,
    d.feePkh,
    d.oraclePkh,
    d.ownerPkh,
    d.deadlineMs,
    [
      mBool(d.deposited[0]),
      mBool(d.deposited[1]),
      mBool(d.deposited[2]),
    ],
    phaseConstr(d.phase),
  ]);
}

export function depositRedeemer(seat: Seat) {
  return mConStr0([seat]);
}

export function settleRedeemer(winner: Seat) {
  return mConStr1([winner]);
}

export function refundRedeemer() {
  return mConStr2([]);
}

export function feeOf(pot: bigint, feeBps: number): bigint {
  return (pot * BigInt(feeBps)) / 10_000n;
}

export function pkhFromAddress(bech32: string): string {
  return resolvePaymentKeyHash(bech32);
}

/** Bech32 change address of any TxWallet: CIP-30 APIs answer in hex, Mesh wallets in bech32. */
export async function walletChangeAddress(wallet: TxWallet): Promise<string> {
  const raw = await wallet.getChangeAddress();
  if (raw.startsWith("addr")) return raw;
  const addr = cst.Address.fromString(raw);
  if (!addr) throw new Error(`unrecognised change address: ${raw}`);
  return addr.toBech32();
}

export function getDeskEscrowValidator(blueprint: Blueprint): string {
  return findValidator(blueprint, "desk_escrow.spend");
}

export function getBundledDeskEscrowValidator(): string {
  if (bundledBlueprint === null) {
    throw new Error(
      "No blueprint bundled. Run on-chain `just build` then off-chain `just build`.",
    );
  }
  return getDeskEscrowValidator(bundledBlueprint);
}

/**
 * Pure helpers + tx builders for three-seat DeskEscrow.
 * Open/deposit/settle/refund return UNSIGNED BuiltTx.
 */
export class DeskEscrowContract {
  private readonly provider: DeskEscrowProvider;
  private readonly wallet: TxWallet;
  private readonly builder: TxBuilder;
  private readonly compiledCode: string;

  constructor(input: DeskEscrowContractInput) {
    this.provider = input.provider;
    this.wallet = input.wallet;
    this.builder = new TxBuilder({
      network: input.network,
      provider: input.provider,
    });
    this.compiledCode = getBundledDeskEscrowValidator();
  }

  scriptAddress(): string {
    return this.builder.scriptAddress({
      code: this.compiledCode,
      version: LANGUAGE_VERSION,
    });
  }

  scriptHash(): string {
    return resolveScriptHash(this.compiledCode, LANGUAGE_VERSION);
  }

  openTable = async (params: {
    tableId: string;
    seatAddresses: [string, string, string];
    stake: bigint;
    feeBps: number;
    feeAddress: string;
    oracleAddress: string;
    ownerAddress: string;
    deadlineMs: number;
    parkingLovelace?: bigint;
  }): Promise<{ built: BuiltTx; datum: DeskDatumFields }> => {
    const parking = params.parkingLovelace ?? 2_000_000n;
    const seats: [string, string, string] = [
      pkhFromAddress(params.seatAddresses[0]),
      pkhFromAddress(params.seatAddresses[1]),
      pkhFromAddress(params.seatAddresses[2]),
    ];
    const datum: DeskDatumFields = {
      tableIdHex: stringToHex(params.tableId),
      seats,
      stake: params.stake,
      feeBps: params.feeBps,
      feePkh: pkhFromAddress(params.feeAddress),
      oraclePkh: pkhFromAddress(params.oracleAddress),
      ownerPkh: pkhFromAddress(params.ownerAddress),
      deadlineMs: params.deadlineMs,
      deposited: [false, false, false],
      phase: "Open",
    };
    const built = await this.builder.build(
      [
        output({
          address: this.scriptAddress(),
          value: { lovelace: parking },
          datum: { type: "inline", data: encodeDeskDatum(datum) },
          label: "desk",
        }),
      ],
      { payer: this.wallet },
    );
    return { built, datum };
  };

  deposit = async (
    deskUtxo: UTxO,
    current: DeskDatumFields,
    seat: Seat,
  ): Promise<{ built: BuiltTx; datum: DeskDatumFields }> => {
    if (current.deposited[seat]) throw new Error(`seat ${seat} already deposited`);
    const nextDep = [...current.deposited] as [boolean, boolean, boolean];
    nextDep[seat] = true;
    const all = nextDep.every(Boolean);
    const next: DeskDatumFields = {
      ...current,
      deposited: nextDep,
      phase: all ? "Seated" : "Open",
    };
    const prev = BigInt(
      deskUtxo.output.amount.find((a) => a.unit === "lovelace")?.quantity ?? "0",
    );
    const locked = prev + current.stake;
    const built = await this.builder.build(
      [
        // Seat must appear in required_signers → Plutus extra_signatories.
        guard.pubKey({ keyHash: current.seats[seat], label: "seat" }),
        spend.plutus({
          utxo: deskUtxo,
          script: { code: this.compiledCode, version: LANGUAGE_VERSION },
          redeemer: { data: depositRedeemer(seat) },
          label: "desk",
        }),
        output({
          address: this.scriptAddress(),
          value: { lovelace: locked },
          datum: { type: "inline", data: encodeDeskDatum(next) },
          label: "desk",
        }),
      ],
      { payer: this.wallet },
    );
    return { built, datum: next };
  };

  settle = async (
    deskUtxo: UTxO,
    current: DeskDatumFields,
    winner: Seat,
    addresses: { winnerAddress: string; feeAddress: string },
  ): Promise<BuiltTx> => {
    if (current.phase !== "Seated") throw new Error("table not fully seated");
    const pot = current.stake * 3n;
    const fee = feeOf(pot, current.feeBps);
    const payout = pot - fee;
    // Validator checks >= fee / >= payout; bump fee UTxO to protocol min-ADA.
    const feeOut = fee > 0n && fee < 1_000_000n ? 1_000_000n : fee;
    const outs = [
      output({
        address: addresses.winnerAddress,
        value: { lovelace: payout },
        label: "winner",
      }),
    ];
    if (fee > 0n) {
      outs.push(
        output({
          address: addresses.feeAddress,
          value: { lovelace: feeOut },
          label: "fee",
        }),
      );
    }
    return this.builder.build(
      [
        // Oracle must appear in required_signers for ContractsLibrary is_authorized.
        guard.pubKey({ keyHash: current.oraclePkh, label: "oracle" }),
        spend.plutus({
          utxo: deskUtxo,
          script: { code: this.compiledCode, version: LANGUAGE_VERSION },
          redeemer: { data: settleRedeemer(winner) },
          label: "desk",
        }),
        ...outs,
      ],
      { payer: this.wallet },
    );
  };

  refund = async (
    deskUtxo: UTxO,
    current: DeskDatumFields,
    seatAddresses: [string, string, string],
  ): Promise<BuiltTx> => {
    const outs = current.deposited.flatMap((yes, i) =>
      yes
        ? [
            output({
              address: seatAddresses[i as Seat],
              value: { lovelace: current.stake },
              label: `refund-${i}`,
            }),
          ]
        : [],
    );
    return this.builder.build(
      [
        // Owner early-refund path: required_signers → is_authorized(owner).
        guard.pubKey({ keyHash: current.ownerPkh, label: "owner" }),
        spend.plutus({
          utxo: deskUtxo,
          script: { code: this.compiledCode, version: LANGUAGE_VERSION },
          redeemer: { data: refundRedeemer() },
          label: "desk",
        }),
        ...outs,
      ],
      { payer: this.wallet },
    );
  };

  getDeskUtxo = async (txHash: string): Promise<UTxO | undefined> => {
    const utxos = await this.provider.fetchUTxOs(txHash);
    return utxos.find((u) => u.output.plutusData !== undefined);
  };
}
