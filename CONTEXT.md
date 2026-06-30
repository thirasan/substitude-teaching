# Substitute Teaching — Domain Glossary

The shared language for managing substitute teaching in the Foreign Languages
department (กลุ่มสาระฯ ภาษาต่างประเทศ). This file is a glossary only — no
implementation details, no specs, no decisions (those live in `docs/adr/`).

**Period (คาบ)**:
A one-hour time slot in the school day, indexed 1–9 (period 1 = 08.20–09.20 …
period 9 = 16.20–17.20). The atomic unit for scheduling and for points: one
period = one hour = one point.
_Avoid_: "hour" as a slot label, bare "class".

**Teaching period**:
A period in which a teacher delivers a substitutable lesson — a timetable cell
whose subject code is **not** prefixed ส or I (both foreign-language codes such
as จ30211/E30221/อ33101/EN21101/ญ30201 and non-language academic codes such as
MA/SC/HE/PE/B qualify), together with a class group and room. Generates points
when the teacher is absent, counts toward the 5-period daily cap, and must be
covered when uncovered.
_Avoid_: bare "class", "slot"; restricting teaching periods to languages only.

**Duty period**:
A period in which a teacher has a non-substitutable obligation: ชุมนุม (club),
ลูกเสือ-เนตรนารี (scouts/guides), ป.วิชาการ (academic-affairs duty), or any
subject code prefixed ส or I. Makes the teacher unavailable to substitute during
that hour and counts toward their daily load, but earns/costs no points and is
never itself covered when the teacher is absent.
_Avoid_: treating a duty period as a teaching period; "free period".

**Daily load**:
The number of periods a teacher is committed on a given day — teaching periods
plus duty periods plus any substitutions assigned that day. Auto-assignment may
not raise a teacher's daily load above 5; a teacher already at 5 cannot be
auto-assigned a cover.
_Avoid_: counting only lessons; ignoring duty periods.

**Leave span**:
The portion of a day a leave covers: full day (periods 1–9), morning half
(periods 1–5), or afternoon half (periods 6–9). Points and substitution apply
only to the absent teacher's teaching periods that fall within the span.
_Avoid_: arbitrary per-period leave; "AM/PM" without fixing the period boundary.

**Import draft**:
The editable, not-yet-committed schedule the system builds from an uploaded PDF
or CSV, rendered as the per-teacher day×period timetable. The admin verifies and
adjusts it (cells, teaching/duty, which teachers are included) before locking in.
_Avoid_: treating a draft as the live schedule.

**Lock in**:
Committing an import draft — registers the semester's roster and schedule. In
new-semester mode it resets point balances to 0 (archiving the prior semester's
totals, per ADR-0002); in correction mode it preserves them.
_Avoid_: "save" (a draft may be saved without locking in); "publish".

**Class group**:
A cohort of students written `<grade>/<room>`, e.g. `6/8` = Mattayom 6 room 8.
_Avoid_: bare "class", "section".

**Semester (ภาคเรียน)**:
A teaching term identified as `<term>/<BE year>`, e.g. `1/2569`. Each semester
has its own imported timetable and its own point balances; balances reset to 0
when a new semester's timetable is imported.
_Avoid_: "term" used loosely, conflating with the academic year alone.

**Point balance**:
A teacher's single running score within a semester (see ADR-0001), starting at
0 — substitutions credit it, unplanned-leave absences debit it, and the
auto-assigner ranks the lowest first. Prior semesters' final balances are kept
as read-only summaries.
_Avoid_: tracking "credits" and "penalties" as two separate numbers; "karma".

**Point ledger entry**:
A single signed point change (+1 or −1) tagged to the leave (and substitution)
that caused it and to the semester it belongs to. A teacher's balance is the sum
of their current-semester entries; cancelling a leave removes its entries and
unwinds the effect exactly.
_Avoid_: treating the balance as a number you mutate in place.

**Admin override**:
A logged, deliberate action that force-corrects a leave after its normal edit
window has closed (an unplanned leave past its creation day, or a planned leave
past its leave date). Recorded for audit.
_Avoid_: silently editing a locked leave; using it as the normal edit path.

**Leave**:
A single teacher's absence on one calendar date, with a span (full / morning /
afternoon) and a mode (planned or unplanned). A multi-day absence is entered as
several leaves. The system maps the date to its weekday to read that day's
periods from the recurring weekly timetable; it does not model public holidays.
_Avoid_: a single leave spanning multiple dates; "absence" for the substitution.

**Planned leave**:
A leave whose substitutes were pre-arranged by the absent teacher. The admin
names a substitute (from the Thai roster) for **every** missed teaching period in
the span — the leave cannot be submitted until all are covered. The 1-per-day
and daily-load-5 caps do not apply, a substitute may repeat, and the leave is
point-neutral for everyone. A hard conflict (a named sub already teaching or on
leave) is warned but allowed.
_Avoid_: "scheduled leave"; submitting with an uncovered period.

**Unplanned leave**:
A leave with no pre-arranged cover. The system auto-assigns substitutes (see
ADR-0003), debits the absent teacher −1 per missed teaching period in the span,
and credits each substitute +1. May yield forced covers or uncovered periods,
each warned.
_Avoid_: "emergency leave" if it shifts the meaning; treating it as point-neutral.

**Substitution**:
An assignment of a present teacher to cover one teaching period of an absent
teacher. For unplanned leave it credits the substitute +1 and debits the absent
teacher −1; for planned leave it is point-neutral for everyone.
_Avoid_: using "cover"/"replacement" for the leave itself.

**Eligible teacher**:
For a given uncovered period, a teacher who is (1) free at that slot and (2) not
absent that day — the hard constraints — and also (3) has not already
substituted that day and (4) whose daily load would stay ≤ 5 — the soft
constraints, relaxed only under scarcity. All four are evaluated against the
**whole day's live state** — the candidate's timetable plus every substitution
already assigned and every absence already recorded that date, across all leaves.
_Avoid_: calling a merely-free teacher "eligible"; checking one leave in isolation.

**Forced cover**:
A substitution made under scarcity by relaxing the soft constraints (1-per-day,
daily-load-5) but never the hard ones (free at slot, not absent). Always raises
a warning and still scores points normally.
_Avoid_: silently assigning past the limits without a warning.

**Uncovered period**:
A teaching period of an absent teacher that no free, present teacher could take
even with soft constraints relaxed. Flagged for the admin to resolve manually;
the absent teacher is still debited for it.
_Avoid_: treating an uncovered period as "covered" once the warning is shown.

**Daily assignment sheet**:
The print-friendly, per-date view listing who is absent, every period needing
cover, each assigned substitute, and inline warnings (forced cover / uncovered).
It is the operational output the admin shares with teachers (no in-app
notifications in v1).
_Avoid_: "report" (it is the working hand-out, not an analytics view).
