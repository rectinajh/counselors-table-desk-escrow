# Human steps — AlwaysTrue Cardano DevX

Official: https://alwaystrue.io/hackathon  
Rules: first commit = `cardano-init`; public repo created after **2026-12-10 12:00 UTC**; final form by **2026-12-13 18:00 UTC**.

## 0. Kickoff (may be late)

Kickoff window was **12/10 12:00–23:59 UTC**. If you missed it:

1. Email **contact@alwaystrue.io** — ask to late-add kickoff with:
   - team name
   - every member name + email
   - repo: https://github.com/rectinajh/counselors-table-desk-escrow
2. Confirm each member registered individually on the site.

If kickoff was already filed, skip to Final.

## 1. Demeter

Claim Flexible plan → create preprod project → copy Blockfrost-compatible API key into `.env` as `DEMETER_API_KEY`.

## 2. Fund preprod

Send test ADA to the seat / oracle / owner wallets you will use. Never commit keys.

## 3. Live evidence (optional but strong)

```bash
cp .env.example .env   # fill DEMETER_API_KEY + keys
just build
node scripts/preprod-demo.mjs   # when wired with keys → updates docs/preprod-evidence.json
```

## 4. Final form (by 13 Dec 18:00 UTC)

- Repository URL: `https://github.com/rectinajh/counselors-table-desk-escrow`
- Final commit SHA: `git rev-parse HEAD`
- Optional frontend: run `just frontend` or host `frontend/dist`

## 5. Business phase (14–15 Dec)

`docs/pitch.pdf` (or `docs/pitch.md`) shows per-table rake profitability. Shortlist may get a 20‑minute call; otherwise PDF in the final commit is enough.
