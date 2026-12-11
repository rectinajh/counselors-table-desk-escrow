# Submit pack — AlwaysTrue Cardano DevX

Portal: https://alwaystrue.io/hackathon  
Deadline: **2026-12-13 18:00 UTC** · only the Final-form SHA is judged.

Security notes: [`SECURITY.md`](SECURITY.md) · Human checklist: [`HUMAN_STEPS.md`](HUMAN_STEPS.md)

---

## One-liner

Three-house **DeskEscrow** on Cardano: Stark / Lannister / Targaryen lock ADA; Ice & Fire board stays off-chain; oracle settles the pot via ContractsLibrary `is_authorized`; platform takes a per-table rake. Same story as our Celo strip — money rail is ADA.

## Repo / demo

| | |
|--|--|
| Repo | https://github.com/rectinajh/counselors-table-desk-escrow |
| Team | Counselor's Table — H Jiang (@rectinajh) |
| First commit | `cardano-init` scaffold (Aiken + MeshJS + Yaci) |
| Script (preprod) | `addr_test1wqy7cw72ptkk204lwvzx4h3xt45k4w6yqvds2wzcu0yds3g27sz8k` |
| Script hash | `102e493a1e1fb3fdd026963e3be7390e80af41b3b4400250b47533d0` |
| Frontend | `just frontend` → http://localhost:5177 (paste `VITE_DEMETER_API_KEY`) |
| Hosted frontend | https://rectinajh.github.io/counselors-table-desk-escrow/ |
| Release video | https://github.com/rectinajh/counselors-table-desk-escrow/releases/tag/demo-v1 |
| Demo video | [`docs/assets/desk-escrow-demo.mp4`](assets/desk-escrow-demo.mp4) |
| Board screenshot | [`docs/assets/desk-escrow-board.jpg`](assets/desk-escrow-board.jpg) |
| Settle explorer | https://preprod.cardanoscan.io/transaction/cb0ae393c4dc935458a221659b4672c5340f2da8716c19d4020633813ae4c77c |
| Refund explorer | https://preprod.cardanoscan.io/transaction/dc935489cc9af3b278af3f204e15403fb0f1ddb6ba1cc91ab22fa093e79ed3f8 |

## Final form fields (paste)

```text
Repository URL: https://github.com/rectinajh/counselors-table-desk-escrow
Final commit SHA: 94878d5a5089e933d6b8bedeb9c714b9796930ca
Hosted frontend: https://rectinajh.github.io/counselors-table-desk-escrow/
```

> Tip at write time was `94878d5a5089e933d6b8bedeb9c714b9796930ca`. After any later push, re-run `git rev-parse HEAD` on the public repo and paste **that** SHA instead.

## Short description (≤280)

```text
Stark / Lannister / Targaryen lock ADA in DeskEscrow; Ice & Fire board stays off-chain; oracle settles the pot via ContractsLibrary is_authorized; platform takes per-table rake. cardano-init + preprod evidence.
```

## Full description (paste-ready)

```markdown
## Background

Friend tables already play Ice & Fire three-sided chess (Stark / Lannister / Targaryen). Money fights start when a house falls — today that is “trust me, send ADA”. Putting the whole rules engine on Cardano is overkill; putting **only the table stake** on-chain is enough.

Same Counselor's Table story as our Celo strip; this repo is the **ADA escrow rail** (hire / Altana stay on Celo). Demo board uses the same visual language as our Solana AI Tavern (circular three-camp BoardFace + wood pieces).

## Innovation

- **Escrow, not the game** — UTxO locks 3× stake; board never becomes a Plutus cost bomb
- **ContractsLibrary compose** — oracle settle (+ owner refund) via `authorization.is_authorized(VerificationKey)`
- **Thin DeFi rail** — per-table rake (`fee_bps`); reusable DeskEscrow shape across chains
- **Honest demo** — standard sanren opening (16×3 pieces on real display nodes); escrow only trusts deposits + oracle

## Solution

```text
Open → Deposit×3 → (off-chain board) → Settle { winner } + rake
```

| Layer | Mechanism |
|-------|-----------|
| DeskEscrow (Aiken) | Open / Deposit / Settle / Refund on preprod |
| Oracle | ContractsLibrary `is_authorized` |
| Mesh builders | Vitest + live `preprod-live` / `preprod-refund` scripts |
| Frontend | Vite + GitHub Pages; ▶ Run full demo |

Live evidence: open → deposit×3 → settle + refund txs in `docs/preprod-evidence.json`.
```

## What was built this hackathon

- Aiken `desk_escrow` validator + positive/negative unit tests
- Compose ContractsLibrary `authorization.is_authorized` for oracle settle (+ owner refund)
- Mesh off-chain builders + Vitest + `preprod-live` / `preprod-refund` scripts
- Vite frontend: Solana-parity three-camp board + full Open→Deposit×3→plies→Settle demo + Live preprod panel + CIP-30 Real preprod wallet panel
- Spec, pitch PDF, README (Background / Innovation / Solution + screenshot), live evidence JSON

## Explicitly not in scope

Full three-player rules engine, UniApp client, Solana PM, Celo Hire/Altana — board stays off-chain.
