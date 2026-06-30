import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  getActiveSemester,
  getBalances,
  getLeavesForTeacher,
  getSchedule,
} from '../lib/api'
import type { LeaveRow, SchedulePeriod, Semester, TeacherBalance } from '../lib/types'
import { MODE_TH, SPAN_TH, fullName } from '../lib/types'
import { PageTitle, NoSemester, Spinner, ErrorBox } from '../ui/common'
import { TimetableGrid } from '../ui/TimetableGrid'

export function TeacherPage() {
  const { code } = useParams()
  const [sem, setSem] = useState<Semester | null>(null)
  const [roster, setRoster] = useState<TeacherBalance[]>([])
  const [schedule, setSchedule] = useState<SchedulePeriod[]>([])
  const [leaves, setLeaves] = useState<LeaveRow[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      setLoading(true)
      try {
        const s = await getActiveSemester()
        setSem(s)
        if (s) {
          setRoster(await getBalances(s.id))
          if (code) {
            const [sch, lv] = await Promise.all([
              getSchedule(s.id, code),
              getLeavesForTeacher(s.id, code),
            ])
            setSchedule(sch)
            setLeaves(lv)
          }
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e))
      } finally {
        setLoading(false)
      }
    })()
  }, [code])

  if (loading) return <Spinner />
  if (err) return <ErrorBox>{err}</ErrorBox>
  if (!sem) return <NoSemester />

  // list view
  if (!code) {
    return (
      <div>
        <PageTitle subtitle={`ภาคเรียน ${sem.term}/${sem.be_year}`}>ครูในกลุ่มสาระ</PageTitle>
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {roster.map((t) => (
            <Link
              key={t.teacher_code}
              to={`/teachers/${t.teacher_code}`}
              className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-slate-50"
            >
              <span>
                <span className="text-slate-400 mr-2">{t.teacher_code}</span>
                {fullName(t)}
              </span>
              <span className="text-slate-400">คะแนน {t.balance > 0 ? `+${t.balance}` : t.balance}</span>
            </Link>
          ))}
        </div>
      </div>
    )
  }

  // detail view
  const me = roster.find((r) => r.teacher_code === code)
  return (
    <div className="space-y-5">
      <div>
        <Link to="/teachers" className="text-sm text-indigo-600">
          ← ครูทั้งหมด
        </Link>
        <h1 className="text-xl font-semibold mt-1">
          {me ? fullName(me) : code}
          <span className="text-slate-400 text-base ml-2">{code}</span>
        </h1>
        {me && (
          <p className="text-sm text-slate-500">
            คะแนนสะสมภาคเรียนนี้:{' '}
            <span
              className={`font-medium ${
                me.balance < 0 ? 'text-red-600' : me.balance > 0 ? 'text-emerald-600' : ''
              }`}
            >
              {me.balance > 0 ? `+${me.balance}` : me.balance}
            </span>
          </p>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <h2 className="font-medium mb-3">ตารางสอน</h2>
        <TimetableGrid cells={schedule} />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <h2 className="font-medium mb-3">ประวัติการลาในภาคเรียนนี้</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-left">
              <th className="px-3 py-2">วันที่</th>
              <th className="px-3 py-2">รูปแบบ</th>
              <th className="px-3 py-2">ช่วง</th>
              <th className="px-3 py-2">หมายเหตุ</th>
            </tr>
          </thead>
          <tbody>
            {leaves.map((l) => (
              <tr key={l.id} className="border-t border-slate-100">
                <td className="px-3 py-2 tabular-nums">{l.leave_date}</td>
                <td className="px-3 py-2">{MODE_TH[l.mode]}</td>
                <td className="px-3 py-2">{SPAN_TH[l.span]}</td>
                <td className="px-3 py-2 text-slate-500">{l.note}</td>
              </tr>
            ))}
            {leaves.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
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
