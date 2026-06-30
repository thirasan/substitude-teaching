-- Initial schema for the substitute-teaching manager.
-- See CONTEXT.md (glossary) and docs/adr/0001..0006 for the rules these tables encode.

-- ---------- enums ----------
create type day_of_week as enum ('MON', 'TUE', 'WED', 'THU', 'FRI');
create type period_kind as enum ('teaching', 'duty');
create type leave_span as enum ('full', 'morning', 'afternoon');
create type leave_mode as enum ('planned', 'unplanned');
create type sub_status as enum ('assigned', 'forced', 'uncovered');
create type semester_status as enum ('active', 'archived');

-- ---------- semesters ----------
create table semesters (
  id uuid primary key default gen_random_uuid(),
  term smallint not null check (term in (1, 2)),
  be_year smallint not null check (be_year between 2500 and 2700),
  status semester_status not null default 'active',
  created_at timestamptz not null default now(),
  unique (term, be_year)
);
-- at most one active semester at a time
create unique index one_active_semester on semesters (status) where status = 'active';

-- ---------- teachers (stable identity across semesters; foreign teachers are never inserted) ----------
create table teachers (
  code text primary key,
  name text not null,
  title text
);

-- ---------- schedule_periods (one row per occupied period in a semester) ----------
create table schedule_periods (
  id uuid primary key default gen_random_uuid(),
  semester_id uuid not null references semesters (id) on delete cascade,
  teacher_code text not null references teachers (code) on delete cascade,
  day day_of_week not null,
  period smallint not null check (period between 1 and 9),
  period_type period_kind not null,
  subject_code text not null,
  class_group text,
  room text,
  -- a teacher can occupy a given (day, period) only once
  unique (semester_id, teacher_code, day, period)
);
create index schedule_lookup on schedule_periods (semester_id, day, period);
create index schedule_teacher on schedule_periods (semester_id, teacher_code);

-- ---------- leaves (one teacher, one date; ADR-0005) ----------
create table leaves (
  id uuid primary key default gen_random_uuid(),
  semester_id uuid not null references semesters (id) on delete cascade,
  teacher_code text not null references teachers (code) on delete cascade,
  leave_date date not null,
  weekday day_of_week not null,
  span leave_span not null,
  mode leave_mode not null,
  note text,
  created_at timestamptz not null default now(),
  -- school-local (Asia/Bangkok) date the leave was created; drives the unplanned lock window
  created_date date not null,
  unique (semester_id, teacher_code, leave_date)
);
create index leaves_lookup on leaves (semester_id, leave_date);
create index leaves_teacher on leaves (semester_id, teacher_code);

-- ---------- substitutions (one per covered/attempted period of a leave; ADR-0003) ----------
create table substitutions (
  id uuid primary key default gen_random_uuid(),
  leave_id uuid not null references leaves (id) on delete cascade,
  semester_id uuid not null references semesters (id) on delete cascade,
  leave_date date not null,
  period smallint not null check (period between 1 and 9),
  -- snapshot of the absent teacher's class being covered
  subject_code text not null,
  class_group text,
  room text,
  substitute_code text references teachers (code) on delete set null, -- null when uncovered
  status sub_status not null,
  unique (leave_id, period)
);
create index sub_day on substitutions (semester_id, leave_date, period);
create index sub_teacher_day on substitutions (substitute_code, leave_date);
-- HARD constraint: a substitute can never be double-booked into the same slot on a date
create unique index sub_no_double_book
  on substitutions (substitute_code, leave_date, period)
  where substitute_code is not null;

-- ---------- point_ledger (balance = sum of deltas; ADR-0001, ADR-0002, ADR-0005) ----------
create table point_ledger (
  id uuid primary key default gen_random_uuid(),
  semester_id uuid not null references semesters (id) on delete cascade,
  teacher_code text not null references teachers (code) on delete cascade,
  leave_id uuid references leaves (id) on delete cascade,
  delta smallint not null check (delta <> 0),
  reason text not null check (reason in ('absence', 'substitution')),
  created_at timestamptz not null default now()
);
create index ledger_balance on point_ledger (semester_id, teacher_code);

-- ---------- override_audit (ADR-0005) ----------
create table override_audit (
  id uuid primary key default gen_random_uuid(),
  leave_id uuid references leaves (id) on delete set null,
  action text not null check (action in ('edit', 'cancel')),
  reason text not null,
  created_at timestamptz not null default now()
);

-- ---------- balances view (per semester, scoped to that semester's roster) ----------
create view teacher_balances
with (security_invoker = on) as
select
  sp.semester_id,
  t.code as teacher_code,
  t.name,
  t.title,
  coalesce(sum(pl.delta), 0)::int as balance
from (select distinct semester_id, teacher_code from schedule_periods) sp
join teachers t on t.code = sp.teacher_code
left join point_ledger pl
  on pl.teacher_code = t.code and pl.semester_id = sp.semester_id
group by sp.semester_id, t.code, t.name, t.title;

-- ---------- RLS: single admin = any authenticated user has full access ----------
alter table semesters enable row level security;
alter table teachers enable row level security;
alter table schedule_periods enable row level security;
alter table leaves enable row level security;
alter table substitutions enable row level security;
alter table point_ledger enable row level security;
alter table override_audit enable row level security;

create policy admin_all on semesters for all to authenticated using (true) with check (true);
create policy admin_all on teachers for all to authenticated using (true) with check (true);
create policy admin_all on schedule_periods for all to authenticated using (true) with check (true);
create policy admin_all on leaves for all to authenticated using (true) with check (true);
create policy admin_all on substitutions for all to authenticated using (true) with check (true);
create policy admin_all on point_ledger for all to authenticated using (true) with check (true);
create policy admin_all on override_audit for all to authenticated using (true) with check (true);

-- ---------- grants (authenticated only; anon has no access) ----------
grant usage on schema public to authenticated;
grant all on all tables in schema public to authenticated;
grant select on teacher_balances to authenticated;
