# Submit pack — AlwaysTrue Cardano DevX

## One-liner

Three-house **DeskEscrow** on Cardano: Stark / Lannister / Targaryen lock ADA; Ice & Fire board stays off-chain; oracle settles the pot via ContractsLibrary `is_authorized`; platform takes a per-table rake. Same story as our Celo strip — money rail is ADA.

## Repo / demo

| | |
|--|--|
| Repo | https://github.com/rectinajh/counselors-table-desk-escrow |
| Team | Counselor's Table — H Jiang (@rectinajh) |
| First commit | `cardano-init` scaffold (Aiken + MeshJS + Yaci) |
| Script (preprod) | `addr_test1wzna7qflnrq2tcq6c3q94upvazwy2pex98lsrzql9efnvpsxv0nen` |
| Script hash | `a7df013f98c0a5e01ac4405af02ce89c45072629ff01881f2e533606` |
| Frontend | `just frontend` → http://localhost:5177 (paste `VITE_DEMETER_API_KEY`) |
| Hosted frontend | https://rectinajh.github.io/counselors-table-desk-escrow/ (after Pages workflow) |
| Settle explorer | https://preprod.cardanoscan.io/transaction/89846164bde5117dc590e0f74662738d299f9b085fb040d08d15d0da6634d39f |
| Refund explorer | https://preprod.cardanoscan.io/transaction/e3706f471f988ee51e90d66ec725ddab8788f50716c1e9279c285de3327e6d57 |

## Final form fields

```text
Repository URL: https://github.com/rectinajh/counselors-table-desk-escrow
Final commit SHA: `git rev-parse HEAD` (tip after last push; currently run before submit)
Hosted frontend (optional): https://rectinajh.github.io/counselors-table-desk-escrow/
```

**Deadline:** 2026-12-13 18:00 UTC. Only this SHA is judged.

## What was built this hackathon

- Aiken `desk_escrow` validator + positive/negative unit tests
- Compose ContractsLibrary `authorization.is_authorized` for oracle settle (+ owner refund)
- Mesh off-chain builders + Vitest + `preprod-live` / `preprod-refund` scripts
- Vite frontend Live preprod panel (external Demeter/Blockfrost key)
- Spec, pitch PDF, live evidence JSON

## Explicitly not in scope

Full three-player rules engine, UniApp client, Solana PM, Celo Hire/Altana — board stays off-chain.
