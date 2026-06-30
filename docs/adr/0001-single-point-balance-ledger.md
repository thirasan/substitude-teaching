---
status: accepted
---

# 0001 — Single point-balance ledger drives substitute assignment

Each teacher has exactly one point balance, starting at 0. Taking **unplanned**
leave debits the balance by 1 per teaching period missed that day; substituting
for an unplanned leave credits it by 1 per period covered. The auto-assigner
ranks eligible teachers by this single balance and assigns the lowest first.
Planned leave (with a pre-agreed substitute) is point-neutral for everyone. We
chose one ledger because it matches the department's "you burdened others, now
repay by covering" fairness model and keeps state to a single running total
per teacher.

## Considered options

- **Single balance ledger (chosen).** Absences are debits, substitutions are
  credits; one number drives assignment ordering.
- **Two separate ledgers.** A substitution-credit score drives assignment while
  an absence-penalty score is report-only. Rejected: more state, and the
  department wants absences to actively pull a teacher toward substitution duty.

## Consequences

- A teacher returning from frequent unplanned leave sits at the front of the
  assignment queue and becomes the default substitute until the balance recovers.
  This is intended as an anti-absence incentive, not a bug.
- The balance can go negative; ranking and display must handle negative numbers.
- Spec requirement "show the assigned teacher's points before submit" shows this
  single balance.
