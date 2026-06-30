import { useMemo, useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { parseCsv } from '../lib/csv'
import { lockInSemester } from '../lib/api'
import type { CsvRow } from '../lib/types'
import { fullName } from '../lib/types'
import { TimetableGrid } from '../ui/TimetableGrid'
import { PageTitle, ErrorBox } from '../ui/common'

interface DraftTeacher {
  code: string
  name: string
  title: string | null
  cells: CsvRow[]
}

export function ImportPage() {
  const nav = useNavigate()
  const [rows, setRows] = useState<CsvRow[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [warnings, setWarnings] = useState<string[]>([])
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [term, setTerm] = useState(1)
  const [year, setYear] = useState(2569)
  const [mode, setMode] = useState<'new' | 'correction'>('new')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)

  const teachers = useMemo<DraftTeacher[]>(() => {
    const m = new Map<string, DraftTeacher>()
    for (const r of rows) {
      let t = m.get(r.teacher_code)
      if (!t) {
        t = { code: r.teacher_code, name: r.teacher_name, title: r.title ?? null, cells: [] }
        m.set(r.teacher_code, t)
      }
      t.cells.push(r)
    }
    return [...m.values()].sort((a, b) => a.code.localeCompare(b.code))
  }, [rows])

  const includedRows = rows.filter((r) => !excluded.has(r.teacher_code))
  const includedTeachers = teachers.length - excluded.size

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    setFileName(f.name)
    setMsg(null)
    const result = await parseCsv(f)
    setRows(result.rows)
    setErrors(result.errors)
    setWarnings([])
    setExcluded(new Set())
  }

  async function onPdf(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    setFileName(f.name)
    setMsg(null)
    setErrors([])
    try {
      const { parsePdf } = await import('../lib/pdf') // lazy: pdfjs is ~1 MB
      const result = await parsePdf(f)
      setRows(result.rows)
      setWarnings(result.warnings)
      setExcluded(new Set())
    } catch (err) {
      setRows([])
      setWarnings([])
      setErrors([err instanceof Error ? err.message : String(err)])
    }
  }

  function toggle(code: string) {
    setExcluded((prev) => {
      const n = new Set(prev)
      if (n.has(code)) n.delete(code)
      else n.add(code)
      return n
    })
  }

  async function lockIn() {
    setBusy(true)
    setMsg(null)
    try {
      const res = await lockInSemester(term, year, mode, includedRows)
      setMsg({ ok: true, text: `ยืนยันสำเร็จ — บันทึก ${res.periods} คาบ` })
      setTimeout(() => nav('/standings'), 900)
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageTitle subtitle="อัปโหลด CSV ตามรูปแบบมาตรฐาน ตรวจสอบ/ปรับแก้ แล้วยืนยัน (ล็อกอิน)">
        นำเข้าตารางสอน
      </PageTitle>

      {/* upload */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 cursor-pointer rounded-lg bg-indigo-600 text-white px-4 py-2 text-sm font-medium">
            เลือกไฟล์ CSV
            <input type="file" accept=".csv,text/csv" onChange={onFile} className="hidden" />
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer rounded-lg border border-indigo-600 text-indigo-700 px-4 py-2 text-sm font-medium">
            เลือกไฟล์ PDF
            <input type="file" accept="application/pdf,.pdf" onChange={onPdf} className="hidden" />
          </label>
          {fileName && <span className="text-sm text-slate-500">{fileName}</span>}
        </div>
        <p className="text-xs text-slate-400">
          คอลัมน์ CSV: teacher_code, teacher_name, title, day, period, period_type, subject_code,
          class_group, room — การอ่าน PDF เป็นแบบอ่านคร่าว ๆ โปรดตรวจสอบและแก้ไขตารางก่อนยืนยัน
        </p>
      </div>

      {errors.length > 0 && (
        <div className="mb-4">
          <ErrorBox>
            <div className="font-medium mb-1">พบข้อผิดพลาด {errors.length} รายการ</div>
            <ul className="list-disc ml-5 space-y-0.5 max-h-40 overflow-y-auto">
              {errors.slice(0, 50).map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </ErrorBox>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="mb-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm px-3 py-2">
          <div className="font-medium mb-1">คำเตือนจากการอ่าน PDF {warnings.length} รายการ (โปรดตรวจสอบ)</div>
          <ul className="list-disc ml-5 space-y-0.5 max-h-40 overflow-y-auto">
            {warnings.slice(0, 40).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {rows.length > 0 && (
        <>
          {/* settings */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4 flex flex-wrap items-end gap-4">
            <label className="text-sm">
              <div className="text-slate-500 mb-1">ภาคเรียน</div>
              <select
                value={term}
                onChange={(e) => setTerm(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              >
                <option value={1}>1</option>
                <option value={2}>2</option>
              </select>
            </label>
            <label className="text-sm">
              <div className="text-slate-500 mb-1">ปีการศึกษา (พ.ศ.)</div>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-3 py-1.5 w-28"
              />
            </label>
            <label className="text-sm">
              <div className="text-slate-500 mb-1">โหมด</div>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'new' | 'correction')}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              >
                <option value="new">ภาคเรียนใหม่ (รีเซ็ตคะแนนเป็น 0)</option>
                <option value="correction">แก้ไขภาคเรียนปัจจุบัน (คงคะแนน)</option>
              </select>
            </label>
            <div className="text-sm text-slate-500 ml-auto">
              ครู {includedTeachers} คน · {includedRows.length} คาบ
            </div>
            <button
              onClick={lockIn}
              disabled={busy || includedRows.length === 0}
              className="rounded-lg bg-emerald-600 text-white px-5 py-2 text-sm font-medium disabled:opacity-50"
            >
              {busy ? 'กำลังยืนยัน…' : 'ยืนยัน (ล็อกอิน)'}
            </button>
          </div>

          {msg && (
            <div
              className={`mb-4 rounded-lg px-3 py-2 text-sm ${
                msg.ok
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                  : 'bg-red-50 border border-red-200 text-red-700'
              }`}
            >
              {msg.text}
            </div>
          )}

          {/* per-teacher preview */}
          <div className="space-y-4">
            {teachers.map((t) => {
              const off = excluded.has(t.code)
              return (
                <div
                  key={t.code}
                  className={`bg-white rounded-xl border p-4 ${off ? 'border-slate-200 opacity-50' : 'border-slate-200'}`}
                >
                  <div className="flex items-center gap-3 mb-3">
                    <label className="inline-flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={!off}
                        onChange={() => toggle(t.code)}
                        className="size-4"
                      />
                      <span className="font-medium">
                        {t.code} {fullName(t)}
                      </span>
                    </label>
                    <span className="text-xs text-slate-400">{t.cells.length} คาบ</span>
                  </div>
                  {!off && <TimetableGrid cells={t.cells} />}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
