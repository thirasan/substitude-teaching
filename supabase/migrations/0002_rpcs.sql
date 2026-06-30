-- Core RPCs. The fairness logic lives here (ADR-0006), all SECURITY DEFINER so the
-- thin client can call them; execute is granted to `authenticated` only (see bottom).

-- ---------------------------------------------------------------------------
-- is_leave_locked: a leave is past its normal edit window (ADR-0005).
-- "today" = school-local (Asia/Bangkok) date.
-- ---------------------------------------------------------------------------
create or replace function is_leave_locked(p_leave_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when l.mode = 'unplanned' then l.created_date < (now() at time zone 'Asia/Bangkok')::date
    else l.leave_date < (now() at time zone 'Asia/Bangkok')::date
  end
  from leaves l where l.id = p_leave_id;
$$;

-- ---------------------------------------------------------------------------
-- _assert_editable_and_audit: raise if the leave is locked without an override;
-- if overriding a locked leave, require a reason and write an audit record.
-- ---------------------------------------------------------------------------
create or replace function _assert_editable_and_audit(
  p_leave_id uuid, p_override boolean, p_reason text, p_action text
) returns void language plpgsql security definer set search_path = public as $$
declare v_locked boolean;
begin
  select is_leave_locked(id) into v_locked from leaves where id = p_leave_id;
  if not found then raise exception 'leave % not found', p_leave_id; end if;
  if v_locked then
    if not coalesce(p_override, false) then
      raise exception 'leave % is locked; an admin override is required', p_leave_id;
    end if;
    if p_reason is null or length(btrim(p_reason)) = 0 then
      raise exception 'an override requires a reason';
    end if;
    insert into override_audit (leave_id, action, reason) values (p_leave_id, p_action, p_reason);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- lock_in_semester: register a semester from a draft (ADR-0002, ADR-0004).
-- p_mode = 'new' (archive current, fresh roster/schedule, reset points)
--        | 'correction' (replace current semester's schedule, keep points).
-- p_rows = jsonb array of {teacher_code, teacher_name, title, day, period,
--          period_type, subject_code, class_group, room}.
-- ---------------------------------------------------------------------------
create or replace function lock_in_semester(
  p_term smallint, p_be_year smallint, p_mode text, p_rows jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_sem uuid; v_count int;
begin
  if p_mode not in ('new', 'correction') then
    raise exception 'mode must be new or correction, got %', p_mode;
  end if;

  if p_mode = 'new' then
    update semesters set status = 'archived' where status = 'active';
    insert into semesters (term, be_year, status) values (p_term, p_be_year, 'active')
      on conflict (term, be_year) do update set status = 'active'
      returning id into v_sem;
    -- reset everything tied to this semester
    delete from leaves where semester_id = v_sem;          -- cascades substitutions + ledger
    delete from point_ledger where semester_id = v_sem;
    delete from schedule_periods where semester_id = v_sem;
  else
    select id into v_sem from semesters where status = 'active';
    if v_sem is null then raise exception 'no active semester to correct'; end if;
    delete from schedule_periods where semester_id = v_sem;  -- keep ledger + leaves
  end if;

  insert into teachers (code, name, title)
  select distinct r->>'teacher_code', r->>'teacher_name', nullif(r->>'title', '')
  from jsonb_array_elements(p_rows) r
  on conflict (code) do update
    set name = excluded.name, title = coalesce(excluded.title, teachers.title);

  insert into schedule_periods
    (semester_id, teacher_code, day, period, period_type, subject_code, class_group, room)
  select v_sem, r->>'teacher_code', (r->>'day')::day_of_week, (r->>'period')::smallint,
         (r->>'period_type')::period_kind, r->>'subject_code',
         nullif(r->>'class_group', ''), nullif(r->>'room', '')
  from jsonb_array_elements(p_rows) r;
  get diagnostics v_count = row_count;

  return jsonb_build_object('semester_id', v_sem, 'term', p_term, 'be_year', p_be_year,
                            'mode', p_mode, 'periods', v_count);
end $$;

-- ---------------------------------------------------------------------------
-- preview_unplanned_leave: propose substitutes WITHOUT persisting (ADR-0003).
-- Greedy, most-constrained-period-first, lowest balance, tie -> lowest daily
-- load -> random. Eligibility read against the whole day's live state.
-- ---------------------------------------------------------------------------
create or replace function preview_unplanned_leave(
  p_teacher_code text, p_date date, p_span leave_span
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_sem uuid; v_weekday day_of_week; v_dow int; v_lo int; v_hi int;
  v_p int; v_pick text; v_status sub_status;
  v_result jsonb;
begin
  select id into v_sem from semesters where status = 'active';
  if v_sem is null then raise exception 'no active semester'; end if;

  v_dow := extract(dow from p_date)::int;
  if v_dow < 1 or v_dow > 5 then
    raise exception 'leave date % is not a school day (Mon-Fri)', p_date;
  end if;
  v_weekday := (array['MON','TUE','WED','THU','FRI'])[v_dow]::day_of_week;

  if p_span = 'full' then v_lo := 1; v_hi := 9;
  elsif p_span = 'morning' then v_lo := 1; v_hi := 5;
  else v_lo := 6; v_hi := 9; end if;

  -- candidate pool: roster teachers in this semester, minus the absent teacher
  -- and anyone with a leave on this date. load = own periods that weekday +
  -- substitutions already assigned to them that date (other leaves).
  create temp table _cand on commit drop as
  select tb.teacher_code, tb.balance,
    (select count(*) from schedule_periods sp
       where sp.semester_id = v_sem and sp.teacher_code = tb.teacher_code and sp.day = v_weekday)
    + (select count(*) from substitutions s
         where s.substitute_code = tb.teacher_code and s.leave_date = p_date) as load,
    exists (select 1 from substitutions s
              where s.substitute_code = tb.teacher_code and s.leave_date = p_date) as subbed
  from teacher_balances tb
  where tb.semester_id = v_sem
    and tb.teacher_code <> p_teacher_code
    and not exists (select 1 from leaves l
                      where l.semester_id = v_sem and l.leave_date = p_date
                        and l.teacher_code = tb.teacher_code);

  -- the absent teacher's missed teaching periods within the span
  create temp table _missed on commit drop as
  select sp.period, sp.subject_code, sp.class_group, sp.room,
         null::text as sub_code, null::sub_status as status, false as done
  from schedule_periods sp
  where sp.semester_id = v_sem and sp.teacher_code = p_teacher_code and sp.day = v_weekday
    and sp.period_type = 'teaching' and sp.period between v_lo and v_hi;

  create temp table _assigned (period int, sub_code text) on commit drop;

  loop
    -- most-constrained-first: unassigned period with fewest fully-eligible candidates
    select m.period into v_p
    from _missed m
    where not m.done
    order by (
      select count(*) from _cand c
      where not exists (select 1 from schedule_periods sp
                          where sp.semester_id = v_sem and sp.teacher_code = c.teacher_code
                            and sp.day = v_weekday and sp.period = m.period)
        and not exists (select 1 from substitutions s
                          where s.substitute_code = c.teacher_code and s.leave_date = p_date
                            and s.period = m.period)
        and not exists (select 1 from _assigned a where a.period = m.period and a.sub_code = c.teacher_code)
        and not c.subbed
        and c.load + 1 <= 5
    ) asc, m.period asc
    limit 1;
    exit when not found;

    -- fully-eligible pick
    select c.teacher_code into v_pick
    from _cand c
    where not exists (select 1 from schedule_periods sp
                        where sp.semester_id = v_sem and sp.teacher_code = c.teacher_code
                          and sp.day = v_weekday and sp.period = v_p)
      and not exists (select 1 from substitutions s
                        where s.substitute_code = c.teacher_code and s.leave_date = p_date and s.period = v_p)
      and not exists (select 1 from _assigned a where a.period = v_p and a.sub_code = c.teacher_code)
      and not c.subbed
      and c.load + 1 <= 5
    order by c.balance asc, c.load asc, random()
    limit 1;

    if found then
      v_status := 'assigned';
    else
      -- forced cover: relax soft constraints, keep hard ones (free at slot, not absent)
      select c.teacher_code into v_pick
      from _cand c
      where not exists (select 1 from schedule_periods sp
                          where sp.semester_id = v_sem and sp.teacher_code = c.teacher_code
                            and sp.day = v_weekday and sp.period = v_p)
        and not exists (select 1 from substitutions s
                          where s.substitute_code = c.teacher_code and s.leave_date = p_date and s.period = v_p)
        and not exists (select 1 from _assigned a where a.period = v_p and a.sub_code = c.teacher_code)
      order by c.balance asc, c.load asc, random()
      limit 1;
      if found then v_status := 'forced'; else v_status := 'uncovered'; end if;
    end if;

    update _missed set done = true, sub_code = v_pick, status = v_status where period = v_p;
    if v_pick is not null then
      update _cand set load = load + 1, subbed = true where teacher_code = v_pick;
      insert into _assigned (period, sub_code) values (v_p, v_pick);
    end if;
  end loop;

  select jsonb_build_object(
    'semester_id', v_sem,
    'teacher_code', p_teacher_code,
    'teacher_name', (select name from teachers where code = p_teacher_code),
    'date', p_date,
    'weekday', v_weekday,
    'span', p_span,
    'penalty', (select count(*) from _missed),
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'period', m.period,
        'subject_code', m.subject_code,
        'class_group', m.class_group,
        'room', m.room,
        'substitute_code', m.sub_code,
        'substitute_name', (select name from teachers where code = m.sub_code),
        'substitute_balance', (select balance from teacher_balances where semester_id = v_sem and teacher_code = m.sub_code),
        'status', m.status
      ) order by m.period) from _missed m), '[]'::jsonb),
    'summary', jsonb_build_object(
      'missed', (select count(*) from _missed),
      'assigned', (select count(*) from _missed where status = 'assigned'),
      'forced', (select count(*) from _missed where status = 'forced'),
      'uncovered', (select count(*) from _missed where status = 'uncovered')
    )
  ) into v_result;

  return v_result;
