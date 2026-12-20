import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { LANGS } from './i18n'
import { AREA_OF, clearSession, getSession } from './auth'
import { Bell } from './Notifications'

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand'
const navCls = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center rounded-lg px-3 font-medium hover:bg-brand-soft ${isActive ? 'bg-brand-soft text-brand-dark' : 'text-ink'} ${focus}`

export default function Layout() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const session = getSession()
  const area = session ? AREA_OF[session.role] : null

  const qc = useQueryClient()
  const signOut = () => {
    clearSession()
    qc.clear()  // the next person on this device must not see the last one's family or account
    navigate('/', { replace: true })
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-10 border-b border-line bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-2">
          <Link to="/" className={`mr-auto flex items-center gap-2 rounded-lg ${focus}`}>
            <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-xl bg-brand text-lg font-extrabold text-white">आ</span>
            <span>
              <span className="block text-lg font-extrabold leading-none text-brand-dark">{t('appName')}</span>
              <span className="hidden text-xs text-muted sm:block">{t('tagline')}</span>
            </span>
          </Link>
          {area && (
            <nav aria-label={t('mainNav')} className="hidden gap-1 md:flex">
              <NavLink to={`/${area}`} className={navCls}>{t(`areas.${area}`)}</NavLink>
              <NavLink to="/timemachine" className={navCls}>{t('timeMachine')}</NavLink>
              {session?.role === 'hospital_admin' && <NavLink to="/approvals" className={navCls}>{t('approvals')}</NavLink>}
            </nav>
          )}
          <div role="group" aria-label={t('language')} className="flex rounded-lg border border-stone-300 bg-white p-0.5">
            {LANGS.map((l) => (
              <button key={l.code} type="button" lang={l.html} aria-pressed={i18n.language === l.code} onClick={() => i18n.changeLanguage(l.code)}
                className={`min-h-10 rounded-md px-2 text-sm ${i18n.language === l.code ? 'bg-brand font-semibold text-white' : 'text-ink'} ${focus}`}>
                {l.label}
              </button>
            ))}
          </div>
          {session && <Bell />}
          {session ? (
            <details className="relative">
              <summary aria-label={t('account')} className={`flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center rounded-full bg-stone-200 font-bold ${focus}`}>
                {t(`roles.${session.role}`).slice(0, 1)}
              </summary>
              <div className="absolute right-0 mt-2 w-60 rounded-card border border-line bg-white p-3 shadow-card">
                <p className="font-semibold">{t(`roles.${session.role}`)}</p>
                <p className="truncate text-sm text-muted">{session.sub}{session.scopeId ? ` · ${session.scopeId}` : ''}</p>
                <button type="button" onClick={signOut} className={`mt-3 min-h-11 w-full rounded-lg border border-stone-300 font-medium hover:bg-stone-100 ${focus}`}>{t('signOut')}</button>
              </div>
            </details>
          ) : (
            <Link to="/login" className={`inline-flex min-h-11 items-center rounded-lg bg-brand px-4 font-semibold text-white hover:bg-brand-dark ${focus}`}>{t('signIn')}</Link>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <Outlet />
      </main>

      <footer className="border-t border-line bg-white pb-20 md:pb-0">
        <div className="mx-auto max-w-5xl space-y-1 px-4 py-5 text-sm text-muted">
          <p>{t('footer.sources')}</p>
          <p><Link to="/about#privacy" className={`underline ${focus}`}>{t('footer.privacy')}</Link> · <Link to="/about#data" className={`underline ${focus}`}>{t('footer.data')}</Link></p>
        </div>
      </footer>

      {area && (
        <nav aria-label={t('mainNav')} className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-white md:hidden">
          {[[`/${area}`, t(`areas.${area}`)], ['/timemachine', t('timeMachine')]].map(([to, label]) => (
            <NavLink key={to} to={to}
              className={({ isActive }) => `flex min-h-14 flex-1 items-center justify-center font-medium ${isActive ? 'text-brand-dark' : 'text-muted'} ${focus}`}>
              {label}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  )
}
