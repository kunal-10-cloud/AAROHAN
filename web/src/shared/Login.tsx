import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ChevronRight, Mail, ShieldCheck, UserPlus } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { s, cx, icon } from '@/theme/kit'
import { api } from './api'
import { AREA_OF, saveSession, type Role } from './auth'
import PageAbout from './PageAbout'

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

const demoBtn: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 'var(--gap-3)', inlineSize: '100%', minBlockSize: 56, padding: 'var(--gap-2) var(--gap-4)',
  border: '1px solid var(--border)', borderRadius: 'var(--radius-control)', background: 'var(--surface)', color: 'var(--foreground)',
  font: 'inherit', textAlign: 'start', cursor: 'pointer',
}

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
      const ses = saveSession((await api<{ token: string }>(`/dev/login?${q}`)).token)
      qc.clear()
      navigate(`/${AREA_OF[ses.role]}`, { replace: true })
    } catch {
      setError(true)
    } finally {
      setBusy('')
    }
  }

  return (
    <div className={s.grid2} style={{ maxInlineSize: '60rem', marginInline: 'auto' }}>
      <section className={s.card} aria-labelledby="login-h">
        <div className={s.stackSm}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 id="login-h" className={s.h1}>{t('login.title')}</h1><PageAbout page="login" /></div>
          <p className={s.small}>{t('login.sub')}</p>
        </div>
        <div role="group" aria-label={t('login.title')} className={s.row}>
          {(['signin', 'create'] as const).map((m) => (
            <Button key={m} type="button" size="sm" variant={mode === m ? 'primary' : 'secondary'} aria-pressed={mode === m}
              onClick={() => { setMode(m); setFormError('') }}>{t(m === 'signin' ? 'login.signIn' : 'login.create')}</Button>
          ))}
        </div>
        <form onSubmit={submit} className={s.stack}>
          <Input label={t('login.emailLabel')} type="email" required autoComplete="email" maxLength={254} value={email}
            onChange={(e) => setEmail(e.target.value)} />
          <Input label={t('login.passwordLabel')} type="password" required minLength={8} maxLength={128}
            autoComplete={mode === 'create' ? 'new-password' : 'current-password'} value={password}
            description={mode === 'create' ? t('login.passwordHelp') : undefined} onChange={(e) => setPassword(e.target.value)} />
          {mode === 'create' && (
            <fieldset className={s.stackSm} style={{ border: 0, margin: 0, padding: 0 }}>
              <legend className={s.h3}>{t('login.iAm')}</legend>
              <div className={s.options}>
                {[false, true].map((v) => (
                  <label key={String(v)} className={s.option}>
                    <input type="radio" name="kind" checked={staff === v} onChange={() => setStaff(v)} />
                    {t(v ? 'login.kindStaff' : 'login.kindFamily')}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {formError && <p role="alert" className={s.small} style={{ color: 'var(--status-danger)' }}>{formError}</p>}
          <Button type="submit" size="lg" loading={busy === 'form'} disabled={!!busy && busy !== 'form'}>
            <Mail {...icon} />{busy === 'form' ? t('signingIn') : t(mode === 'create' ? 'login.createSubmit' : 'login.signIn')}
          </Button>
        </form>
        <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: 0, inlineSize: '100%' }} />
        <Button size="lg" loading={busy === 'new'} disabled={!!busy && busy !== 'new'}
          onClick={() => login({ role: 'citizen', sub: `demo-new-${crypto.randomUUID().slice(0, 8)}` }, 'new')}>
          <UserPlus {...icon} />{busy === 'new' ? t('signingIn') : t('login.newFamily')}
        </Button>
        <Link to="/signup" className={s.link} style={{ justifyContent: 'center' }}>{t('login.staffSignup')}</Link>
      </section>

      <section aria-labelledby="demo-h" className={cx(s.card, s.muted)}>
        <div className={s.stackSm}>
          <h2 id="demo-h" className={s.h2}>{t('login.demoTitle')}</h2>
          <p className={s.small}>{t('login.demoSub')}</p>
        </div>
        <ul className={s.stackSm} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {DEMOS.map((d) => (
            <li key={d.key}>
              <button type="button" onClick={() => login(d, d.key)} disabled={!!busy} style={demoBtn}>
                <ShieldCheck {...icon} color="var(--text-secondary)" />
                <span style={{ flex: 1, display: 'grid', gap: 2 }}>
                  <span style={{ fontWeight: 500 }}>{busy === d.key ? t('signingIn') : t(`login.demo.${d.key}`)}</span>
                  <span className={s.small}>{t(`roles.${d.role}`)}{d.scopeId ? ` · ${d.scopeId}` : ''}</span>
                </span>
                <ChevronRight {...icon} color="var(--text-secondary)" />
              </button>
            </li>
          ))}
        </ul>
        {error && <p role="alert" className={s.body} style={{ color: 'var(--danger)' }}>{t('loginFailed')}</p>}
      </section>
    </div>
  )
}
