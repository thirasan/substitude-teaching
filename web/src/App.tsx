import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { AuthProvider, useAuth } from './auth'
import { Layout } from './ui/Layout'
import { Login } from './pages/Login'
import { Dashboard } from './pages/Dashboard'
import { ImportPage } from './pages/ImportPage'
import { LeavesPage } from './pages/LeavesPage'
import { DailySheetPage } from './pages/DailySheetPage'
import { StandingsPage } from './pages/StandingsPage'
import { TeacherPage } from './pages/TeacherPage'
import { AuditPage } from './pages/AuditPage'

function Protected({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  if (loading)
    return <div className="p-8 text-center text-slate-500">กำลังโหลด…</div>
  if (!session) return <Navigate to="/login" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            element={
              <Protected>
                <Layout />
              </Protected>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="import" element={<ImportPage />} />
            <Route path="leaves" element={<LeavesPage />} />
            <Route path="daily" element={<DailySheetPage />} />
            <Route path="standings" element={<StandingsPage />} />
            <Route path="teachers" element={<TeacherPage />} />
            <Route path="teachers/:code" element={<TeacherPage />} />
            <Route path="audit" element={<AuditPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
