---
status: accepted
---

# 0006 — Postgres-centric architecture on Supabase; thin client; separate static host

The fairness logic — auto-assignment and point-ledger writes — lives in
**Postgres functions (RPCs)** on Supabase, not in the browser. Each works in two
modes:

- **Preview** — returns the proposed substitutes and their point balances
  *without* persisting (this is the "show points before submit" requirement).
- **Commit** — given the admin's reviewed/overridden choices, writes the leave,
  its substitutions, and its ledger entries **atomically** in one transaction.

The web app is a thin **React + Vite + TypeScript** client using the Supabase JS
client, with Supabase email/password auth for the single admin. The frontend is
hosted on a **free static host** (Vercel / Netlify / Cloudflare Pages); Supabase
free tier provides DB + Auth + Storage. Best-effort PDF parsing runs client-side
(ADR-0004). We accept the free-tier project **pause** during inactivity — a click
or the first request wakes it.

## Considered options

- **Logic in Postgres RPCs (chosen).** One source of truth, transactional, fast
  on the free tier, close to the data.
- **Logic in the browser.** Rejected: duplicates the rules, can't guarantee an
  atomic ledger write, and trusts the client.
- **Logic in Edge Functions.** Viable, but adds a separate runtime; Postgres
  functions are transactional by default and nearer the data.
- **Everything inside Supabase, including the frontend.** Not possible — Supabase
  does not host SPAs; a free static host is the standard companion.

## Consequences

- **Commit takes explicit per-period substitute choices** (exactly what the admin
  reviewed), so it never re-runs the random tie-break (ADR-0003) and can't
  diverge from what was approved.
- Row-level security is minimal (single admin) but still enabled.
- Two deploy targets: the client needs the Supabase URL + anon key as build
  config.
