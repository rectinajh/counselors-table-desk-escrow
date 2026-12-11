# Test evidence

## On-chain (`aiken check`)

23 checks, 0 errors — 18 DeskEscrow tests (14 negative) plus scaffold gift-card tests.

Hardening added during the hackathon:

- exactly one desk input per transaction (blocks double satisfaction)
- `Deposit` requires `locked >= stake × deposited seats` (blocks under-collateralized desks)

## Off-chain (`npm test` in `off-chain/`)

8 unit tests pass. Integration suites run when `INDEXER_URL` points at a live Yaci store (`deskEscrow.integration.test.ts`, gift-card suite).

## Preprod (Demeter)

Hardened validator redeployed:

| | |
|--|--|
| Script | `addr_test1wqy7cw72ptkk204lwvzx4h3xt45k4w6yqvds2wzcu0yds3g27sz8k` |
| Hash | `102e493a1e1fb3fdd026963e3be7390e80af41b3b4400250b47533d0` |
| 3-wallet open→deposit×3→settle | see `preprod-evidence.json` → `transactions` |
| Owner early refund | `transactions.refund` |
| CIP-30 solo table | `cip30SoloTable` (strict CIP-30 shim; same path as the frontend wallet panel) |

## Frontend

`npm run build` green with Mesh 2.0.1 + node polyfills. Wallet panel is a lazy chunk so the simulated demo stays small.

## Yaci devnet

`off-chain/src/deskEscrow.integration.test.ts` is wired and gated on `INDEXER_URL`.
`yaci-devkit` is installed; `devnet/scripts/devnet-test.sh` waits up to 900s for first-boot component downloads.

Local component cache (under `~/.yaci-cli/components/`) holds complete `yaci-store` n2c/all, ogmios, kupo, and yano. After first boot, `just test-integration` is green: smoke ✓ and off-chain **10/10** (DeskEscrow + GiftCard round-trips on the ephemeral Yaci cluster). Faucet topups are serialized/retried so parallel wallets do not collide. **Preprod** open→deposit×3→settle + CIP-30 solo table above remains the public live e2e evidence for submission.
