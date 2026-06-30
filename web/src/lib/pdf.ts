import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { CsvRow, DayOfWeek, PeriodKind } from './types'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

// Best-effort parse of this school's timetable PDF into draft CsvRows (ADR-0004):
// the review/edit step on the website is what guarantees accuracy, so this only
// has to get close. It reconstructs the day×period grid from text positions.

interface Item {
  str: string
  x: number
  y: number
}

const DAY_DEFS: { key: DayOfWeek; match: string }[] = [
  { key: 'MON', match: 'จันทร์' },
  { key: 'TUE', match: 'อังคาร' },
  { key: 'WED', match: 'พุธ' },
  { key: 'THU', match: 'พฤหัส' },
  { key: 'FRI', match: 'ศุกร์' },
]

const TIME_RE = /\d{1,2}\.\d{2}\s*[-–]\s*\d{1,2}\.\d{2}/
const STRUCT_RE = /(ตารางสอน|ภาคเรียน|โรงเรียน|ลงชื่อ|ผู้อำนวยการ|รองฯ|ชั่วโมงที่|เวลา)/

function classify(subject: string): PeriodKind {
  if (subject.startsWith('ส') || subject.startsWith('I')) return 'duty'
  if (
    subject.startsWith('ชุมนุม') ||
    subject.startsWith('ป.วิชาการ') ||
    subject.startsWith('ล.ส') ||
    subject.startsWith('ลูกเสือ')
  )
    return 'duty'
  return 'teaching'
}

function activityLabel(s: string): string | null {
  if (s.startsWith('ล.ส') || s.startsWith('ลูกเสือ')) return 'ล.ส.-น.น.'
  if (s.startsWith('ชุมนุม')) return 'ชุมนุม'
  if (s.startsWith('ป.วิชาการ')) return 'ป.วิชาการ'
  return null
}

function looksForeign(name: string): boolean {
  return /[A-Za-z]/.test(name) || /^(Mr|Ms|Mrs)\.?/.test(name)
}

export interface PdfParseResult {
  rows: CsvRow[]
  warnings: string[]
}

export async function parsePdf(file: File): Promise<PdfParseResult> {
  const buf = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise
  const rows: CsvRow[] = []
  const warnings: string[] = []

  for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
    const page = await pdf.getPage(pageNo)
    const content = await page.getTextContent()
    const items: Item[] = content.items
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((it: any) => ({ str: String(it.str ?? '').trim(), x: it.transform[4], y: it.transform[5] }))
      .filter((it) => it.str !== '')

    const headers = items
      .filter((it) => it.str.includes('ตารางสอน'))
      .sort((a, b) => b.y - a.y)

    for (let h = 0; h < headers.length; h++) {
      const topY = headers[h].y
      const botY = h + 1 < headers.length ? headers[h + 1].y : -Infinity
      const block = items.filter((it) => it.y <= topY && it.y > botY)

      const headerText = block
        .filter((it) => Math.abs(it.y - topY) < 3)
        .sort((a, b) => a.x - b.x)
        .map((it) => it.str)
        .join(' ')
      const m = headerText.match(
        /ตารางสอน\s*(\d{4})\s*(น\.ส\.|นางสาว|นาย|นาง)?\s*(.*?)\s*ภาคเรียน/,
      )
      if (!m) {
        warnings.push(`หน้า ${pageNo}: อ่านหัวตารางไม่สำเร็จ`)
        continue
      }
      const code = m[1]
      const title = (m[2] ?? '').trim() || null
      const name = (m[3] ?? '').trim()

      if (looksForeign(name)) continue // skip foreign teachers

      const timeItems = block.filter((it) => TIME_RE.test(it.str)).sort((a, b) => a.x - b.x)
      const dayAnchors = DAY_DEFS.map((d) => {
        const it = block.find((i) => i.str.includes(d.match))
        return it ? { key: d.key, y: it.y } : null
      }).filter((x): x is { key: DayOfWeek; y: number } => x !== null)

      if (timeItems.length < 9 || dayAnchors.length < 5) {
        warnings.push(
          `${code} ${name}: โครงตารางไม่ครบ (คอลัมน์ ${timeItems.length}/9, แถว ${dayAnchors.length}/5) — โปรดตรวจสอบ`,
        )
        continue
      }
      const colX = timeItems.slice(0, 9).map((it) => it.x)
      const timeRowY = timeItems[0].y

      const cells = new Map<string, Item[]>()
      for (const it of block) {
        if (it.y >= timeRowY - 1) continue
        if (STRUCT_RE.test(it.str)) continue
        if (TIME_RE.test(it.str)) continue
        if (DAY_DEFS.some((d) => it.str.includes(d.match))) continue
        if (/^\d$/.test(it.str)) continue
        if (/^ม\.\d/.test(it.str)) continue // level suffix on activities

        let ci = 0
        let bestC = Infinity
        for (let c = 0; c < 9; c++) {
          const d = Math.abs(it.x - colX[c])
          if (d < bestC) {
            bestC = d
            ci = c
          }
        }
        let dk: DayOfWeek = dayAnchors[0].key
        let bestD = Infinity
        for (const da of dayAnchors) {
          const d = Math.abs(it.y - da.y)
          if (d < bestD) {
            bestD = d
            dk = da.key
          }
        }
        const key = `${dk}|${ci + 1}`
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key)!.push(it)
      }

      for (const [key, its] of cells) {
        const [day, periodStr] = key.split('|')
        const period = Number(periodStr)
        its.sort((a, b) => b.y - a.y) // top → bottom
        const lines = its.map((i) => i.str)
        const act = activityLabel(lines[0])
        if (act) {
          rows.push({
            teacher_code: code,
            teacher_name: name,
            title,
            day: day as DayOfWeek,
            period,
            period_type: 'duty',
            subject_code: act,
            class_group: null,
            room: null,
          })
        } else {
          const subject = lines[0]
          rows.push({
            teacher_code: code,
            teacher_name: name,
            title,
            day: day as DayOfWeek,
            period,
            period_type: classify(subject),
            subject_code: subject,
            class_group: lines[1] ?? null,
            room: lines[2] ?? null,
          })
        }
      }
    }
  }

  // de-dupe (teacher, day, period); keep the first
  const seen = new Set<string>()
  const deduped = rows.filter((r) => {
    const k = `${r.teacher_code}|${r.day}|${r.period}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  deduped.sort(
    (a, b) =>
      a.teacher_code.localeCompare(b.teacher_code) ||
      a.day.localeCompare(b.day) ||
      a.period - b.period,
  )
  return { rows: deduped, warnings }
}
