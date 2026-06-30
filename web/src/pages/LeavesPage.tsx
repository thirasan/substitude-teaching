import { useEffect, useMemo, useState } from 'react'
import {
  cancelLeave,
  commitPlanned,
  commitUnplanned,
  getActiveSemester,
  getBalances,
  getRecentLeaves,
  getSchedule,
  previewUnplanned,
  type LeaveWithName,
  type UnplannedAssignmentInput,
} from '../lib/api'
import type {
  LeaveSpan,
  LeaveMode,
  PreviewResult,
  SchedulePeriod,
  Semester,
  SubStatus,
  TeacherBalance,
} from '../lib/types'
import {
  DAY_TH,
  MODE_TH,
  SPAN_TH,
  STATUS_TH,
  fullName,
  weekdayOf,
} from '../lib/types'
import { PageTitle, NoSemester, Spinner, ErrorBox } from '../ui/common'

function todayISO() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function spanRange(span: LeaveSpan): [number, number] {
  if (span === 'full') return [1, 9]
  if (span === 'morning') return [1, 5]
  return [6, 9]
}

interface EditRow {
  period: number
  subject_code: string
  class_group: string | null
  room: string | null
  substitute_code: string | null
  status: SubStatus
}

export function LeavesPage() {
  const [sem, setSem] = useState<Semester | null>(null)
  const [roster, setRoster] = useState<TeacherBalance[]>([])
  const [schedule, setSchedule] = useState<SchedulePeriod[]>([])
  const [recent, setRecent] = useState<LeaveWithName[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  const [teacherCode, setTeacherCode] = useState('')
  const [date, setDate] = useState(todayISO())
  const [span, setSpan] = useState<LeaveSpan>('full')
  const [mode, setMode] = useState<LeaveMode>('unplanned')
  const [note, setNote] = useState('')

  const [preview, setPreview] = useState<PreviewResult | null>(null)
  const [rows, setRows] = useState<EditRow[]>([])
  const [plannedSubs, setPlannedSubs] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const weekday = weekdayOf(date)

  async function reloadRecent(semId: string) {
    setRecent(await getRecentLeaves(semId))
  }

  useEffect(() => {
    void (async () => {
      try {
        const s = await getActiveSemester()
        setSem(s)
        if (s) {
          const [bal, sch] = await Promise.all([getBalances(s.id), getSchedule(s.id)])
          setRoster(bal)
          setSchedule(sch)
          await reloadRecent(s.id)
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e))
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  // reset proposal whenever the inputs change
  useEffect(() => {
    setPreview(null)
    setRows([])
    setPlannedSubs({})
    setMsg(null)
  }, [teacherCode, date, span, mode])

  // the absent teacher's missed teaching periods for the chosen day/span
  const missed = useMemo(() => {
    if (!teacherCode || !weekday) return []
    const [lo, hi] = spanRange(span)
    return schedule
      .filter(
        (p) =>
          p.teacher_code === teacherCode &&
          p.day === weekday &&
          p.period_type === 'teaching' &&
          p.period >= lo &&
          p.period <= hi,
      )
      .sort((a, b) => a.period - b.period)
  }, [schedule, teacherCode, weekday, span])

  // is a candidate already busy (own lesson/duty) at this weekday+period?
  const busyAt = useMemo(() => {
    const set = new Set(schedule.map((p) => `${p.teacher_code}|${p.day}|${p.period}`))
    return (code: string, period: number) => set.has(`${code}|${weekday}|${period}`)
  }, [schedule, weekday])

  async function runPreview() {
    setBusy(true)
    setMsg(null)
    try {
      const res = await previewUnplanned(teacherCode, date, span)
      setPreview(res)
      setRows(
        res.assignments.map((a) => ({
          period: a.period,
          subject_code: a.subject_code,
          class_group: a.class_group,
          room: a.room,
          substitute_code: a.substitute_code,
          status: a.status,
        })),
      )
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  function overrideRow(period: number, code: string) {
    setRows((prev) =>
      prev.map((r) =>
        r.period === period
          ? {
              ...r,
              substitute_code: code || null,
              status: code ? 'assigned' : 'uncovered',
            }
          : r,
      ),
    )
  }

  async function submitUnplanned() {
    setBusy(true)
    setMsg(null)
    try {
      const assignments: UnplannedAssignmentInput[] = rows.map((r) => ({
        period: r.period,
        substitute_code: r.substitute_code,
        status: r.status,
      }))
      await commitUnplanned({ teacherCode, date, span, assignments, note })
      setMsg({ ok: true, text: 'บันทึกการลาแล้ว' })
      setPreview(null)
      setRows([])
      setNote('')
      if (sem) await reloadRecent(sem.id)
      setRoster(sem ? await getBalances(sem.id) : roster)
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  async function submitPlanned() {
    setBusy(true)
    setMsg(null)
    try {
      const assignments = missed.map((m) => ({
        period: m.period,
        substitute_code: plannedSubs[m.period] ?? '',
      }))
      if (assignments.some((a) => !a.substitute_code)) {
        throw new Error('ลาแบบมีแผนต้องระบุครูสอนแทนให้ครบทุกคาบ')
      }
      await commitPlanned({ teacherCode, date, span, assignments, note })
      setMsg({ ok: true, text: 'บันทึกการลาแบบมีแผนแล้ว' })
      setPlannedSubs({})
      setNote('')
      if (sem) await reloadRecent(sem.id)
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  function leaveLocked(l: LeaveWithName): boolean {
    const t = todayISO()
    return l.mode === 'unplanned' ? l.created_date < t : l.leave_date < t
  }

  async function onCancel(l: LeaveWithName) {
    const locked = leaveLocked(l)
    let reason: string | null = null
    if (locked) {
      reason = window.prompt('การลานี้ถูกล็อกแล้ว ระบุเหตุผลสำหรับการแก้ไขโดยผู้ดูแล:')
      if (reason === null) return
      if (!reason.trim()) {
        alert('ต้องระบุเหตุผล')
        return
      }
    } else if (!window.confirm('ยืนยันการยกเลิกการลานี้? คะแนนที่เกี่ยวข้องจะถูกย้อนกลับทั้งหมด')) {
      return
    }
    try {
      await cancelLeave(l.id, locked, reason)
      if (sem) {
        await reloadRecent(sem.id)
        setRoster(await getBalances(sem.id))
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e))
    }
  }

  if (loading) return <Spinner />
  if (err) return <ErrorBox>{err}</ErrorBox>
  if (!sem) return <NoSemester />

  const rosterForSub = roster.filter((r) => r.teacher_code !== teacherCode)

  return (
    <div className="space-y-6">
      <PageTitle subtitle={`ภาคเรียน ${sem.term}/${sem.be_year}`}>บันทึกการลา</PageTitle>

      {/* form */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
        <div className="flex flex-wrap gap-4">
          <label className="text-sm">
            <div className="text-slate-500 mb-1">ครูที่ลา</div>
            <select
              value={teacherCode}
              onChange={(e) => setTeacherCode(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 min-w-56"
            >
              <option value="">— เลือกครู —</option>
              {roster.map((r) => (
                <option key={r.teacher_code} value={r.teacher_code}>
                  {r.teacher_code} {fullName(r)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <div className="text-slate-500 mb-1">วันที่ลา</div>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </label>
          <label className="text-sm">
            <div className="text-slate-500 mb-1">ช่วงเวลา</div>
            <select
              value={span}
              onChange={(e) => setSpan(e.target.value as LeaveSpan)}
              className="rounded-lg border border-slate-300 px-3 py-1.5"
            >
              {(['full', 'morning', 'afternoon'] as LeaveSpan[]).map((s) => (
                <option key={s} value={s}>
                  {SPAN_TH[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <div className="text-slate-500 mb-1">รูปแบบ</div>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as LeaveMode)}
              className="rounded-lg border border-slate-300 px-3 py-1.5"
            >
              <option value="unplanned">{MODE_TH.unplanned} (จัดให้อัตโนมัติ)</option>
              <option value="planned">{MODE_TH.planned} (เลือกเอง)</option>
            </select>
          </label>
        </div>

        {weekday ? (
          <p className="text-xs text-slate-400">
            {DAY_TH[weekday]} · ครูคนนี้มีคาบสอน {missed.length} คาบในช่วงที่เลือก
          </p>
        ) : (
          <p className="text-xs text-amber-600">วันที่เลือกเป็นวันหยุดสุดสัปดาห์ (ไม่มีคาบเรียน)</p>
        )}

        <label className="text-sm block">
          <div className="text-slate-500 mb-1">หมายเหตุ (ถ้ามี)</div>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 w-full max-w-md"
          />
        </label>
      </div>

      {msg && (
        <div
          className={`rounded-lg px-3 py-2 text-sm ${
            msg.ok
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
              : 'bg-red-50 border border-red-200 text-red-700'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* unplanned */}
      {mode === 'unplanned' && teacherCode && weekday && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">จัดครูสอนแทนอัตโนมัติ</h2>
            <button
              onClick={runPreview}
              disabled={busy || missed.length === 0}
              className="rounded-lg bg-indigo-600 text-white px-4 py-1.5 text-sm font-medium disabled:opacity-50"
            >
              {busy ? 'กำลังค้นหา…' : 'เสนอครูสอนแทน'}
            </button>
          </div>
          {missed.length === 0 && (
            <p className="text-sm text-slate-400">ไม่มีคาบสอนในช่วงที่เลือก จึงไม่ต้องจัดสอนแทน</p>
          )}

          {preview && (
            <>
              <p className="text-sm text-slate-500">
                ครู{preview.teacher_name} จะถูกหักคะแนน{' '}
                <span className="font-medium text-red-600">{preview.penalty}</span> คะแนน · จัดได้{' '}
                {preview.summary.assigned} · ฝืนเงื่อนไข {preview.summary.forced} · ไม่มีผู้สอนแทน{' '}
                {preview.summary.uncovered}
              </p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-left">
                    <th className="px-3 py-2">คาบ</th>
                    <th className="px-3 py-2">วิชา / ห้อง</th>
                    <th className="px-3 py-2">ครูสอนแทน (คะแนน)</th>
                    <th className="px-3 py-2">สถานะ</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.period} className="border-t border-slate-100">
                      <td className="px-3 py-2 tabular-nums">{r.period}</td>
                      <td className="px-3 py-2">
                        {r.subject_code} {r.class_group} {r.room && <span className="text-slate-400">· {r.room}</span>}
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={r.substitute_code ?? ''}
                          onChange={(e) => overrideRow(r.period, e.target.value)}
                          className="rounded border border-slate-300 px-2 py-1 max-w-64"
                        >
                          <option value="">— ไม่มีผู้สอนแทน —</option>
                          {rosterForSub.map((t) => (
                            <option key={t.teacher_code} value={t.teacher_code}>
                              {fullName(t)} ({t.balance > 0 ? `+${t.balance}` : t.balance})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={
                            r.status === 'forced'
                              ? 'text-amber-600'
                              : r.status === 'uncovered'
                                ? 'text-red-600'
                                : 'text-emerald-600'
                          }
                        >
                          {STATUS_TH[r.status]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex justify-end">
                <button
                  onClick={submitUnplanned}
                  disabled={busy}
                  className="rounded-lg bg-emerald-600 text-white px-5 py-2 text-sm font-medium disabled:opacity-50"
                >
                  บันทึกการลา
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* planned */}
      {mode === 'planned' && teacherCode && weekday && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <h2 className="font-medium">ระบุครูสอนแทนที่ตกลงไว้ล่วงหน้า</h2>
          {missed.length === 0 ? (
            <p className="text-sm text-slate-400">ไม่มีคาบสอนในช่วงที่เลือก</p>
          ) : (
            <>
              <p className="text-xs text-slate-400">ต้องระบุครูสอนแทนให้ครบทุกคาบ (ลาแบบมีแผนไม่คิดคะแนน)</p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-left">
                    <th className="px-3 py-2">คาบ</th>
                    <th className="px-3 py-2">วิชา / ห้อง</th>
                    <th className="px-3 py-2">ครูสอนแทน</th>
                  </tr>
                </thead>
                <tbody>
                  {missed.map((m) => {
                    const chosen = plannedSubs[m.period] ?? ''
                    const conflict = chosen && busyAt(chosen, m.period)
                    return (
                      <tr key={m.period} className="border-t border-slate-100">
                        <td className="px-3 py-2 tabular-nums">{m.period}</td>
                        <td className="px-3 py-2">
                          {m.subject_code} {m.class_group}{' '}
                          {m.room && <span className="text-slate-400">· {m.room}</span>}
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={chosen}
                            onChange={(e) =>
                              setPlannedSubs((p) => ({ ...p, [m.period]: e.target.value }))
                            }
                            className="rounded border border-slate-300 px-2 py-1 max-w-64"
                          >
                            <option value="">— เลือกครู —</option>
                            {rosterForSub.map((t) => (
                              <option key={t.teacher_code} value={t.teacher_code}>
                                {fullName(t)}
                              </option>
                            ))}
                          </select>
                          {conflict && (
                            <span className="text-amber-600 text-xs ml-2">
                              ⚠ ครูคนนี้มีคาบสอนในคาบนี้
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <div className="flex justify-end">
                <button
                  onClick={submitPlanned}
                  disabled={busy}
                  className="rounded-lg bg-emerald-600 text-white px-5 py-2 text-sm font-medium disabled:opacity-50"
                >
                  บันทึกการลา
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* recent leaves */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <h2 className="font-medium mb-3">การลาล่าสุด</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-left">
              <th className="px-3 py-2">วันที่</th>
              <th className="px-3 py-2">ครู</th>
              <th className="px-3 py-2">รูปแบบ</th>
              <th className="px-3 py-2">ช่วง</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {recent.map((l) => (
              <tr key={l.id} className="border-t border-slate-100">
                <td className="px-3 py-2 tabular-nums">{l.leave_date}</td>
                <td className="px-3 py-2">{l.teacherName}</td>
                <td className="px-3 py-2">{MODE_TH[l.mode]}</td>
                <td className="px-3 py-2">{SPAN_TH[l.span]}</td>
                <td className="px-3 py-2 text-right">
                  <button
                    onClick={() => onCancel(l)}
                    className="text-red-600 hover:underline text-xs"
                  >
                    {leaveLocked(l) ? 'ยกเลิก (ล็อก)' : 'ยกเลิก'}
                  </button>
                </td>
              </tr>
            ))}
            {recent.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                  ยังไม่มีการลา
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
