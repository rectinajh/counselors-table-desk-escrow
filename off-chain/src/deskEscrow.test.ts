import { describe, expect, it } from "vitest";

import { hasBundledBlueprint } from "./contract.js";
import {
  DeskEscrowContract,
  depositRedeemer,
  feeOf,
  getBundledDeskEscrowValidator,
  refundRedeemer,
  settleRedeemer,
  SEAT_LABELS,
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
});
