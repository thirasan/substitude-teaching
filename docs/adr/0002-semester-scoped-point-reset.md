---
status: accepted
---

# 0002 — Point balances are semester-scoped and reset on new-semester import

Point balances belong to a semester, not to a teacher globally. When a new
semester's timetable is imported, every teacher's balance resets to 0; the
previous semester's final balance is frozen as a read-only summary that the
department head can still view. We reset because the fairness window should
track the timetable everyone is actually teaching — a debt or surplus earned
under last term's schedule should not bias assignment under a different one.

## Considered options

- **Reset to 0 each semester, archive prior totals (chosen).**
- **Carry balances over indefinitely.** Rejected: stronger long-term
  accountability, but the debt outlives the schedule it was earned under and a
  heavy substituter would coast for terms.

## Consequences

- Imports must distinguish a **new semester** (reset trigger) from a
  **correction/re-import of the current semester** (must not wipe balances).
  This flag is part of the import flow.
- Each teacher's point history is a list of per-semester summaries plus the live
  current-semester balance.
