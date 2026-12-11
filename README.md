# Counselor's Table — DeskEscrow (Cardano)

Three houses lock ADA into a desk escrow: **Stark · Lannister · Targaryen**. The Ice & Fire board stays **off-chain**. When a house falls, an oracle settles the pot on Cardano; the platform takes a **per-table rake**.

<video src="https://github.com/rectinajh/counselors-table-desk-escrow/raw/main/docs/assets/desk-escrow-demo.mp4" controls playsinline width="100%" poster="docs/assets/desk-escrow-board.jpg">
  <a href="docs/assets/desk-escrow-demo.mp4">Watch demo video (~2 min)</a>
</video>

| | |
|---|---|
| Hosted demo | https://rectinajh.github.io/counselors-table-desk-escrow/ |
| Network | **preprod** |
| Script address | `addr_test1wqy7cw72ptkk204lwvzx4h3xt45k4w6yqvds2wzcu0yds3g27sz8k` |
| Script hash | `102e493a1e1fb3fdd026963e3be7390e80af41b3b4400250b47533d0` |
| Explorer | [script](https://preprod.cardanoscan.io/address/addr_test1wqy7cw72ptkk204lwvzx4h3xt45k4w6yqvds2wzcu0yds3g27sz8k) · [settle](https://preprod.cardanoscan.io/transaction/cb0ae393c4dc935458a221659b4672c5340f2da8716c19d4020633813ae4c77c) |
| Spec | [`spec/desk-escrow.md`](spec/desk-escrow.md) |
| Pitch | [`docs/pitch.pdf`](docs/pitch.pdf) |
| Evidence | [`docs/preprod-evidence.json`](docs/preprod-evidence.json) |

## How it works

```text
Stark / Lannister / Targaryen ──deposit ADA──► DeskEscrow UTxO
Off-chain board ──endgame──► oracle Settle { winner }
Settle ──► winner (3×stake − fee) + platform fee_bps
```

| Layer | Role |
|-------|------|
| **DeskEscrow (Aiken)** | `Open` → `Deposit { seat }` ×3 → `Settle { winner }` / `Refund` |
| **Oracle auth** | ContractsLibrary `is_authorized(VerificationKey)` |
| **Off-chain** | MeshJS builders + Vitest + Yaci / Demeter preprod |
| **Board (UI only)** | Moves never hit the chain; escrow only trusts deposits + oracle |

## Try it

1. Open the [hosted demo](https://rectinajh.github.io/counselors-table-desk-escrow/) (or `just frontend`).
2. Click **▶ Run full demo** for the simulated path, or connect a **preprod** CIP-30 wallet (~20 tADA from the [faucet](https://docs.cardano.org/cardano-testnets/tools/faucet)).
3. Wallet path: Connect → Open table → Deposit ×3 → Settle as oracle.

Hosted Pages proxies preprod (no project key to paste). Locally, set `VITE_DEMETER_API_KEY` or paste a Demeter / Blockfrost key.

## Quick start

```bash
# toolchain: aiken, just, node 22+
just build
just test
cp .env.example .env
# DEMETER_API_KEY=...   # optional for local live scripts / Vite
just frontend           # http://localhost:5177
```

## On-chain API

| Redeemer | Effect |
|----------|--------|
| `Deposit { seat }` | Seat signs; lock `stake`; `Seated` when all three paid |
| `Settle { winner }` | Oracle signs; pay winner + fee; close UTxO |
| `Refund` | After deadline (or owner before full seating); return deposits |

Seats: **0 Stark · 1 Lannister · 2 Targaryen**.

Security notes: [`docs/SECURITY.md`](docs/SECURITY.md).
