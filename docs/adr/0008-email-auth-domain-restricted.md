---
status: accepted
---

# 0008 — Email/password auth restricted to the @sbp.ac.th domain

Authentication is **email + password**, with **open self-service signup and
login**, but **only `@sbp.ac.th` addresses are allowed**. Every account that
exists therefore belongs to the school, and any signed-in user has full access
(no admin role). This supersedes ADR-0007 (open Google sign-in).

The domain rule is enforced **server-side** by a `BEFORE INSERT` trigger on
`auth.users` (`public.enforce_email_domain`) that raises if the email does not
end in `@sbp.ac.th` — so it holds even if someone calls the auth API directly.
The login screen also validates the domain client-side for immediate feedback,
and offers a signup/login toggle.

## Considered options

- **Email/password, domain-restricted by trigger (chosen).** Open within the
  school, closed outside it; enforced at the data source.
- **Open Google sign-in (ADR-0007).** Rejected: let anyone with any Google
  account in.
- **Client-side domain check only.** Rejected: trivially bypassed via the API.
- **RLS email-domain check instead of a signup trigger.** Viable as
  defense-in-depth, but blocking the signup itself is cleaner — non-domain
  accounts never get created.

## Consequences

- New users self-register; Supabase's default email-confirmation applies. If the
  confirmation email is friction, "Confirm email" can be turned off in Auth
  settings (then signup logs in immediately).
- "Allow new users to sign up" must stay **ON** so staff can register themselves.
- Changing the allowed domain later means editing `enforce_email_domain` (one
  migration).
