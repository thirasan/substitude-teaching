---
status: accepted
---

# 0005 — Reversible leaves via a point ledger, with bounded edit windows and an audited override

A teacher's point balance is the **sum of point-ledger entries** scoped to the
current semester — never a counter mutated in place. Each entry is a signed +1
or −1 tagged to the leave (and substitution) that created it. Submitting a leave
creates its entries and substitution assignments; **cancelling** removes them;
**editing** removes the old ones and creates new ones. Reversal is therefore
always exact and the ledger explains every balance.

Edit windows bound when a leave may be changed:

- **Unplanned leave** — freely editable/cancellable only on the calendar day it
  was created; locked thereafter.
- **Planned leave** — editable/cancellable any time up to and including its leave
  date; locked thereafter.
- All editing is confined to the **current semester**; past semesters are frozen
  summaries (ADR-0002).

Past those windows a leave is locked, but an **admin override** can still
force-correct it. The override is a deliberate, logged action recorded for audit.

## Considered options

- **Ledger of entries (chosen).** Exact reversal, free history, trivial reset.
- **Mutable balance counter.** Rejected: reversal and the semester reset become
  error-prone and there is no audit trail of why a balance moved.
- **Immutable leaves, no editing.** Rejected: clerical reality requires
  corrections.
- **Hard lock with no override.** Rejected: genuine errors past the window must
  be fixable; an audited override balances discipline against correctability.

## Consequences

- A leave owns its point entries and assignments; deleting it cascades cleanly.
- Locking is time-based, so the system needs each leave's creation timestamp and
  the current date to decide whether the normal window is open. "Same day" means
  the school-local calendar date (Asia/Bangkok), not UTC.
- The override is privileged — the UI should require explicit confirmation and a
  reason, and write an audit record.
