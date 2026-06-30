import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  countLeaves,
  getActiveSemester,
  getBalances,
  getDaily,
  getRecentLeaves,
  getSchedule,
  type DailyLeave,
  type LeaveWithName,
} from '../lib/api'
import type { Semester, TeacherBalance } from '../lib/types'
import { DAY_TH, MODE_TH, SPAN_TH, fullName, weekdayOf } from '../lib/types'
import { PageTitle, NoSemester, Spinner, ErrorBox } from '../ui/common'

function todayISO() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function StatCard({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <div className="text-sm text-slate-500">{label}</div>
      <div className={`text-2xl font-semibold mt-1 ${tone ?? ''}`}>{value}</div>
    </div>
  )
}

export function Dashboard() {
  const [sem, setSem] = useState<Semester | null>(null)
  const [balances, setBalances] = useState<TeacherBalance[]>([])
  const [teaching, setTeaching] = useState(0)
  const [duty, setDuty] = useState(0)
  const [leaveTotal, setLeaveTotal] = useState(0)
  const [today, setToday] = useState<DailyLeave[]>([])
  const [recent, setRecent] = useState<LeaveWithName[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  const date = todayISO()
  const weekday = weekdayOf(date)

  useEffect(() => {
    void (async () => {
      try {
        const s = await getActiveSemester()
        setSem(s)
        if (!s) return
        const [bal, sched, count, daily, rec] = await Promise.all([
          getBalances(s.id),
          getSchedule(s.id),
          countLeaves(s.id),
          getDaily(s.id, date),
          getRecentLeaves(s.id, 6),
        ])
        setBalances(bal)
        setTeaching(sched.filter((p) => p.period_type === 'teaching').length)
        setDuty(sched.filter((p) => p.period_type === 'duty').length)
        setLeaveTotal(count)
        setToday(daily)
        setRecent(rec)
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e))
      } finally {
        setLoading(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (loading) return <Spinner />
  if (err) return <ErrorBox>{err}</ErrorBox>
  if (!sem) return <NoSemester />

  // today coverage rollup
  const cov = { assigned: 0, forced: 0, uncovered: 0 }
  for (const d of today)
    for (const s of d.subs) {
      if (s.status === 'assigned') cov.assigned++
      else if (s.status === 'forced') cov.forced++
      else cov.uncovered++
    }
  const lowest = balances.slice(0, 5)

  return (
    <div className="space-y-6">
      <PageTitle subtitle={`ภาคเรียน ${sem.term}/${sem.be_year}`}>แดชบอร์ด</PageTitle>

      {/* stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="ครูในกลุ่มสาระ" value={balances.length} />
        <StatCard label="คาบสอน (ต้องหาแทน)" value={teaching} />
        <StatCard label="คาบปฏิบัติหน้าที่ (ไม่หาแทน)" value={duty} />
        <StatCard label="การลาทั้งหมดภาคเรียนนี้" value={leaveTotal} />
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* today */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-medium">
              วันนี้ {weekday ? `· วัน${DAY_TH[weekday]}` : ''}
            </h2>
            <Link to="/daily" className="text-sm text-indigo-600">
              ใบจัดครูสอนแทน →
            </Link>
          </div>
          {!weekday ? (
            <p className="text-slate-400 text-sm">วันหยุดสุดสัปดาห์ — ไม่มีคาบเรียน</p>
          ) : today.length === 0 ? (
            <p className="text-slate-400 text-sm">ไม่มีการลาวันนี้</p>
          ) : (
            <>
              <div className="flex gap-2 mb-3 text-sm">
                <span className="rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5">
                  จัดแล้ว {cov.assigned}
                </span>
                {cov.forced > 0 && (
                  <span className="rounded-full bg-amber-50 text-amber-700 px-2.5 py-0.5">
                    ฝืนเงื่อนไข {cov.forced}
                  </span>
                )}
                {cov.uncovered > 0 && (
                  <span className="rounded-full bg-red-50 text-red-700 px-2.5 py-0.5">
                    ไม่มีผู้สอนแทน {cov.uncovered}
                  </span>
                )}
              </div>
              <ul className="space-y-1 text-sm">
                {today.map((d) => (
                  <li key={d.leave.id} className="flex justify-between">
                    <span>{d.teacherName}</span>
                    <span className="text-slate-400">
                      {MODE_TH[d.leave.mode]} · {d.subs.length} คาบ
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {/* lowest balances */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-medium">คะแนนน้อยที่สุด (จัดให้สอนแทนก่อน)</h2>
            <Link to="/standings" className="text-sm text-indigo-600">
              ทั้งหมด →
            </Link>
          </div>
          <ul className="text-sm divide-y divide-slate-100">
            {lowest.map((t, i) => (
              <li key={t.teacher_code} className="flex justify-between py-1.5">
                <span>
                  <span className="text-slate-400 mr-2">{i + 1}.</span>
                  <Link to={`/teachers/${t.teacher_code}`} className="hover:text-indigo-600">
                    {fullName(t)}
                  </Link>
                </span>
                <span
                  className={`tabular-nums font-medium ${
                    t.balance < 0 ? 'text-red-600' : t.balance > 0 ? 'text-emerald-600' : 'text-slate-500'
                  }`}
                >
                  {t.balance > 0 ? `+${t.balance}` : t.balance}
                </span>
              </li>
            ))}
            {lowest.length === 0 && <li className="py-1.5 text-slate-400">ยังไม่มีครู</li>}
          </ul>
        </div>
      </div>

      {/* recent leaves */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-medium">การลาล่าสุด</h2>
          <Link to="/leaves" className="text-sm text-indigo-600">
            บันทึก / จัดการ →
          </Link>
        </div>
        {recent.length === 0 ? (
          <p className="text-slate-400 text-sm">ยังไม่มีการลา</p>
        ) : (
          <ul className="text-sm divide-y divide-slate-100">
            {recent.map((l) => (
              <li key={l.id} className="flex justify-between py-1.5">
                <span>
                  <span className="tabular-nums text-slate-400 mr-3">{l.leave_date}</span>
                  {l.teacherName}
                </span>
                <span className="text-slate-400">
                  {MODE_TH[l.mode]} · {SPAN_TH[l.span]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
