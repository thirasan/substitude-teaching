# ระบบจัดครูสอนแทน (Substitute Teaching Manager)

Single-admin web app for managing substitute teaching in the Foreign Languages
department. Thin React client; all fairness logic lives in Supabase Postgres
functions. See `../CONTEXT.md` (glossary) and `../docs/adr/` for the design.

## Stack

- React + Vite + TypeScript (this folder)
- Supabase (Postgres + Auth) — backend; migrations in `../supabase/migrations/`
- Tailwind v4, Thai UI (Sarabun)

## Local development

```bash
pnpm install
cp .env.example .env   # fill in your Supabase URL + publishable key
pnpm dev               # http://localhost:5173
pnpm build             # type-check + production build
```

`.env` is already populated for the connected project.

## Auth: email/password, @sbp.ac.th only (ADR-0008)

Login + signup are **email/password**, open to **`@sbp.ac.th` addresses only**, and
every signed-in user has full access (no admin role). The domain rule is enforced
server-side by a `BEFORE INSERT` trigger on `auth.users` (migration
`0003_email_domain_restriction.sql`), so it can't be bypassed via the API.

Supabase setup:

1. **Authentication → Providers → Email** → enabled (default).
2. **Authentication → Sign In / Providers** → keep **"Allow new users to sign up" ON**
   so staff can self-register.
3. Optional: **Authentication → "Confirm email"** — leave on (users confirm via
   email) or turn off for instant login after signup.

To change the allowed domain, edit `public.enforce_email_domain` in a new migration.

## Deploy

- Frontend → any free static host (Vercel / Netlify / Cloudflare Pages). Build
  command `pnpm build`, output `dist/`. Set the two `VITE_` env vars.
- Backend → Supabase free tier (already provisioned). The project pauses after
  ~1 week idle; a click in the dashboard wakes it.

## Importing a semester

Upload the canonical CSV (see `../supabase/sample-schedule.csv`) on the
**นำเข้าตารางสอน** page, review the timetable it shows, untick any teacher who
shouldn't be included, pick term/year + mode, then **ยืนยัน (ล็อกอิน)**.

- **New semester** resets all point balances to 0 (prior totals are archived).
- **Correction** replaces the current schedule but keeps balances.

Columns: `teacher_code, teacher_name, title, day, period, period_type,
subject_code, class_group, room` — `day` = MON–FRI, `period` = 1–9,
`period_type` = `teaching` | `duty`. Foreign teachers are simply omitted from
the file.

You can also upload the **PDF** directly — the app does a best-effort parse of
the timetable grid (pdfjs, loaded on demand) into the same editable draft. The
parse is rough by design; the review/edit step is what guarantees accuracy
(ADR-0004). The high-fidelity path remains CSV produced/checked outside the app.
