import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth'

const NAV = [
  { to: '/', label: 'แดชบอร์ด', end: true },
  { to: '/import', label: 'นำเข้าตารางสอน' },
  { to: '/leaves', label: 'บันทึกการลา' },
  { to: '/daily', label: 'ตารางสอนแทนรายวัน' },
  { to: '/standings', label: 'คะแนนสะสม' },
  { to: '/teachers', label: 'ครู' },
  { to: '/audit', label: 'ประวัติการแก้ไข' },
]

export function Layout() {
  const { signOut } = useAuth()
  return (
    <div className="min-h-screen flex flex-col">
      <header className="no-print bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 flex items-center gap-1 h-14">
          <span className="font-semibold mr-3 text-indigo-700">ครูสอนแทน</span>
          <nav className="flex gap-1 flex-1 overflow-x-auto">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 font-medium'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <button
            onClick={() => void signOut()}
            className="text-sm text-slate-500 hover:text-slate-800 ml-2 whitespace-nowrap"
          >
            ออกจากระบบ
          </button>
        </div>
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
