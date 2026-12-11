# DeskEscrow — three-seat table-fee escrow

## Actors

- **Seats** Stark (0), Lannister (1), Targaryen (2): each deposits a fixed stake (Ice & Fire houses; same product story as the Celo DeskEscrow strip).
- **Oracle**: attests the off-chain endgame (sole winner).
- **Owner**: may refund an unfinished table before the deadline.
- **Platform**: receives `fee_bps` of the pot on settle.

## Assets

Native ADA (lovelace) only in V0.

## Validator

`desk_escrow.spend` (Aiken, Plutus V3).

### Datum

`table_id`, three seat pkhs, `stake`, `fee_bps`, `fee_pkh`, `oracle_pkh`, `owner_pkh`, `deadline`, `deposited` triple, `phase` (`Open` | `Seated` | `Closed`).

### Redeemers

| Redeemer | Rule |
|----------|------|
| `Deposit { seat }` | Seat signs; continuing UTxO = prior lock + stake; mark deposited; `Seated` when all three paid |
| `Settle { winner }` | Phase `Seated`; **ContractsLibrary** `is_authorized(VerificationKey(oracle))`; pay winner `3*stake - fee`, fee to `fee_pkh`; no continuing UTxO |
| `Refund` | After deadline, or owner-authorized before full seating; each deposited seat recovers `stake` |

## Invariants

1. Only the named seat can deposit for itself.
2. Settle requires the oracle credential (library authorization predicate).
3. Fee math is on-chain: `fee = pot * fee_bps / 10_000`.
4. Board / `legalMoves` never enter this script — off-chain only.

## Prior art / compose

- ContractsLibrary `authorization.is_authorized` (compose, not fork).
- Celo DeskEscrow narrative (Counselor's Table) — different chain; not copied bytecode.
- Cardano Portal Bet/Escrow templates — design prior art only; not submitted as this week's code.
