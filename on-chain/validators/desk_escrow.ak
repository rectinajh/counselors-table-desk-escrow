//// Three-seat table-fee escrow for Counselor's Table
//// (Stark / Lannister / Targaryen — Ice & Fire houses).
////
//// Board stays off-chain. This validator only locks per-seat stake and
//// releases the pot on an oracle-attested endgame, taking a platform fee.
////
//// Authorization for settle reuses ContractsLibrary's pluggable
//// `is_authorized` predicate (VerificationKey → extra_signatories).

use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{
  Address, Script, VerificationKey, from_script, from_verification_key,
}
use aiken/interval.{Finite, after as interval_after}
use cardano/assets.{from_lovelace, lovelace_of}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction,
  ValidityRange, find_input, placeholder,
}
use contracts_library/authorization.{is_authorized}
use helpers.{mock_output_reference}

/// Seat index: 0 = Stark, 1 = Lannister, 2 = Targaryen.
pub type Seat =
  Int

/// Lifecycle of one table UTxO.
pub type Phase {
  Open
  Seated
  Closed
}

/// Inline datum held at the desk-escrow script address.
pub type DeskDatum {
  /// Opaque table id (hash of open parameters).
  table_id: ByteArray,
  /// Payment key hashes of the three seats, fixed at open.
  seats: (VerificationKeyHash, VerificationKeyHash, VerificationKeyHash),
  /// Per-seat stake in lovelace.
  stake: Int,
  /// Platform fee in basis points (e.g. 250 = 2.5%).
  fee_bps: Int,
  /// Where the platform fee is paid on settle.
  fee_pkh: VerificationKeyHash,
  /// Oracle that may attest the endgame.
  oracle_pkh: VerificationKeyHash,
  /// Owner / house (optional approve path reserved; signs refunds early).
  owner_pkh: VerificationKeyHash,
  /// POSIX ms after which unfinished tables may be refunded.
  deadline: Int,
  /// Which seats have deposited.
  deposited: (Bool, Bool, Bool),
  phase: Phase,
}

pub type Redeemer {
  /// Seat `n` deposits exactly `stake` lovelace into the continuing UTxO.
  Deposit { seat: Seat }
  /// Oracle-attested sole winner. Pays winner the pot minus fee, fee to fee_pkh.
  Settle { winner: Seat }
  /// After deadline (or before all seated with owner sig): return each deposit.
  Refund
}

fn seat_pkh(d: DeskDatum, seat: Seat) -> VerificationKeyHash {
  expect seat >= 0 && seat <= 2
  let (a, b, c) = d.seats
  when seat is {
    0 -> a
    1 -> b
    _ -> c
  }
}

fn deposited_at(d: DeskDatum, seat: Seat) -> Bool {
  let (a, b, c) = d.deposited
  when seat is {
    0 -> a
    1 -> b
    _ -> c
  }
}

fn set_deposited(d: DeskDatum, seat: Seat) -> (Bool, Bool, Bool) {
  let (a, b, c) = d.deposited
  when seat is {
    0 -> (True, b, c)
    1 -> (a, True, c)
    _ -> (a, b, True)
  }
}

fn all_deposited(d: DeskDatum) -> Bool {
  let (a, b, c) = d.deposited
  a && b && c
}

fn count_deposited(d: DeskDatum) -> Int {
  let (a, b, c) = d.deposited
  (if a { 1 } else { 0 }) + (if b { 1 } else { 0 }) + (if c { 1 } else { 0 })
}

fn expected_locked(d: DeskDatum) -> Int {
  d.stake * count_deposited(d)
}

fn fee_of(pot: Int, fee_bps: Int) -> Int {
  pot * fee_bps / 10_000
}

fn pkh_address(pkh: VerificationKeyHash) -> Address {
  from_verification_key(pkh)
}

fn has_pkh_output(outputs: List<Output>, pkh: VerificationKeyHash, min_lovelace: Int) -> Bool {
  list.any(
    outputs,
    fn(o: Output) {
      when o.address.payment_credential is {
        VerificationKey(h) -> h == pkh && lovelace_of(o.value) >= min_lovelace
        Script(_) -> False
      }
    },
  )
}

