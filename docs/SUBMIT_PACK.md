# Submit pack — AlwaysTrue Cardano DevX

## One-liner

Three-seat **DeskEscrow** on Cardano: Wei/Shu/Wu lock ADA, off-chain board decides the winner, oracle settles the pot, platform takes a per-table rake.

## Repo / demo

| | |
|--|--|
| Repo | https://github.com/rectinajh/counselors-table-desk-escrow |
| First commit | `cardano-init` scaffold (Aiken + MeshJS + Yaci) |
| Script (preprod / testnet) | `addr_test1wr55l0gkuvszf9nmh258qfpuvpqqxuk74fqf4c5xzmd327q6cutcs` |
| Frontend | `just frontend` → http://localhost:5177 |

## Final form fields

```text
Repository URL: https://github.com/rectinajh/counselors-table-desk-escrow
Final commit SHA: `b64b0eb7a4d6836345ff0863e3bbf5ed3f5ac1ac` (re-run git rev-parse HEAD at submit time)
Hosted frontend (optional): <Pages/Demeter URL if any>
```

## What was built this hackathon

- Aiken `desk_escrow` validator + unit tests
- Compose ContractsLibrary `authorization.is_authorized` for oracle settle
- Mesh off-chain builders + Vitest
- Vite demo UI (open → deposit×3 → simulate → settle+rake)
- Spec, pitch, preprod script address evidence

## Explicitly not in scope

Full three-player rules engine, UniApp client, Solana PM, Celo Hire/Altana — board stays off-chain.
