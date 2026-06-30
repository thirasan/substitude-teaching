import { supabase } from './supabase'
import type {
  CsvRow,
  LeaveRow,
  LeaveSpan,
  PreviewResult,
  Semester,
  SchedulePeriod,
  Substitution,
  Teacher,
  TeacherBalance,
} from './types'

export async function getActiveSemester(): Promise<Semester | null> {
  const { data, error } = await supabase
    .from('semesters')
    .select('*')
    .eq('status', 'active')
    .maybeSingle()
  if (error) throw error
  return (data as Semester) ?? null
}

export async function getArchivedSemesters(): Promise<Semester[]> {
  const { data, error } = await supabase
    .from('semesters')
    .select('*')
    .eq('status', 'archived')
    .order('be_year', { ascending: false })
    .order('term', { ascending: false })
  if (error) throw error
  return (data ?? []) as Semester[]
}

export async function lockInSemester(
  term: number,
  beYear: number,
  mode: 'new' | 'correction',
  rows: CsvRow[],
): Promise<{ semester_id: string; periods: number }> {
  const { data, error } = await supabase.rpc('lock_in_semester', {
    p_term: term,
    p_be_year: beYear,
    p_mode: mode,
    p_rows: rows,
  })
  if (error) throw error
  return data as { semester_id: string; periods: number }
}

export async function getBalances(semesterId: string): Promise<TeacherBalance[]> {
  const { data, error } = await supabase
    .from('teacher_balances')
    .select('*')
    .eq('semester_id', semesterId)
    .order('balance', { ascending: true })
    .order('teacher_code', { ascending: true })
  if (error) throw error
  return (data ?? []) as TeacherBalance[]
}

export async function getAllTeachers(): Promise<Teacher[]> {
  const { data, error } = await supabase.from('teachers').select('*').order('code')
  if (error) throw error
  return (data ?? []) as Teacher[]
}

export async function getSchedule(
  semesterId: string,
  teacherCode?: string,
): Promise<SchedulePeriod[]> {
  let q = supabase.from('schedule_periods').select('*').eq('semester_id', semesterId)
  if (teacherCode) q = q.eq('teacher_code', teacherCode)
  const { data, error } = await q
  if (error) throw error
  return (data ?? []) as SchedulePeriod[]
}

export async function previewUnplanned(
  teacherCode: string,
  date: string,
  span: LeaveSpan,
): Promise<PreviewResult> {
  const { data, error } = await supabase.rpc('preview_unplanned_leave', {
    p_teacher_code: teacherCode,
    p_date: date,
    p_span: span,
  })
  if (error) throw error
  return data as PreviewResult
}

export interface UnplannedAssignmentInput {
  period: number
  substitute_code: string | null
  status: 'assigned' | 'forced' | 'uncovered'
}

export async function commitUnplanned(args: {
  teacherCode: string
  date: string
  span: LeaveSpan
  assignments: UnplannedAssignmentInput[]
  note?: string | null
  replaceLeaveId?: string | null
  override?: boolean
  overrideReason?: string | null
}): Promise<string> {
  const { data, error } = await supabase.rpc('commit_unplanned_leave', {
    p_teacher_code: args.teacherCode,
    p_date: args.date,
    p_span: args.span,
    p_assignments: args.assignments,
    p_note: args.note ?? null,
    p_replace_leave_id: args.replaceLeaveId ?? null,
    p_override: args.override ?? false,
    p_override_reason: args.overrideReason ?? null,
  })
  if (error) throw error
  return data as string
}

export async function commitPlanned(args: {
  teacherCode: string
  date: string
  span: LeaveSpan
  assignments: { period: number; substitute_code: string }[]
  note?: string | null
  replaceLeaveId?: string | null
  override?: boolean
  overrideReason?: string | null
}): Promise<string> {
  const { data, error } = await supabase.rpc('commit_planned_leave', {
    p_teacher_code: args.teacherCode,
    p_date: args.date,
    p_span: args.span,
    p_assignments: args.assignments,
    p_note: args.note ?? null,
    p_replace_leave_id: args.replaceLeaveId ?? null,
    p_override: args.override ?? false,
    p_override_reason: args.overrideReason ?? null,
  })
  if (error) throw error
  return data as string
}

export async function cancelLeave(
  leaveId: string,
  override = false,
  overrideReason?: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('cancel_leave', {
    p_leave_id: leaveId,
    p_override: override,
    p_override_reason: overrideReason ?? null,
  })
  if (error) throw error
}

export interface DailyLeave {
  leave: LeaveRow
  teacherName: string
  subs: (Substitution & { substituteName: string | null })[]
}

// Everything happening on one date: each absent teacher and their covers.
export async function getDaily(semesterId: string, date: string): Promise<DailyLeave[]> {
  const [teachers, leavesRes, subsRes] = await Promise.all([
    getAllTeachers(),
    supabase
      .from('leaves')
      .select('*')
      .eq('semester_id', semesterId)
      .eq('leave_date', date),
    supabase
      .from('substitutions')
      .select('*')
      .eq('semester_id', semesterId)
      .eq('leave_date', date)
      .order('period'),
  ])
  if (leavesRes.error) throw leavesRes.error
  if (subsRes.error) throw subsRes.error

  const nameOf = new Map(teachers.map((t) => [t.code, `${t.title ?? ''}${t.name}`]))
  const leaves = (leavesRes.data ?? []) as LeaveRow[]
  const subs = (subsRes.data ?? []) as Substitution[]

  return leaves.map((leave) => ({
    leave,
    teacherName: nameOf.get(leave.teacher_code) ?? leave.teacher_code,
    subs: subs
      .filter((s) => s.leave_id === leave.id)
      .map((s) => ({
        ...s,
        substituteName: s.substitute_code ? (nameOf.get(s.substitute_code) ?? s.substitute_code) : null,
      })),
  }))
}

export async function getLeavesForTeacher(
  semesterId: string,
  teacherCode: string,
): Promise<LeaveRow[]> {
  const { data, error } = await supabase
    .from('leaves')
    .select('*')
    .eq('semester_id', semesterId)
    .eq('teacher_code', teacherCode)
    .order('leave_date', { ascending: false })
  if (error) throw error
  return (data ?? []) as LeaveRow[]
}

export async function countLeaves(semesterId: string): Promise<number> {
  const { count, error } = await supabase
    .from('leaves')
    .select('*', { count: 'exact', head: true })
    .eq('semester_id', semesterId)
  if (error) throw error
  return count ?? 0
}

export interface LeaveWithName extends LeaveRow {
  teacherName: string
}

export async function getRecentLeaves(
  semesterId: string,
  limit = 40,
): Promise<LeaveWithName[]> {
  const [teachers, res] = await Promise.all([
    getAllTeachers(),
    supabase
      .from('leaves')
      .select('*')
      .eq('semester_id', semesterId)
      .order('leave_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit),
  ])
  if (res.error) throw res.error
  const nameOf = new Map(teachers.map((t) => [t.code, `${t.title ?? ''}${t.name}`]))
  return ((res.data ?? []) as LeaveRow[]).map((l) => ({
    ...l,
    teacherName: nameOf.get(l.teacher_code) ?? l.teacher_code,
  }))
}

export interface AuditEntry {
  id: string
  leave_id: string | null
  action: string
  reason: string
  created_at: string
}

export async function getAuditLog(): Promise<AuditEntry[]> {
  const { data, error } = await supabase
    .from('override_audit')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as AuditEntry[]
}