fn continuing_output(
  outputs: List<Output>,
  self_addr: Address,
) -> Option<Output> {
  list.find(
    outputs,
    fn(o: Output) { o.address == self_addr },
  )
}

fn must_inline_datum(output: Output) -> DeskDatum {
  expect InlineDatum(raw) = output.datum
  expect d: DeskDatum = raw
  d
}

fn after_deadline(range: ValidityRange, deadline: Int) -> Bool {
  when range.lower_bound.bound_type is {
    Finite(ms) -> ms >= deadline
    _ -> False
  }
}

/// Own-input must be present; returns (self input, its output address).
fn own(tx: Transaction, self: OutputReference) -> (Input, Address) {
  expect Some(input) = find_input(tx.inputs, self)
  (input, input.output.address)
}

/// Payout checks are per-address, so two desks spent together could share one
/// payout (double satisfaction). Allow exactly one desk input per transaction.
fn single_desk_input(inputs: List<Input>, self_addr: Address) -> Bool {
  list.count(inputs, fn(i: Input) { i.output.address == self_addr }) == 1
}

validator desk_escrow {
  spend(
    datum_opt: Option<DeskDatum>,
    redeemer: Redeemer,
    self: OutputReference,
    tx: Transaction,
  ) {
    expect Some(datum) = datum_opt
    let (own_in, self_addr) = own(tx, self)
    let Transaction {
      inputs,
      outputs,
      extra_signatories,
      validity_range,
      withdrawals,
      ..
    } = tx
    let locked = lovelace_of(own_in.output.value)
    expect single_desk_input(inputs, self_addr)

    when redeemer is {
      Deposit { seat } -> {
        expect seat >= 0 && seat <= 2
        expect datum.phase == Open
        expect !deposited_at(datum, seat)
        // Opening is unvalidated, so never deposit into an under-collateralized desk.
        expect locked >= expected_locked(datum)
        expect list.has(extra_signatories, seat_pkh(datum, seat))
        // Continuing UTxO must hold previous lock + this seat's stake.
        expect Some(cont) = continuing_output(outputs, self_addr)
        let next = must_inline_datum(cont)
        let expect_lock = locked + datum.stake
        expect lovelace_of(cont.value) >= expect_lock
        expect next.table_id == datum.table_id
        expect next.seats == datum.seats
        expect next.stake == datum.stake
        expect next.fee_bps == datum.fee_bps
        expect next.fee_pkh == datum.fee_pkh
        expect next.oracle_pkh == datum.oracle_pkh
        expect next.owner_pkh == datum.owner_pkh
        expect next.deadline == datum.deadline
        expect next.deposited == set_deposited(datum, seat)
        expect next.phase == if all_deposited(next) { Seated } else { Open }
        True
      }

      Settle { winner } -> {
        expect winner >= 0 && winner <= 2
        expect datum.phase == Seated
        expect all_deposited(datum)
        expect locked >= expected_locked(datum)
        // ContractsLibrary authorization: oracle VerificationKey in signatories.
        expect
          is_authorized(
            VerificationKey(datum.oracle_pkh),
            extra_signatories,
            withdrawals,
          )
        let pot = datum.stake * 3
        let fee = fee_of(pot, datum.fee_bps)
        let winner_pay = pot - fee
        expect has_pkh_output(outputs, seat_pkh(datum, winner), winner_pay)
        expect fee == 0 || has_pkh_output(outputs, datum.fee_pkh, fee)
        // No continuing desk UTxO.
        expect continuing_output(outputs, self_addr) == None
        True
      }

      Refund -> {
        expect datum.phase != Closed
        let timed_out = after_deadline(validity_range, datum.deadline)
        let owner_ok =
          is_authorized(
            VerificationKey(datum.owner_pkh),
            extra_signatories,
            withdrawals,
          )
        expect timed_out || (owner_ok && !all_deposited(datum))
        // Each deposited seat gets its stake back.
        let (a, b, c) = datum.deposited
        let (pa, pb, pc) = datum.seats
        expect !a || has_pkh_output(outputs, pa, datum.stake)
        expect !b || has_pkh_output(outputs, pb, datum.stake)
        expect !c || has_pkh_output(outputs, pc, datum.stake)
        expect continuing_output(outputs, self_addr) == None
        True
      }
    }
  }

  else(_) {
    fail
  }
}

