import { useEffect, useState } from 'react'
import { getAuditLog, type AuditEntry } from '../lib/api'
import { PageTitle, Spinner, ErrorBox } from '../ui/common'

const ACTION_TH: Record<string, string> = {
  edit: 'แก้ไข',
  cancel: 'ยกเลิก',
}

export function AuditPage() {
  const [rows, setRows] = useState<AuditEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        setRows(await getAuditLog())
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e))
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  if (loading) return <Spinner />
  if (err) return <ErrorBox>{err}</ErrorBox>

  return (
    <div>
      <PageTitle subtitle="บันทึกการแก้ไข/ยกเลิกการลาที่ถูกล็อกแล้วโดยผู้ดูแล">
        ประวัติการแก้ไข
      </PageTitle>
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-left">
              <th className="px-4 py-2">เวลา</th>
              <th className="px-4 py-2">การกระทำ</th>
              <th className="px-4 py-2">เหตุผล</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="px-4 py-2 text-slate-500 whitespace-nowrap">
                  {new Date(r.created_at).toLocaleString('th-TH')}
                </td>
                <td className="px-4 py-2">{ACTION_TH[r.action] ?? r.action}</td>
                <td className="px-4 py-2">{r.reason}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-slate-400">
                  ยังไม่มีประวัติการแก้ไข
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
