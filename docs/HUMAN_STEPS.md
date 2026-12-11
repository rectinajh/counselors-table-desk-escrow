# Human steps — AlwaysTrue Cardano DevX

> **Kickoff:** done (Google Form receipt).
> **Next:** Final form by **2026-12-13 18:00 UTC** — paste repo URL + tip SHA + Pages URL from below / SUBMIT_PACK.

Official: https://alwaystrue.io/hackathon  
Rules: first commit = `cardano-init`; public repo created after **2026-12-10 12:00 UTC**; final form by **2026-12-13 18:00 UTC**.

## 0. Kickoff ✅ (submitted)

Kickoff window was **12/10 12:00–23:59 UTC**. If you missed it, send now:

**To:** contact@alwaystrue.io  
**Subject:** Late kickoff — Counselor's Table DeskEscrow

```text
Please late-add our kickoff for AlwaysTrue Cardano DevX Hackathon.

Team name: Counselor's Table
Members:
  - H Jiang <rectinajh@gmail.com> (https://github.com/rectinajh)
Public repo: https://github.com/rectinajh/counselors-table-desk-escrow
First commit: cardano-init (Aiken + MeshJS + Yaci)
```

Each member must also register individually on https://alwaystrue.io/hackathon.

If kickoff was already filed, skip to Final.

## 1. Demeter

Claim Flexible plan → create preprod project → copy Blockfrost-compatible API key into `.env` as `DEMETER_API_KEY`.

## 2. Fund preprod

Demeter Blockfrost is live; faucet wallet holds the tADA. Seat wallets still need ~25 ADA each.

**Option A (fast):** add one line to gitignored `.env.local`:

```bash
FAUCET_MNEMONIC="your 24 words for addr_test1qrqk3…8lh8sc"
```

Then:

```bash
cd off-chain && node scripts/fund-demo-wallets.mjs
```

**Option B:** from Lace / Eternl (preprod), send **25 tADA** to each:

| seat   | address |
|--------|---------|
| wei    | `addr_test1qz02hu2stqjtr3ncswwh6umt3ukrc2hm0pal6fsgh7xuf9nsjrazlzad265edndavq7anfyewt4rqcclece0vj0snanszn7cze` |
| shu    | `addr_test1qqgyfu3ujdas65kssjqts603v6lss9qu47jzh8yd0kulrudr90r2lk4fncg28va76a3vgkf0m7d93yq209lw7flfm40s00hvqw` |
| wu     | `addr_test1qz4wspug0aqs0f8mzkp29z5zyut78k8jn3mekujcwjghv40fswaphv8l7v0h675tyakm9yr5j88p2vm08ctfvu5y5nusz7azl7` |
| oracle | `addr_test1qryekz4kelv3d3vf3edapk5tqpnypkjkdstsa287cqksn0a2t56hl6jac997r79d9vfzjtc84df7entg4cv03eq3sekq75hpjy` |
| owner  | `addr_test1qqpvaqga4au62tt9zpnj2h5c3fpmnntve8kf0g3vxe2xm0jr5ykydcda6qx8m36nma5vx06lhl59vnt6h9f0yyluga0q9lskjq` |

Never commit mnemonics or `.env.local`.

## 3. Live evidence (optional but strong)

```bash
# .env.local already has DEMETER_API_KEY + seat mnemonics
cd off-chain && npm run build   # if needed
node scripts/preprod-live.mjs   # open → deposit×3 → settle → docs/preprod-evidence.json
```

## 4. Final form (by 13 Dec 18:00 UTC)

Open the Final form on https://alwaystrue.io/hackathon and paste:

- Repository URL: `https://github.com/rectinajh/counselors-table-desk-escrow`
- Final commit SHA: run `git rev-parse HEAD` in the public repo **after** the last push
- Optional frontend: `https://rectinajh.github.io/counselors-table-desk-escrow/` (enable Pages → GitHub Actions once)

Paste fields are also in [`docs/SUBMIT_PACK.md`](SUBMIT_PACK.md).

## 5. Business phase (14–15 Dec)

`docs/pitch.pdf` (or `docs/pitch.md`) shows per-table rake profitability. Shortlist may get a 20‑minute call; otherwise PDF in the final commit is enough.


## Final form paste (tip)

```text
Repository URL: https://github.com/rectinajh/counselors-table-desk-escrow
Final commit SHA: 74325e70ade743478544c5cfbc268bac2a9efebc
Hosted frontend: https://rectinajh.github.io/counselors-table-desk-escrow/
```
