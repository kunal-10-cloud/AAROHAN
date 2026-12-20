import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight, Mail, ShieldCheck, UserPlus } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { s, cx, icon } from '@/theme/kit'
import { api } from './api'
import { AREA_OF, saveSession, type Role } from './auth'

type Demo = { key: string; role: Role; sub: string; scopeId?: string }
const DEMOS: Demo[] = [
  { key: 'sunita', role: 'citizen', sub: 'demo-sunita' },
  { key: 'arjun', role: 'citizen', sub: 'demo-arjun' },
  { key: 'staff', role: 'hospital_staff', sub: 'staff-UP-KNP-H01', scopeId: 'UP-KNP-H01' },
  { key: 'hadmin', role: 'hospital_admin', sub: 'admin-UP-KNP-H01', scopeId: 'UP-KNP-H01' },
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
  const [busy, setBusy] = useState('')
  const [error, setError] = useState(false)

  async function login(d: Omit<Demo, 'key'>, key: string) {
    setBusy(key)
    setError(false)
    try {
      const q = new URLSearchParams({ role: d.role, scopeId: d.scopeId ?? '', sub: d.sub })
      const ses = saveSession((await api<{ token: string }>(`/dev/login?${q}`)).token)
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
          <h1 id="login-h" className={s.h1}>{t('login.title')}</h1>
          <p className={s.small}>{t('login.sub')}</p>
        </div>
        <div className={s.stackSm}>
          <Button variant="secondary" disabled aria-describedby="aws-note"><span aria-hidden="true" style={{ fontWeight: 500 }}>G</span>{t('login.google')}</Button>
          <Button variant="secondary" disabled aria-describedby="aws-note"><Mail {...icon} />{t('login.email')}</Button>
          <p id="aws-note" className={s.small}>{t('login.awsNote')}</p>
        </div>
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
