import { cst, TxWallet } from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import { hasBundledBlueprint } from "./contract.js";
import {
  DeskEscrowContract,
  depositRedeemer,
  feeOf,
  getBundledDeskEscrowValidator,
  pkhFromAddress,
  refundRedeemer,
  settleRedeemer,
  SEAT_LABELS,
  walletChangeAddress,
} from "./deskEscrow.js";

const bundled = hasBundledBlueprint();

describe("DeskEscrow off-chain", () => {
  it("labels the three houses", () => {
    expect(SEAT_LABELS).toEqual(["Stark", "Lannister", "Targaryen"]);
  });

  it("computes platform fee in bps", () => {
    // 3 × 5 ADA, 2.5% → 0.375 ADA
    expect(feeOf(15_000_000n, 250)).toBe(375_000n);
    expect(feeOf(15_000_000n, 0)).toBe(0n);
  });

  it("encodes redeemers as distinct Mesh constructors", () => {
    expect(JSON.stringify(depositRedeemer(0))).toContain('"alternative":0');
    expect(JSON.stringify(settleRedeemer(1))).toContain('"alternative":1');
    expect(JSON.stringify(refundRedeemer())).toContain('"alternative":2');
  });

  it.runIf(bundled)("bundles desk_escrow.spend from the blueprint", () => {
    const code = getBundledDeskEscrowValidator();
    expect(code.length).toBeGreaterThan(0);
  });

  it.runIf(bundled)("derives a testnet script address", () => {
    const contract = new DeskEscrowContract({
      provider: undefined as never,
      wallet: undefined as never,
      network: "preprod",
    });
    const addr = contract.scriptAddress();
    expect(addr.startsWith("addr_test")).toBe(true);
    expect(contract.scriptHash()).toMatch(/^[0-9a-f]{56}$/);
  });

  it("reads a bech32 change address from CIP-30 (hex) and Mesh (bech32) wallets", async () => {
    const bech32 =
      "addr_test1qz2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3jcu5d8ps7zex2k2xt3uqxgjqnnj83ws8lhrn648jjxtwq2ytjqp";
    const hex: string = cst.Address.fromBech32(bech32).toBytes();
    const cip30 = { getChangeAddress: async () => hex } as unknown as TxWallet;
    const mesh = { getChangeAddress: async () => bech32 } as unknown as TxWallet;
    expect(hex.startsWith("addr")).toBe(false);
    expect(await walletChangeAddress(cip30)).toBe(bech32);
    expect(await walletChangeAddress(mesh)).toBe(bech32);
    expect(pkhFromAddress(await walletChangeAddress(cip30))).toMatch(/^[0-9a-f]{56}$/);
  });
});
