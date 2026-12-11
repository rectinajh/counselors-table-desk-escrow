# DeskEscrow security notes

Scope: `on-chain/validators/desk_escrow.ak` (the only validator this project deploys). The gift-card validators come from the `cardano-init` scaffold, stay in the repo so the template's tests keep running, and are **not deployed**.

## Trust model

**Trusted:** the oracle key for endgame attestation (same role as a match referee), and the owner key for aborting a table before every seat has paid.  
**Not trusted:** clients, spectators, the board UI, and whoever opens the desk UTxO. Funds move only with the seat, oracle or owner signatures listed below.

## Threat model

| Asset / risk | Control |
|--------------|---------|
| Seat deposits | `Deposit` requires the named seat pkh in `extra_signatories`; the continuing UTxO must lock `prior + stake` and carry an identical datum except for that seat's flag |
| Double deposit | A seat already marked deposited cannot deposit again |
| Bad seat / winner index | `seat` and `winner` must be in `0..2` |
| Fake "already funded" desk | Opening is unvalidated (anyone can create a UTxO with any datum). `Deposit` and `Settle` both require `locked >= stake × deposited seats`, so a desk that claims deposits it never received cannot take new deposits or settle |
| Pot release | `Settle` only in `Seated` phase with all three seats paid, signed by the oracle via ContractsLibrary `is_authorized(VerificationKey(oracle))` |
| Underpaid winner / fee | `Settle` requires an output of `>= 3×stake − fee` to the winner pkh and `>= fee` to `fee_pkh`; `fee_bps` is fixed in the datum at open |
| Double satisfaction | Payout checks look at outputs by address, so the validator allows **exactly one desk input per transaction**; two desks cannot share one payout |
| Desk left behind | `Settle` and `Refund` forbid any continuing output at the script address |
| Early abort | `Refund` after the deadline (validity range lower bound), or owner-signed before all seats paid; each deposited seat gets `stake` back. An owner cannot refund a fully seated table before the deadline |
| Board / rules | Off-chain by design. The validator never judges moves; it only accounts for stake |

## Known limitations

- The oracle is a single key. A dishonest oracle can pick the wrong winner (it still cannot redirect funds to a non-seat or skip the fee). A multi-sig or threshold oracle is the natural next step and fits the same `is_authorized` predicate.
- There is no on-chain check at open time; clients must read the datum (`stake`, `fee_bps`, seat pkhs, deadline) before depositing. The frontend shows it before asking for a signature.

## Tests

`aiken check` runs 18 DeskEscrow tests; each negative test fails on the guard named in its title:

| Test | Guard hit |
|------|-----------|
| `deposit_without_seat_sig_fails` | seat signature |
| `deposit_underpays_lock_fails` | continuing lock `>= prior + stake` |
| `deposit_twice_same_seat_fails` | seat not yet deposited |
| `deposit_seat_out_of_range_fails` | `seat` in `0..2` |
| `deposit_into_undercollateralized_desk_fails` | `locked >= expected_locked` |
| `settle_while_open_fails` | phase `Seated` |
| `settle_without_oracle_fails` | oracle `is_authorized` |
| `settle_underpays_winner_fails` | winner output `>= pot − fee` |
| `settle_underpays_fee_fails` | fee output `>= fee` |
| `settle_winner_out_of_range_fails` | `winner` in `0..2` |
| `settle_closed_desk_fails` | phase `Seated` |
| `settle_two_desks_one_payout_fails` | single desk input |
| `refund_before_deadline_without_owner_fails` | deadline or owner |
| `refund_seated_by_owner_before_deadline_fails` | owner only before full seating |

Positive tests: `deposit_marks_seat`, `settle_pays_winner_and_fee`, `refund_after_deadline`, `refund_early_by_owner`.

The off-chain suite adds a Yaci devnet round-trip (`off-chain/src/deskEscrow.integration.test.ts`): open → three deposits → oracle settle, asserting the winner and fee outputs and that no desk UTxO remains.
