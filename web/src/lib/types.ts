// Domain types + Thai display helpers. Mirrors the DB schema (see CONTEXT.md).

export type DayOfWeek = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI'
export type PeriodKind = 'teaching' | 'duty'
export type LeaveSpan = 'full' | 'morning' | 'afternoon'
export type LeaveMode = 'planned' | 'unplanned'
export type SubStatus = 'assigned' | 'forced' | 'uncovered'
export type SemesterStatus = 'active' | 'archived'

export interface Semester {
  id: string
  term: number
  be_year: number
  status: SemesterStatus
  created_at: string
}

export interface Teacher {
  code: string
  name: string
  title: string | null
}

export interface SchedulePeriod {
  id: string
  semester_id: string
  teacher_code: string
  day: DayOfWeek
  period: number
  period_type: PeriodKind
  subject_code: string
  class_group: string | null
  room: string | null
}

export interface TeacherBalance {
  semester_id: string
  teacher_code: string
  name: string
  title: string | null
  balance: number
}

export interface LeaveRow {
  id: string
  semester_id: string
  teacher_code: string
  leave_date: string
  weekday: DayOfWeek
  span: LeaveSpan
  mode: LeaveMode
  note: string | null
  created_at: string
  created_date: string
}

export interface Substitution {
  id: string
  leave_id: string
  semester_id: string
  leave_date: string
  period: number
  subject_code: string
  class_group: string | null
  room: string | null
  substitute_code: string | null
  status: SubStatus
}

// Canonical CSV import row (ADR-0004)
export interface CsvRow {
  teacher_code: string
  teacher_name: string
  title?: string | null
  day: DayOfWeek
  period: number
  period_type: PeriodKind
  subject_code: string
  class_group?: string | null
  room?: string | null
}

// preview_unplanned_leave result
export interface PreviewAssignment {
  period: number
  subject_code: string
  class_group: string | null
  room: string | null
  substitute_code: string | null
  substitute_name: string | null
  substitute_balance: number | null
  status: SubStatus
}

export interface PreviewResult {
  semester_id: string
  teacher_code: string
  teacher_name: string
  date: string
  weekday: DayOfWeek
  span: LeaveSpan
  penalty: number
  assignments: PreviewAssignment[]
  summary: { missed: number; assigned: number; forced: number; uncovered: number }
}

// ---- display helpers ----
export const DAYS: DayOfWeek[] = ['MON', 'TUE', 'WED', 'THU', 'FRI']
export const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8, 9]

export const DAY_TH: Record<DayOfWeek, string> = {
  MON: 'จันทร์',
  TUE: 'อังคาร',
  WED: 'พุธ',
  THU: 'พฤหัสบดี',
  FRI: 'ศุกร์',
}

export const PERIOD_TIME: Record<number, string> = {
  1: '08.20–09.20',
  2: '09.20–10.20',
  3: '10.20–11.20',
  4: '11.20–12.20',
  5: '12.20–13.20',
  6: '13.20–14.20',
  7: '14.20–15.20',
  8: '15.20–16.20',
  9: '16.20–17.20',
}

export const SPAN_TH: Record<LeaveSpan, string> = {
  full: 'เต็มวัน',
  morning: 'ครึ่งเช้า (คาบ 1–5)',
  afternoon: 'ครึ่งบ่าย (คาบ 6–9)',
}

export const MODE_TH: Record<LeaveMode, string> = {
  planned: 'ลาแบบมีแผน',
  unplanned: 'ลาแบบไม่มีแผน',
}

export const STATUS_TH: Record<SubStatus, string> = {
  assigned: 'จัดแล้ว',
  forced: 'จัดแบบฝืนเงื่อนไข',
  uncovered: 'ไม่มีผู้สอนแทน',
}

// JS getDay() (0=Sun..6=Sat) → our DayOfWeek, or null for weekends
export function weekdayOf(dateISO: string): DayOfWeek | null {
  const d = new Date(dateISO + 'T00:00:00')
  const dow = d.getDay()
  if (dow < 1 || dow > 5) return null
  return (['MON', 'TUE', 'WED', 'THU', 'FRI'] as DayOfWeek[])[dow - 1]
}

export function fullName(t: { title?: string | null; name: string }): string {
  return `${t.title ?? ''}${t.name}`
}
