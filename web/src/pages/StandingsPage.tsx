import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getActiveSemester, getBalances } from '../lib/api'
import type { Semester, TeacherBalance } from '../lib/types'
import { fullName } from '../lib/types'
import { PageTitle, NoSemester, Spinner, ErrorBox } from '../ui/common'

export function StandingsPage() {
  const [sem, setSem] = useState<Semester | null>(null)
  const [rows, setRows] = useState<TeacherBalance[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const s = await getActiveSemester()
        setSem(s)
        if (s) setRows(await getBalances(s.id))
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e))
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  if (loading) return <Spinner />
  if (err) return <ErrorBox>{err}</ErrorBox>
  if (!sem) return <NoSemester />

  return (
    <div>
      <PageTitle subtitle="เรียงจากคะแนนน้อยไปมาก — ครูคะแนนน้อยจะถูกจัดให้สอนแทนก่อน">
        คะแนนสะสม ภาคเรียน {sem.term}/{sem.be_year}
      </PageTitle>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-left">
              <th className="px-4 py-2 w-12">#</th>
              <th className="px-4 py-2">ครู</th>
              <th className="px-4 py-2 w-28 text-right">คะแนน</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.teacher_code} className="border-t border-slate-100">
                <td className="px-4 py-2 text-slate-400">{i + 1}</td>
                <td className="px-4 py-2">
                  <Link
                    to={`/teachers/${r.teacher_code}`}
                    className="hover:text-indigo-600"
                  >
                    <span className="text-slate-400 mr-2">{r.teacher_code}</span>
                    {fullName(r)}
                  </Link>
                </td>
                <td
                  className={`px-4 py-2 text-right font-medium tabular-nums ${
                    r.balance < 0
                      ? 'text-red-600'
                      : r.balance > 0
                        ? 'text-emerald-600'
                        : 'text-slate-500'
                  }`}
                >
                  {r.balance > 0 ? `+${r.balance}` : r.balance}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-slate-400">
                  ยังไม่มีครูในภาคเรียนนี้
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
