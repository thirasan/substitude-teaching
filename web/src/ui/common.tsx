import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function PageTitle({
  children,
  subtitle,
}: {
  children: ReactNode
  subtitle?: ReactNode
}) {
  return (
    <div className="mb-4">
      <h1 className="text-xl font-semibold">{children}</h1>
      {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
    </div>
  )
}

export function NoSemester() {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
      <p className="text-slate-600 mb-3">ยังไม่มีภาคเรียนที่ใช้งานอยู่</p>
      <Link to="/import" className="text-indigo-600 font-medium">
        นำเข้าตารางสอนเพื่อเริ่มต้น →
      </Link>
    </div>
  )
}

export function Spinner() {
  return <p className="text-slate-500">กำลังโหลด…</p>
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2">
      {children}
    </div>
  )
}
