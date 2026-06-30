import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth'

const DOMAIN = '@sbp.ac.th'

export function Login() {
  const { session, signIn, signUp } = useAuth()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to="/" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setInfo(null)
    if (!email.toLowerCase().trim().endsWith(DOMAIN)) {
      setError(`ใช้อีเมล ${DOMAIN} เท่านั้น`)
      return
    }
    setBusy(true)
    if (mode === 'signin') {
      const { error } = await signIn(email.trim(), password)
      setBusy(false)
      if (error) setError(error)
    } else {
      const { error, needsConfirmation } = await signUp(email.trim(), password)
      setBusy(false)
      if (error) setError(error)
      else if (needsConfirmation)
        setInfo('สมัครสำเร็จ โปรดตรวจสอบอีเมลเพื่อยืนยันบัญชีก่อนเข้าสู่ระบบ')
      // if confirmation isn't required, the session is set and we redirect
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4"
      >
        <div className="text-center">
          <h1 className="text-lg font-semibold">ระบบจัดครูสอนแทน</h1>
          <p className="text-sm text-slate-500 mt-1">
            {mode === 'signin' ? 'เข้าสู่ระบบ' : 'สมัครใช้งาน'}ด้วยอีเมล {DOMAIN}
          </p>
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">อีเมล</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder={`name${DOMAIN}`}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">รหัสผ่าน</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500"
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {info && <p className="text-sm text-emerald-600">{info}</p>}
        <button
          disabled={busy}
          className="w-full rounded-lg bg-indigo-600 text-white py-2 font-medium disabled:opacity-50"
        >
          {busy ? 'กำลังดำเนินการ…' : mode === 'signin' ? 'เข้าสู่ระบบ' : 'สมัครใช้งาน'}
        </button>
        <p className="text-sm text-center text-slate-500">
          {mode === 'signin' ? 'ยังไม่มีบัญชี?' : 'มีบัญชีแล้ว?'}{' '}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin')
              setError(null)
              setInfo(null)
            }}
            className="text-indigo-600 font-medium"
          >
            {mode === 'signin' ? 'สมัครใช้งาน' : 'เข้าสู่ระบบ'}
          </button>
        </p>
      </form>
    </div>
  )
}
