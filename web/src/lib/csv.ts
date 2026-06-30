import Papa from 'papaparse'
import type { CsvRow, DayOfWeek, PeriodKind } from './types'
import { DAYS } from './types'

export interface ParseResult {
  rows: CsvRow[]
  errors: string[]
}

const DAY_SET = new Set<string>(DAYS)

// Parse the canonical import CSV (ADR-0004). Validates each row; collects
// human-readable Thai errors rather than throwing.
export function parseCsv(file: File): Promise<ParseResult> {
  return new Promise((resolve) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
      complete: (res) => {
        const errors: string[] = []
        const rows: CsvRow[] = []
        res.data.forEach((r, i) => {
          const line = i + 2 // +1 for header, +1 for 1-based
          const teacher_code = (r.teacher_code ?? '').trim()
          const teacher_name = (r.teacher_name ?? '').trim()
          const day = (r.day ?? '').trim().toUpperCase()
          const periodNum = Number((r.period ?? '').trim())
          const period_type = (r.period_type ?? '').trim().toLowerCase()
          const subject_code = (r.subject_code ?? '').trim()

          if (!teacher_code) return void errors.push(`บรรทัด ${line}: ไม่มี teacher_code`)
          if (!teacher_name) return void errors.push(`บรรทัด ${line}: ไม่มี teacher_name`)
          if (!DAY_SET.has(day))
            return void errors.push(`บรรทัด ${line}: day ไม่ถูกต้อง "${r.day}" (ต้องเป็น MON–FRI)`)
          if (!Number.isInteger(periodNum) || periodNum < 1 || periodNum > 9)
            return void errors.push(`บรรทัด ${line}: period ต้องเป็นเลข 1–9`)
          if (period_type !== 'teaching' && period_type !== 'duty')
            return void errors.push(`บรรทัด ${line}: period_type ต้องเป็น teaching หรือ duty`)
          if (!subject_code) return void errors.push(`บรรทัด ${line}: ไม่มี subject_code`)

          rows.push({
            teacher_code,
            teacher_name,
            title: (r.title ?? '').trim() || null,
            day: day as DayOfWeek,
            period: periodNum,
            period_type: period_type as PeriodKind,
            subject_code,
            class_group: (r.class_group ?? '').trim() || null,
            room: (r.room ?? '').trim() || null,
          })
        })
        for (const e of res.errors ?? []) errors.push(`CSV: ${e.message}`)
        resolve({ rows, errors })
      },
    })
  })
}
