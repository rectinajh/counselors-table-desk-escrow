# Counselor's Table — DeskEscrow (Cardano)

> In Westeros, three houses sit at one table: **Stark · Lannister · Targaryen**. The Ice & Fire board stays **off-chain**. When a house falls, Cardano DeskEscrow pays the pot; the platform takes a **per-table rake**.  
> Submission for [AlwaysTrue Cardano DevX Hackathon](https://alwaystrue.io/hackathon) · payments & escrow wedge  
> (same product story as our [Celo strip](https://www.sanguoxiangqi.cn/celo-junshi/); money rail here is ADA on preprod).

![DeskEscrow full-flow demo — standard three-camp opening + Open → Deposit×3 → Settle](docs/assets/desk-escrow-board.jpg)

| | |
|---|---|
| Repo | https://github.com/rectinajh/counselors-table-desk-escrow |
| Team | **Counselor's Table** — H Jiang ([@rectinajh](https://github.com/rectinajh), rectinajh@gmail.com) |
| Scaffold | First commit = [`cardano-init`](https://github.com/input-output-hk/cardano-init) (Aiken + MeshJS + Yaci) |
| Network | **preprod** (see `.env.example`) |
| Script address | `addr_test1wzna7qflnrq2tcq6c3q94upvazwy2pex98lsrzql9efnvpsxv0nen` |
| Script hash (payment credential) | `a7df013f98c0a5e01ac4405af02ce89c45072629ff01881f2e533606` |
| Explorer | [script address](https://preprod.cardanoscan.io/address/addr_test1wzna7qflnrq2tcq6c3q94upvazwy2pex98lsrzql9efnvpsxv0nen) · [settle tx](https://preprod.cardanoscan.io/transaction/89846164bde5117dc590e0f74662738d299f9b085fb040d08d15d0da6634d39f) |
| Pitch | [`docs/pitch.pdf`](docs/pitch.pdf) · [`docs/pitch.md`](docs/pitch.md) |
| Live evidence | [`docs/preprod-evidence.json`](docs/preprod-evidence.json) |
| Hosted demo | https://rectinajh.github.io/counselors-table-desk-escrow/ |

## Background

Friend tables already play **Ice & Fire** three-sided chess (Stark / Lannister / Targaryen on a circular three-camp board). The fun is off-chain: legal moves, checks, eliminations. The pain starts when a house falls and someone has to get paid — today that is “trust me, send ADA” in a chat.

Putting the whole rules engine on Cardano would be slow, expensive, and unnecessary. Putting **only the table stake** on-chain is enough: lock deposits when seats sit, release once when an oracle signs the winner.

This strip is the Cardano money rail for the same Counselor's Table story we already ship on [Celo](https://www.sanguoxiangqi.cn/celo-junshi/) (hire / Altana stay there). Visual language of the demo board matches our Solana AI Tavern (BoardFace grid + wood pieces).

## Innovation

| Idea | Why it matters |
|------|----------------|
| **Escrow, not the game** | UTxO locks 3× stake; the board never becomes a Plutus cost bomb |
| **ContractsLibrary compose** | Oracle (and owner refund) via `authorization.is_authorized(VerificationKey)` — library predicate, not a bespoke auth fork |
| **Thin DeFi rail** | Same DeskEscrow shape across chains; Cardano wedge = ADA deposits + per-table rake |
| **Honest demo** | Frontend shows a real three-camp opening (16×3 pieces on `OPT_CIRCLE_XY`); escrow still only trusts seat deposits + oracle settle |

```text
Stark / Lannister / Targaryen ──deposit ADA──► DeskEscrow UTxO
Off-chain board ──endgame──► oracle Settle { winner }
Settle ──► winner (3×stake − fee) + platform fee_bps
```

**Problem we solve:** who gets paid when a house falls? → on-chain escrow instead of “trust me, send ADA”.

## Solution

| Layer | Mechanism |
|-------|-----------|
| **DeskEscrow (Aiken)** | `Open` → `Deposit { seat }` ×3 → `Settle { winner }` / `Refund` |
| **Oracle auth** | ContractsLibrary `is_authorized` on the settle (and owner) keys |
| **Off-chain builders** | MeshJS builders + Vitest; live scripts against Demeter preprod |
| **Board (UI only)** | Ice & Fire three-camp face · standard sanren opening · moves never hit the chain |
| **Not in V0** | Hire fees, Altana sessions, ERC-8004 (Celo strip) |

Click **▶ Run full demo** on the hosted frontend: Open → Deposit×3 → board plies → Settle + rake, then Connect preprod to read live UTxOs / settle height.

## Built during this hackathon (score this)

- Aiken `desk_escrow` validator + unit tests (`aiken check`)
- Compose **ContractsLibrary** `is_authorized` for oracle settle
- Mesh off-chain builders + Vitest (`off-chain/src/deskEscrow.ts`)
- Vite frontend against **preprod** (`just frontend` + `VITE_DEMETER_API_KEY`)
- Full-flow demo: three-house board + Open → Deposit×3 → plies → Settle+rake
- Spec, pitch PDF, live open → deposit×3 → settle / refund evidence on preprod

**Pre-existing / not scored:** the gift-card example shipped by `cardano-init` (kept so `just test` stays green). Off-chain three-player rules live in a separate product — not copied into this repo as “new” code.

## Quick start

```bash
# toolchain: aiken, just, node 22+
just build
just test          # on-chain + off-chain; Yaci e2e runs if yaci-devkit is installed
cp .env.example .env
# DEMETER_API_KEY=...          # Demeter Flexible / Blockfrost-compatible
# Also for Vite: VITE_DEMETER_API_KEY=...
just frontend      # http://localhost:5177 — ▶ Run full demo
```

## On-chain API (summary)

| Redeemer | Effect |
|----------|--------|
| `Deposit { seat }` | Seat signs; lock `stake`; mark deposited; `Seated` when all three paid |
| `Settle { winner }` | Oracle signs; pay winner + fee; close UTxO |
| `Refund` | After deadline (or owner before full seating); return deposits |

Seats: **0 Stark · 1 Lannister · 2 Targaryen**. Spec: [`spec/desk-escrow.md`](spec/desk-escrow.md) · Evidence: [`docs/preprod-evidence.json`](docs/preprod-evidence.json)

## ContractsLibrary

```toml
# on-chain/aiken.toml
[[dependencies]]
name = "input-output-hk/contracts-library-aiken"
version = "v0.2.0"
source = "github"
```

Escrow is still a [library candidate](https://github.com/input-output-hk/contracts-library/issues/6); we **compose** the shipped authorization predicate into a three-seat game escrow.

## Submit checklist

See [`docs/HUMAN_STEPS.md`](docs/HUMAN_STEPS.md) · [`docs/SUBMIT_PACK.md`](docs/SUBMIT_PACK.md) · [`docs/JUDGE_REVIEW.md`](docs/JUDGE_REVIEW.md).

Final form needs: this repo URL + **final commit SHA** by **2026-12-13 18:00 UTC**.
