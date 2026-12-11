# Judge self-score — AlwaysTrue criteria

| Criterion | Notes |
|-----------|--------|
| Technical execution | cardano-init monorepo; Aiken V3 validator; Mesh builders; `just build` / `just test` green; live preprod txs |
| Innovation | Ice & Fire three-house pot (Stark/Lannister/Targaryen) with platform rake — same Counselor's Table story as Celo; fun board off-chain, money on Cardano; ContractsLibrary `is_authorized` composed into settle |
| Completion | Open → deposit×3 → settle + refund; Solana-parity three-camp board + ▶ full demo; Vite Live preprod; README Background/Innovation/Solution + screenshot; spec + pitch |
| Security | See threat model below |
| Tools | **cardano-init** first commit; **contracts-library-aiken** `is_authorized` composed into DeskEscrow settle/refund |

Only new hackathon work is scored. Gift-card scaffold example retained for `just test` compatibility; DeskEscrow is the product.

## Threat model (Security)

| Asset | Control |
|-------|---------|
| Seat deposits | `Deposit` requires the named seat pkh in `extra_signatories`; continuing UTxO must lock `prior + stake` |
| Pot release | `Settle` only in `Seated` phase; ContractsLibrary `is_authorized(VerificationKey(oracle))` |
| Early abort | `Refund` after deadline **or** owner-authorized before all seats paid; each deposited seat recovers `stake` |
| Board / rules | Explicitly **off-chain** — validators never trust move validity; only stake accounting |
| Platform rake | `fee_bps` fixed at open; settle pays `>= fee` to `fee_pkh` and `>= pot − fee` to winner |

**Trusted:** oracle honesty for endgame attestation (same class as a match referee).  
**Not trusted:** clients, spectators, board UI — they cannot unlock without oracle/owner/seat signatures as coded.

Negative Aiken tests cover: deposit without seat sig, underpaid lock, settle while still `Open`, settle without oracle.