// --------------------------------- TESTS --------------------------------------

const pkh_a =
  #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const pkh_b =
  #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
const pkh_c =
  #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
const pkh_fee =
  #"fefefefefefefefefefefefefefefefefefefefefefefefefefefefe"
const pkh_oracle =
  #"01010101010101010101010101010101010101010101010101010101"
const pkh_owner =
  #"02020202020202020202020202020202020202020202020202020202"
const script_hash =
  #"11111111111111111111111111111111111111111111111111111111"

fn sample_datum(deposited: (Bool, Bool, Bool), phase: Phase) -> DeskDatum {
  DeskDatum {
    table_id: #"deadbeef",
    seats: (pkh_a, pkh_b, pkh_c),
    stake: 5_000_000,
    fee_bps: 250,
    fee_pkh: pkh_fee,
    oracle_pkh: pkh_oracle,
    owner_pkh: pkh_owner,
    deadline: 1_000_000,
    deposited,
    phase,
  }
}

fn out_to(pkh: VerificationKeyHash, lovelace: Int) -> Output {
  Output {
    address: pkh_address(pkh),
    value: from_lovelace(lovelace),
    datum: NoDatum,
    reference_script: None,
  }
}

fn script_out(addr: Address, lovelace: Int, d: DeskDatum) -> Output {
  Output {
    address: addr,
    value: from_lovelace(lovelace),
    datum: InlineDatum(d),
    reference_script: None,
  }
}

test deposit_marks_seat() {
  let self = mock_output_reference(0)
  let datum = sample_datum((False, False, False), Open)
  let script_addr = from_script(script_hash)
  let own_in =
    Input {
      output_reference: self,
      output: Output {
        address: script_addr,
        value: from_lovelace(2_000_000),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let next = DeskDatum { ..datum, deposited: (True, False, False), phase: Open }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_in],
      outputs: [script_out(script_addr, 7_000_000, next)],
      extra_signatories: [pkh_a],
    }
  desk_escrow.spend(Some(datum), Deposit { seat: 0 }, self, tx)
}

test deposit_without_seat_sig_fails() fail {
  let self = mock_output_reference(0)
  let datum = sample_datum((False, False, False), Open)
  let script_addr = from_script(script_hash)
  let own_in =
    Input {
      output_reference: self,
      output: Output {
        address: script_addr,
        value: from_lovelace(2_000_000),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let next = DeskDatum { ..datum, deposited: (True, False, False), phase: Open }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_in],
      outputs: [script_out(script_addr, 7_000_000, next)],
      extra_signatories: [],
    }
  desk_escrow.spend(Some(datum), Deposit { seat: 0 }, self, tx)
}

test deposit_underpays_lock_fails() fail {
  let self = mock_output_reference(0)
  let datum = sample_datum((False, False, False), Open)
  let script_addr = from_script(script_hash)
  let own_in =
    Input {
      output_reference: self,
      output: Output {
        address: script_addr,
        value: from_lovelace(2_000_000),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let next = DeskDatum { ..datum, deposited: (True, False, False), phase: Open }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_in],
      // 2M + 5M stake expected; only continue with 2M
      outputs: [script_out(script_addr, 2_000_000, next)],
      extra_signatories: [pkh_a],
    }
  desk_escrow.spend(Some(datum), Deposit { seat: 0 }, self, tx)
}

