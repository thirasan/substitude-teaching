import { useEffect, useState } from 'react'
import { getActiveSemester, getDaily, type DailyLeave } from '../lib/api'
import type { Semester } from '../lib/types'
import { DAY_TH, PERIOD_TIME, SPAN_TH, STATUS_TH, weekdayOf } from '../lib/types'
import { NoSemester, Spinner, ErrorBox } from '../ui/common'

function todayISO() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function DailySheetPage() {
  const [sem, setSem] = useState<Semester | null>(null)
  const [date, setDate] = useState(todayISO())
  const [data, setData] = useState<DailyLeave[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const s = sem ?? (await getActiveSemester())
        if (!sem) setSem(s)
        if (s) setData(await getDaily(s.id, date))
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e))
      } finally {
        setLoading(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date])

  if (loading) return <Spinner />
  if (err) return <ErrorBox>{err}</ErrorBox>
  if (!sem) return <NoSemester />

  const weekday = weekdayOf(date)

  return (
    <div>
      <div className="no-print flex flex-wrap items-center gap-3 mb-4">
        <h1 className="text-xl font-semibold">ตารางสอนแทนรายวัน</h1>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        />
        <button
          onClick={() => window.print()}
          className="rounded-lg bg-indigo-600 text-white px-4 py-1.5 text-sm font-medium ml-auto"
        >
          พิมพ์ / บันทึกเป็น PDF
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="text-center mb-4">
          <div className="font-semibold text-lg">ใบจัดครูสอนแทน</div>
          <div className="text-sm text-slate-500">
            {weekday ? `วัน${DAY_TH[weekday]}ที่ ` : ''}
            {date} · ภาคเรียน {sem.term}/{sem.be_year}
          </div>
        </div>

        {data.length === 0 ? (
          <p className="text-center text-slate-400 py-6">ไม่มีการลาในวันนี้</p>
        ) : (
          <div className="space-y-5">
            {data.map((d) => (
              <div key={d.leave.id} className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="bg-slate-50 px-4 py-2 text-sm flex flex-wrap gap-x-4">
                  <span className="font-medium">ครูที่ลา: {d.teacherName}</span>
                  <span className="text-slate-500">
                    {d.leave.mode === 'planned' ? 'ลาแบบมีแผน' : 'ลาแบบไม่มีแผน'} · {SPAN_TH[d.leave.span]}
                  </span>
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-slate-500 text-left border-b border-slate-200">
                      <th className="px-4 py-1.5 w-32">คาบ</th>
                      <th className="px-4 py-1.5">วิชา / ห้อง</th>
                      <th className="px-4 py-1.5">ครูสอนแทน</th>
                      <th className="px-4 py-1.5 w-32">สถานะ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.subs.map((s) => (
                      <tr
                        key={s.id}
                        className={`border-b border-slate-100 ${
                          s.status === 'uncovered' ? 'bg-red-50' : s.status === 'forced' ? 'bg-amber-50' : ''
                        }`}
                      >
                        <td className="px-4 py-1.5 tabular-nums">
                          คาบ {s.period}
                          <span className="text-slate-400 text-xs block">{PERIOD_TIME[s.period]}</span>
                        </td>
                        <td className="px-4 py-1.5">
                          {s.subject_code} {s.class_group}
                          {s.room && <span className="text-slate-400"> · ห้อง {s.room}</span>}
                        </td>
                        <td className="px-4 py-1.5 font-medium">{s.substituteName ?? '—'}</td>
                        <td
                          className={`px-4 py-1.5 ${
                            s.status === 'uncovered'
                              ? 'text-red-600'
                              : s.status === 'forced'
                                ? 'text-amber-600'
                                : 'text-emerald-600'
                          }`}
                        >
                          {STATUS_TH[s.status]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
