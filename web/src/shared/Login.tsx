import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import { AREA_OF, saveSession, type Role } from './auth'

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
  const qc = useQueryClient()
  const [params] = useSearchParams()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState(false)
  const [mode, setMode] = useState<'signin' | 'create'>(params.has('staff') ? 'create' : 'signin')
  const [staff, setStaff] = useState(params.has('staff'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [formError, setFormError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy('form')
    setFormError('')
    try {
      const r = await api<{ token: string; signedUp?: boolean }>(mode === 'create' ? '/auth/register' : '/auth/login',
        { method: 'POST', body: JSON.stringify({ email, password }) })
      const s = saveSession(r.token)
      qc.clear()  // no cached data from whoever used this device before
      // New staff and staff still awaiting approval go to the access request / status page.
      navigate(mode === 'create' ? (staff ? '/signup' : '/citizen') : s.role === 'citizen' && r.signedUp ? '/signup' : `/${AREA_OF[s.role]}`, { replace: true })
    } catch (err) {
      const status = Number(String((err as Error).message).split(' ')[0])  // api() errors start with the HTTP status
      setFormError(t(status === 401 ? 'login.wrong' : status === 409 ? 'login.taken' : status === 400 ? 'login.invalid' : 'loginFailed'))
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
      qc.clear()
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
        <div role="group" aria-label={t('login.title')} className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
          {(['signin', 'create'] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setFormError('') }}
              className={`min-h-11 rounded-lg font-semibold ${mode === m ? 'bg-white shadow-card' : 'text-muted'} ${focus}`}>
              {t(m === 'signin' ? 'login.signIn' : 'login.create')}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block font-semibold">{t('login.emailLabel')}
            <input type="email" required autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)}
              className={`mt-1 block min-h-12 w-full rounded-xl border border-stone-300 px-3 font-normal ${focus}`} />
          </label>
          <label className="block font-semibold">{t('login.passwordLabel')}
            <input type="password" required minLength={8} maxLength={128} autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
              value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={mode === 'create' ? 'pw-help' : undefined}
              className={`mt-1 block min-h-12 w-full rounded-xl border border-stone-300 px-3 font-normal ${focus}`} />
            {mode === 'create' && <span id="pw-help" className="text-sm font-normal text-muted">{t('login.passwordHelp')}</span>}
          </label>
          {mode === 'create' && (
            <fieldset>
              <legend className="font-semibold">{t('login.iAm')}</legend>
              {[false, true].map((v) => (
                <label key={String(v)} className="mt-1 flex min-h-11 items-center gap-2">
                  <input type="radio" name="kind" checked={staff === v} onChange={() => setStaff(v)} className="size-5 accent-amber-700" />
                  {t(v ? 'login.kindStaff' : 'login.kindFamily')}
                </label>
              ))}
            </fieldset>
          )}
          {formError && <p role="alert" className="text-red-800">{formError}</p>}
          {mode === 'signin' && <Link to="/signup" className={`block text-center text-brand-dark underline ${focus}`}>{t('login.staffSignup')}</Link>}
          <button type="submit" disabled={!!busy} className={`${btn} bg-brand text-white hover:bg-brand-dark disabled:opacity-60`}>
            {busy === 'form' ? t('signingIn') : t(mode === 'create' ? 'login.createSubmit' : 'login.signIn')}
          </button>
        </form>
      </section>

      <section aria-labelledby="demo-h" className="rounded-card border-2 border-dashed border-brand bg-brand-soft p-6">
        <h2 id="demo-h" className="text-xl font-bold">{t('login.demoTitle')}</h2>
        <p className="mt-1 text-sm text-muted">{t('login.demoSub')}</p>
        <ul className="mt-4 space-y-2">
          <li>
            <button type="button" onClick={() => login({ role: 'citizen', sub: `demo-new-${crypto.randomUUID().slice(0, 8)}` }, 'new')} disabled={!!busy}
              className={`flex min-h-14 w-full flex-col items-start rounded-xl border border-line bg-white px-4 py-2 text-left hover:border-brand disabled:opacity-60 ${focus}`}>
              <span className="font-semibold">{busy === 'new' ? t('signingIn') : t('login.newFamily')}</span>
            </button>
          </li>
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