test settle_while_open_fails() fail {
  let self = mock_output_reference(0)
  let datum = sample_datum((True, True, False), Open)
  let script_addr = from_script(script_hash)
  let pot = 10_000_000
  let fee = 250_000
  let own_in =
    Input {
      output_reference: self,
      output: Output {
        address: script_addr,
        value: from_lovelace(pot),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_in],
      outputs: [out_to(pkh_a, pot - fee), out_to(pkh_fee, fee)],
      extra_signatories: [pkh_oracle],
    }
  desk_escrow.spend(Some(datum), Settle { winner: 0 }, self, tx)
}

test settle_pays_winner_and_fee() {
  let self = mock_output_reference(0)
  let datum = sample_datum((True, True, True), Seated)
  let script_addr = from_script(script_hash)
  let pot = 15_000_000
  let fee = 375_000
  let own_in =
    Input {
      output_reference: self,
      output: Output {
        address: script_addr,
        value: from_lovelace(pot),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_in],
      outputs: [out_to(pkh_a, pot - fee), out_to(pkh_fee, fee)],
      extra_signatories: [pkh_oracle],
    }
  desk_escrow.spend(Some(datum), Settle { winner: 0 }, self, tx)
}

test settle_without_oracle_fails() fail {
  let self = mock_output_reference(0)
  let datum = sample_datum((True, True, True), Seated)
  let script_addr = from_script(script_hash)
  let pot = 15_000_000
  let fee = 375_000
  let own_in =
    Input {
      output_reference: self,
      output: Output {
        address: script_addr,
        value: from_lovelace(pot),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_in],
      outputs: [out_to(pkh_a, pot - fee), out_to(pkh_fee, fee)],
      extra_signatories: [],
    }
  desk_escrow.spend(Some(datum), Settle { winner: 0 }, self, tx)
}

fn desk_in(self: OutputReference, lovelace: Int, d: DeskDatum) -> Input {
  Input {
    output_reference: self,
    output: script_out(from_script(script_hash), lovelace, d),
  }
}

fn settle_tx(own_in: Input, outputs: List<Output>) -> Transaction {
  Transaction {
    ..placeholder,
    inputs: [own_in],
    outputs: outputs,
    extra_signatories: [pkh_oracle],
  }
}

test deposit_twice_same_seat_fails() fail {
  let self = mock_output_reference(0)
  let datum = sample_datum((True, False, False), Open)
  let next = DeskDatum { ..datum, deposited: (True, False, False) }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [desk_in(self, 7_000_000, datum)],
      outputs: [script_out(from_script(script_hash), 12_000_000, next)],
      extra_signatories: [pkh_a],
    }
  desk_escrow.spend(Some(datum), Deposit { seat: 0 }, self, tx)
}

test deposit_seat_out_of_range_fails() fail {
  let self = mock_output_reference(0)
  let datum = sample_datum((False, False, False), Open)
  let next = DeskDatum { ..datum, deposited: (False, False, True) }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [desk_in(self, 2_000_000, datum)],
      outputs: [script_out(from_script(script_hash), 7_000_000, next)],
      extra_signatories: [pkh_c],
    }
  desk_escrow.spend(Some(datum), Deposit { seat: 3 }, self, tx)
}

test deposit_into_undercollateralized_desk_fails() fail {
  // Desk opened claiming two seats paid, but only parking ADA is locked.
  let self = mock_output_reference(0)
  let datum = sample_datum((True, True, False), Open)
  let next = DeskDatum { ..datum, deposited: (True, True, True), phase: Seated }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [desk_in(self, 2_000_000, datum)],
      outputs: [script_out(from_script(script_hash), 7_000_000, next)],
      extra_signatories: [pkh_c],
    }
  desk_escrow.spend(Some(datum), Deposit { seat: 2 }, self, tx)
}

test settle_underpays_winner_fails() fail {
  let self = mock_output_reference(0)
  let datum = sample_datum((True, True, True), Seated)
  let tx =
    settle_tx(
      desk_in(self, 15_000_000, datum),
      [out_to(pkh_a, 14_000_000), out_to(pkh_fee, 375_000)],
    )
  desk_escrow.spend(Some(datum), Settle { winner: 0 }, self, tx)
}