end $$;

-- ---------------------------------------------------------------------------
-- commit_unplanned_leave: persist the reviewed proposal atomically (ADR-0003/0006).
-- p_assignments = jsonb array of {period, substitute_code, status}. Subject/room
-- are re-derived from the schedule, not trusted from the client.
-- ---------------------------------------------------------------------------
create or replace function commit_unplanned_leave(
  p_teacher_code text, p_date date, p_span leave_span, p_assignments jsonb,
  p_note text default null, p_replace_leave_id uuid default null,
  p_override boolean default false, p_override_reason text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_sem uuid; v_weekday day_of_week; v_dow int; v_lo int; v_hi int;
  v_leave uuid; a jsonb; v_period int; v_sub text; v_status sub_status;
  v_subject text; v_cg text; v_room text; v_missed int; v_given int;
begin
  select id into v_sem from semesters where status = 'active';
  if v_sem is null then raise exception 'no active semester'; end if;
  v_dow := extract(dow from p_date)::int;
  if v_dow < 1 or v_dow > 5 then raise exception 'leave date % is not a school day', p_date; end if;
  v_weekday := (array['MON','TUE','WED','THU','FRI'])[v_dow]::day_of_week;
  if p_span = 'full' then v_lo := 1; v_hi := 9;
  elsif p_span = 'morning' then v_lo := 1; v_hi := 5; else v_lo := 6; v_hi := 9; end if;

  if p_replace_leave_id is not null then
    perform _assert_editable_and_audit(p_replace_leave_id, p_override, p_override_reason, 'edit');
    delete from leaves where id = p_replace_leave_id;
  end if;

  select count(*) into v_missed from schedule_periods
    where semester_id = v_sem and teacher_code = p_teacher_code and day = v_weekday
      and period_type = 'teaching' and period between v_lo and v_hi;
  select count(*) into v_given from jsonb_array_elements(p_assignments);
  if v_given <> v_missed then
    raise exception 'got % assignments but the absent teacher has % missed teaching periods', v_given, v_missed;
  end if;

  insert into leaves (semester_id, teacher_code, leave_date, weekday, span, mode, note, created_date)
  values (v_sem, p_teacher_code, p_date, v_weekday, p_span, 'unplanned', p_note,
          (now() at time zone 'Asia/Bangkok')::date)
  returning id into v_leave;

  for a in select value from jsonb_array_elements(p_assignments) value loop
    v_period := (a->>'period')::int;
    v_sub := nullif(a->>'substitute_code', '');
    v_status := (a->>'status')::sub_status;

    select subject_code, class_group, room into v_subject, v_cg, v_room
      from schedule_periods
      where semester_id = v_sem and teacher_code = p_teacher_code and day = v_weekday
        and period = v_period and period_type = 'teaching';
    if not found then raise exception 'period % is not a teaching period of %', v_period, p_teacher_code; end if;
    if v_period < v_lo or v_period > v_hi then raise exception 'period % is outside the span', v_period; end if;

    insert into substitutions
      (leave_id, semester_id, leave_date, period, subject_code, class_group, room, substitute_code, status)
    values (v_leave, v_sem, p_date, v_period, v_subject, v_cg, v_room, v_sub, v_status);

    insert into point_ledger (semester_id, teacher_code, leave_id, delta, reason)
    values (v_sem, p_teacher_code, v_leave, -1, 'absence');

    if v_sub is not null and v_status in ('assigned', 'forced') then
      insert into point_ledger (semester_id, teacher_code, leave_id, delta, reason)
      values (v_sem, v_sub, v_leave, 1, 'substitution');
    end if;
  end loop;

  return v_leave;
end $$;

-- ---------------------------------------------------------------------------
-- commit_planned_leave: every missed period must have a named substitute; caps
-- do not apply; point-neutral (no ledger entries). Hard conflicts are allowed
-- (warned in the UI). p_assignments = jsonb array of {period, substitute_code}.
-- ---------------------------------------------------------------------------
create or replace function commit_planned_leave(
  p_teacher_code text, p_date date, p_span leave_span, p_assignments jsonb,
  p_note text default null, p_replace_leave_id uuid default null,
  p_override boolean default false, p_override_reason text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_sem uuid; v_weekday day_of_week; v_dow int; v_lo int; v_hi int;
  v_leave uuid; a jsonb; v_period int; v_sub text;
  v_subject text; v_cg text; v_room text; v_missed int; v_given int;
begin
  select id into v_sem from semesters where status = 'active';
  if v_sem is null then raise exception 'no active semester'; end if;
  v_dow := extract(dow from p_date)::int;
  if v_dow < 1 or v_dow > 5 then raise exception 'leave date % is not a school day', p_date; end if;
  v_weekday := (array['MON','TUE','WED','THU','FRI'])[v_dow]::day_of_week;
  if p_span = 'full' then v_lo := 1; v_hi := 9;
  elsif p_span = 'morning' then v_lo := 1; v_hi := 5; else v_lo := 6; v_hi := 9; end if;

  if p_replace_leave_id is not null then
    perform _assert_editable_and_audit(p_replace_leave_id, p_override, p_override_reason, 'edit');
    delete from leaves where id = p_replace_leave_id;
  end if;

  select count(*) into v_missed from schedule_periods
    where semester_id = v_sem and teacher_code = p_teacher_code and day = v_weekday
      and period_type = 'teaching' and period between v_lo and v_hi;
  select count(*) into v_given from jsonb_array_elements(p_assignments);
  if v_given <> v_missed then
    raise exception 'planned leave must cover every missed period (% of %)', v_given, v_missed;
  end if;

  insert into leaves (semester_id, teacher_code, leave_date, weekday, span, mode, note, created_date)
  values (v_sem, p_teacher_code, p_date, v_weekday, p_span, 'planned', p_note,
          (now() at time zone 'Asia/Bangkok')::date)
  returning id into v_leave;

  for a in select value from jsonb_array_elements(p_assignments) value loop
    v_period := (a->>'period')::int;
    v_sub := nullif(a->>'substitute_code', '');
    if v_sub is null then
      raise exception 'planned leave requires a substitute for every period (missing at period %)', v_period;
    end if;

    select subject_code, class_group, room into v_subject, v_cg, v_room
      from schedule_periods
      where semester_id = v_sem and teacher_code = p_teacher_code and day = v_weekday
        and period = v_period and period_type = 'teaching';
    if not found then raise exception 'period % is not a teaching period of %', v_period, p_teacher_code; end if;

    insert into substitutions
      (leave_id, semester_id, leave_date, period, subject_code, class_group, room, substitute_code, status)
    values (v_leave, v_sem, p_date, v_period, v_subject, v_cg, v_room, v_sub, 'assigned');
  end loop;

  return v_leave;
end $$;

-- ---------------------------------------------------------------------------
-- cancel_leave: reverse everything (cascade deletes substitutions + ledger).
-- ---------------------------------------------------------------------------
create or replace function cancel_leave(
  p_leave_id uuid, p_override boolean default false, p_override_reason text default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  perform _assert_editable_and_audit(p_leave_id, p_override, p_override_reason, 'cancel');
  delete from leaves where id = p_leave_id;
end $$;

-- ---------------------------------------------------------------------------
-- grants: definer functions are execute-to-PUBLIC by default; lock that down.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public;
grant execute on all functions in schema public to authenticated;
