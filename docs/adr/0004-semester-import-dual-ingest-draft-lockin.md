---
status: accepted
---

# 0004 — Semester import: dual ingest, editable draft, lock-in

A semester's schedule is imported by uploading **either a PDF or a CSV**. The
system ingests the upload into an **editable draft** rendered as the per-teacher
day×period timetable; the admin verifies and corrects it on the website (cells,
teaching/duty, which teachers are included), then **locks in** to register the
semester. The CSV is the canonical, high-fidelity path (produced externally,
e.g. via Claude Code from the PDF, and human-checked). The in-app PDF parser is
**best-effort, run client-side** so it costs the Supabase free tier nothing —
the review-and-edit step, not the parser, is what guarantees final accuracy.

Lock-in carries the mode from ADR-0002: a **new semester** resets point balances
to 0 (archiving the prior semester's totals); a **correction** to the current
semester preserves them.

## Canonical CSV format

One denormalized file, one row per occupied period; free periods are omitted;
foreign teachers are absent entirely (dropped at extraction). Semester and
new-vs-correction mode are API parameters, not columns.

```csv
teacher_code,teacher_name,day,period,period_type,subject_code,class_group,room
0801,น.ส.แสงรวี พรมแสง,MON,1,teaching,จ30211,6/8,844
0801,น.ส.แสงรวี พรมแสง,MON,7,duty,I30201,5/8,422
0801,น.ส.แสงรวี พรมแสง,WED,8,duty,ชุมนุม,,
```

- `day` ∈ `MON|TUE|WED|THU|FRI`; `period` ∈ `1..9`; `period_type` ∈ `teaching|duty`.
- `period_type` is explicit (not re-derived by the app from the ส/I rule); the
  extraction step applies the rule so the app trusts the file.
- Activities (ชุมนุม / ล.ส. / ป.วิชาการ) are `duty` rows with the label in
  `subject_code` and blank `class_group`/`room`.

## Considered options

- **Dual ingest → editable draft → lock-in (chosen).** CSV is high-fidelity;
  PDF is a convenience seed; the human review step is the accuracy guarantee.
- **In-app PDF parsing as the source of truth.** Rejected: Thai timetable grids
  parse unreliably and the free tier is a poor place to run heavy parsing.
- **CSV-only import.** Rejected: a user without the Claude Code workflow still
  wants to start from the PDF.

## Consequences

- The app needs a timetable-grid editor (the draft UI), not just a file uploader.
- Validation at lock-in must reject impossible data — e.g. two teaching periods
  for one teacher at the same (day, period).
- A correction that changes a teacher's schedule after leaves already exist is an
  edge case; warn rather than silently recompute past assignments.
