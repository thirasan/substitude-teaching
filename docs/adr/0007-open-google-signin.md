---
status: superseded by ADR-0008
---

# 0007 — Open Google sign-in; any authenticated user has full access

The app authenticates with **Google OAuth only**, and **every** signed-in user has
full access — there is no admin role. This supersedes the single-admin /
email-password decision from the grilling (and the access note in ADR-0006):
the department wanted anyone able to sign in with Google to record leaves and run
assignments, not one operator.

Mechanically nothing changes in the data layer: the RLS policies were already
`to authenticated using (true) with check (true)` and the RPCs are granted to
`authenticated`, so any authenticated session already has full read/write. The
change is (a) the login screen offers "Sign in with Google", and (b) public
sign-up must stay **enabled** (OAuth provisions a new user on first sign-in).

## Considered options

- **Open Google sign-in, no role (chosen).** Lowest friction; matches "everyone
  can input".
- **Single admin (previous).** Rejected: the department wants shared use.
- **Google sign-in restricted to a workspace domain / email allowlist.** Not
  chosen now, but it is the natural hardening (see consequences).

## Consequences

- **Anyone with a Google account can sign in and read/write all data** — there is
  no domain restriction. If that is too open, restrict it later by either the
  Google provider's hosted-domain (`hd`) setting or an RLS/`auth.email()` check
  against an allowed domain or allowlist table. That would be a follow-up ADR.
- Enabling the Google provider requires a Google Cloud OAuth client + Supabase
  dashboard config (redirect URL, Site URL) — external setup, not in code.
- The previously created email/password account still works (also "authenticated")
  but is no longer the intended path; it can be removed.
