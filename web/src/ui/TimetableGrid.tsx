import type { DayOfWeek, PeriodKind } from '../lib/types'
import { DAYS, PERIODS, DAY_TH, PERIOD_TIME } from '../lib/types'

export interface GridCell {
  day: DayOfWeek
  period: number
  period_type: PeriodKind
  subject_code: string
  class_group?: string | null
  room?: string | null
}

export function TimetableGrid({ cells }: { cells: GridCell[] }) {
  const byKey = new Map<string, GridCell>()
  for (const c of cells) byKey.set(`${c.day}-${c.period}`, c)
  return (
    <div className="overflow-x-auto">
      <table className="border-collapse text-xs min-w-[760px]">
        <thead>
          <tr>
            <th className="border border-slate-300 bg-slate-100 px-2 py-1 sticky left-0"></th>
            {PERIODS.map((p) => (
              <th
                key={p}
                className="border border-slate-300 bg-slate-100 px-2 py-1 font-medium"
              >
                <div>คาบ {p}</div>
                <div className="text-[10px] text-slate-400 font-normal">{PERIOD_TIME[p]}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {DAYS.map((d) => (
            <tr key={d}>
              <th className="border border-slate-300 bg-slate-100 px-2 py-1 font-medium whitespace-nowrap sticky left-0">
                {DAY_TH[d]}
              </th>
              {PERIODS.map((p) => {
                const c = byKey.get(`${d}-${p}`)
                if (!c) return <td key={p} className="border border-slate-200" />
                const duty = c.period_type === 'duty'
                return (
                  <td
                    key={p}
                    className={`border border-slate-200 px-1 py-0.5 text-center align-top leading-tight ${
                      duty ? 'bg-amber-50 text-amber-700' : 'bg-indigo-50/50'
                    }`}
                  >
                    <div className="font-medium">{c.subject_code}</div>
                    {c.class_group && <div>{c.class_group}</div>}
                    {c.room && <div className="text-slate-400">{c.room}</div>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
