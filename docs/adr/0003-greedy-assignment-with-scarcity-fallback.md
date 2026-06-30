---
status: accepted
---

# 0003 — Greedy substitute assignment with scarcity fallback

For an unplanned leave, the system proposes substitutes as follows. It orders
the absent teacher's uncovered teaching periods **most-constrained-first** (the
period with the fewest eligible candidates is filled before easier ones). For
each period it picks the **eligible teacher with the lowest point balance**,
breaking ties by **lowest current daily load** and then **at random**. The
result is a proposal the admin reviews — each proposed substitute's point
balance is shown — and may override before submitting.

Eligibility has two hard constraints (free at that slot, not absent that day)
and two soft constraints (≤ 1 substitution/day, daily load ≤ 5). When no fully
eligible teacher exists for a period, the system makes a **forced cover**: it
relaxes the soft constraints only, picks the lowest-balance teacher who is free
and present, and raises a warning. If nobody is free at the slot at all, the
period is left **uncovered** with a warning for manual resolution. Points apply
normally in every case (forced or uncovered, the absent teacher is still
debited; a forced cover still credits the substitute).

## Considered options

- **Greedy, most-constrained-first ordering (chosen).** Explainable, and the
  ordering keeps the assigner from spending a period's only candidate elsewhere.
- **Naive greedy in time order.** Rejected: can strand a coverable late period.
- **Optimal bipartite matching (max coverage, then min points).** Rejected for
  now: harder to explain and the admin override covers rare hard cases. Revisit
  if real-world stranding appears.
- **Deterministic tie-break by teacher code.** Rejected: would systematically
  favour low-coded teachers across many assignments; random avoids that bias.

## Consequences

- Tie-breaking is random, so regenerating a proposal may pick a different
  teacher among equals. Proposals are intentionally **not reproducible**.
- Hard constraints are never violated — no double-booking, no using an absent
  teacher — so a genuinely over-subscribed slot yields an uncovered period
  rather than an impossible assignment.
- Greedy is not guaranteed optimal; a hard day may miss a theoretically possible
  cover, which surfaces to the admin to resolve via override.
- Multiple leaves on one date are entered one at a time; eligibility reads the
  whole day's live state (all absences and all substitutions so far), so the
  caps hold across leaves. The first leave entered gets first pick of scarce
  substitutes — no same-day joint optimizer in v1; the override covers it.
