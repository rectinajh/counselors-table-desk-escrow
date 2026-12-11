# Pitch — Counselor's Table DeskEscrow (Cardano)

**AlwaysTrue Cardano DevX Hackathon · Business phase**

## Problem

Friend tables for three-player chess already exist. Money does not: when a house falls, players argue about who pays whom. Putting the whole game on-chain is overkill. Putting **only the table stake** on-chain is enough.

## Product

```text
Wei / Shu / Wu ──lock ADA──► DeskEscrow
Off-chain board ──endgame──► oracle Settle
Settle ──► winner pot − platform fee_bps
```

- Board / `legalMoves` stay off-chain (existing game sites).
- Cardano holds deposits and settles once.
- Platform earns **rake per table**.
- Live preprod: open → deposit×3 → settle + owner early-refund (see `docs/preprod-evidence.json`).

## Unit economics (illustrative)

| | |
|--|--|
| Stake / seat | 5 ADA |
| Pot | 15 ADA |
| Protocol fee | 2.5% (250 bps) → **0.375 ADA / table** |
| On-chain fee UTxO | bumped to **≥ ~1 ADA** min-UTxO when protocol fee is smaller (surplus stays with the house) |
| 100 tables / day | **≥ 37.5 ADA / day** protocol rake (plus dust from min-ADA bump) |
| 1 000 tables / day | **≥ 375 ADA / day** |

Tables scale with the off-chain game; escrow is a thin, reusable DeFi rail. Raising stake (e.g. 20 ADA / seat) makes the bps fee clear the min-UTxO without bumping.

## Why Cardano + this toolkit

- UTxO escrow fits “lock then release” without an account-model mess.
- Built from **cardano-init** (Aiken + Mesh + Yaci) and **ContractsLibrary** `is_authorized` for the oracle (and owner refund).
- Preprod script + txs: `docs/preprod-evidence.json`.

## Ask

Ship DeskEscrow as the payments layer for Counselor's Table on Cardano; grow tables, keep the board fun off-chain, take rake on-chain.