test settle_underpays_fee_fails() fail {
  let self = mock_output_reference(0)
  let datum = sample_datum((True, True, True), Seated)
  let tx =
    settle_tx(
      desk_in(self, 15_000_000, datum),
      [out_to(pkh_a, 14_625_000), out_to(pkh_fee, 100_000)],
    )
  desk_escrow.spend(Some(datum), Settle { winner: 0 }, self, tx)
}

test settle_winner_out_of_range_fails() fail {
  let self = mock_output_reference(0)
  let datum = sample_datum((True, True, True), Seated)
  let tx =
    settle_tx(
      desk_in(self, 15_000_000, datum),
      [out_to(pkh_c, 14_625_000), out_to(pkh_fee, 375_000)],
    )
  desk_escrow.spend(Some(datum), Settle { winner: 3 }, self, tx)
}

test settle_closed_desk_fails() fail {
  let self = mock_output_reference(0)
  let datum = sample_datum((True, True, True), Closed)
  let tx =
    settle_tx(
      desk_in(self, 15_000_000, datum),
      [out_to(pkh_a, 14_625_000), out_to(pkh_fee, 375_000)],
    )
  desk_escrow.spend(Some(datum), Settle { winner: 0 }, self, tx)
}

test settle_two_desks_one_payout_fails() fail {
  // Double satisfaction: two seated desks, one winner + fee output pair.
  let self = mock_output_reference(0)
  let other = mock_output_reference(1)
  let datum = sample_datum((True, True, True), Seated)
  let tx =
    Transaction {
      ..placeholder,
      inputs: [desk_in(self, 15_000_000, datum), desk_in(other, 15_000_000, datum)],
      outputs: [out_to(pkh_a, 14_625_000), out_to(pkh_fee, 375_000)],
      extra_signatories: [pkh_oracle],
    }
  desk_escrow.spend(Some(datum), Settle { winner: 0 }, self, tx)
}

test refund_before_deadline_without_owner_fails() fail {
  let self = mock_output_reference(0)
  let datum = sample_datum((True, False, False), Open)
  let tx =
    Transaction {
      ..placeholder,
      inputs: [desk_in(self, 7_000_000, datum)],
      outputs: [out_to(pkh_a, 5_000_000)],
      validity_range: interval_after(500_000),
      extra_signatories: [pkh_a],
    }
  desk_escrow.spend(Some(datum), Refund, self, tx)
}

test refund_early_by_owner() {
  let self = mock_output_reference(0)
  let datum = sample_datum((True, False, False), Open)
  let tx =
    Transaction {
      ..placeholder,
      inputs: [desk_in(self, 7_000_000, datum)],
      outputs: [out_to(pkh_a, 5_000_000)],
      validity_range: interval_after(500_000),
      extra_signatories: [pkh_owner],
    }
  desk_escrow.spend(Some(datum), Refund, self, tx)
}

test refund_seated_by_owner_before_deadline_fails() fail {
  let self = mock_output_reference(0)
  let datum = sample_datum((True, True, True), Seated)
  let tx =
    Transaction {
      ..placeholder,
      inputs: [desk_in(self, 15_000_000, datum)],
      outputs: [
        out_to(pkh_a, 5_000_000),
        out_to(pkh_b, 5_000_000),
        out_to(pkh_c, 5_000_000),
      ],
      validity_range: interval_after(500_000),
      extra_signatories: [pkh_owner],
    }
  desk_escrow.spend(Some(datum), Refund, self, tx)
}

test refund_after_deadline() {
  let self = mock_output_reference(0)
  let datum = sample_datum((True, True, False), Open)
  let script_addr = from_script(script_hash)
  let own_in =
    Input {
      output_reference: self,
      output: Output {
        address: script_addr,
        value: from_lovelace(10_000_000),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_in],
      outputs: [out_to(pkh_a, 5_000_000), out_to(pkh_b, 5_000_000)],
      validity_range: interval_after(2_000_000),
    }
  desk_escrow.spend(Some(datum), Refund, self, tx)
}
