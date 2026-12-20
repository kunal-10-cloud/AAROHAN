import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import { AREA_OF, clearSession, saveSession, type Role } from './auth'

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand'
const btn = `flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 font-semibold ${focus}`

type Demo = { key: string; role: Role; sub: string; scopeId?: string }
const DEMOS: Demo[] = [
  { key: 'sunita', role: 'citizen', sub: 'demo-sunita' },
  { key: 'arjun', role: 'citizen', sub: 'demo-arjun' },
  { key: 'staff', role: 'hospital_staff', sub: 'staff-UP-KNP-H01', scopeId: 'UP-KNP-H01' },
  { key: 'hadmin', role: 'hospital_admin', sub: 'admin-UP-KNP-H01', scopeId: 'UP-KNP-H01' },
  { key: 'crew', role: 'ambulance_crew', sub: 'crew-UP-KNP-H01', scopeId: 'UP-KNP-H01' },
  { key: 'district', role: 'district_officer', sub: 'officer-UP-KNP', scopeId: 'UP-KNP' },
  { key: 'super', role: 'super_admin', sub: 'demo-super-admin' },
]

export default function Login() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState(false)
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState('')

  /** Signed up earlier (maybe on another device): the sign-in code is the account id shown after sign-up. */
  async function signInWithCode(e: FormEvent) {
    e.preventDefault()
    const sub = code.trim().toLowerCase()
    if (!/^dev-[0-9a-f]{8}$/.test(sub)) return setCodeError(t('login.codeFormat'))
    setBusy('code')
    setCodeError('')
    try {
      // shortcut: demo sign-in (D-49) trusts the code; with Cognito this becomes a real sign-in.
      saveSession((await api<{ token: string }>(`/dev/login?${new URLSearchParams({ role: 'citizen', sub, status: 'new' })}`)).token)
      await api('/me') // 404 when nobody signed up with this code
      navigate('/signup', { replace: true }) // shows pending / approved (Continue) / rejected
    } catch {
      clearSession()
      setCodeError(t('login.codeUnknown'))
    } finally {
      setBusy('')
    }
  }

  async function login(d: Omit<Demo, 'key'>, key: string) {
    setBusy(key)
    setError(false)
    try {
      const q = new URLSearchParams({ role: d.role, scopeId: d.scopeId ?? '', sub: d.sub })
      const s = saveSession((await api<{ token: string }>(`/dev/login?${q}`)).token)
      navigate(`/${AREA_OF[s.role]}`, { replace: true })
    } catch {
      setError(true)
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
      <section className="rounded-card border border-line bg-white p-6 shadow-card">
        <h1 className="text-2xl font-bold">{t('login.title')}</h1>
        <p className="mt-1 text-muted">{t('login.sub')}</p>
        <div className="mt-5 space-y-3">
          <button type="button" disabled aria-describedby="aws-note" className={`${btn} border border-stone-300 bg-white text-ink disabled:opacity-60`}>
            <span aria-hidden="true" className="font-extrabold text-blue-600">G</span>{t('login.google')}
          </button>
          <button type="button" disabled aria-describedby="aws-note" className={`${btn} border border-stone-300 bg-white text-ink disabled:opacity-60`}>
            <span aria-hidden="true">✉</span>{t('login.email')}
          </button>
          <p id="aws-note" className="text-sm text-muted">{t('login.awsNote')}</p>
        </div>
        <hr className="my-5 border-line" />
        <button type="button" onClick={() => login({ role: 'citizen', sub: `demo-new-${crypto.randomUUID().slice(0, 8)}` }, 'new')}
          disabled={!!busy} className={`${btn} bg-brand text-white hover:bg-brand-dark disabled:opacity-60`}>
          {busy === 'new' ? t('signingIn') : t('login.newFamily')}
        </button>
        <Link to="/signup" className={`mt-3 block text-center text-brand-dark underline ${focus}`}>{t('login.staffSignup')}</Link>
        <form onSubmit={signInWithCode} className="mt-5 space-y-2 border-t border-line pt-4">
          <label htmlFor="signin-code" className="block font-semibold">{t('login.codeLabel')}</label>
          <p id="signin-code-help" className="text-sm text-muted">{t('login.codeHelp')}</p>
          <input id="signin-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="dev-1a2b3c4d" autoComplete="off"
            aria-describedby="signin-code-help" aria-invalid={!!codeError}
            className={`block min-h-12 w-full rounded-xl border border-stone-300 px-3 ${focus}`} />
          {codeError && <p role="alert" className="text-red-800">{codeError}</p>}
          <button type="submit" disabled={!!busy || !code.trim()} className={`${btn} bg-brand text-white disabled:opacity-60`}>
            {busy === 'code' ? t('signingIn') : t('login.codeSubmit')}
          </button>
        </form>
      </section>

      <section aria-labelledby="demo-h" className="rounded-card border-2 border-dashed border-brand bg-brand-soft p-6">
        <h2 id="demo-h" className="text-xl font-bold">{t('login.demoTitle')}</h2>
        <p className="mt-1 text-sm text-muted">{t('login.demoSub')}</p>
        <ul className="mt-4 space-y-2">
          {DEMOS.map((d) => (
            <li key={d.key}>
              <button type="button" onClick={() => login(d, d.key)} disabled={!!busy}
                className={`flex min-h-14 w-full flex-col items-start rounded-xl border border-line bg-white px-4 py-2 text-left hover:border-brand disabled:opacity-60 ${focus}`}>
                <span className="font-semibold">{busy === d.key ? t('signingIn') : t(`login.demo.${d.key}`)}</span>
                <span className="text-sm text-muted">{t(`roles.${d.role}`)}{d.scopeId ? ` · ${d.scopeId}` : ''}</span>
              </button>
            </li>
          ))}
        </ul>
        {error && <p role="alert" className="mt-3 text-red-800">{t('loginFailed')}</p>}
      </section>
    </div>
  )
}
