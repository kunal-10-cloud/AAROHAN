import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LANGS } from './i18n'
import { AREA_OF, clearSession, getSession } from './auth'
import { Bell } from './Notifications'

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber-600'

export default function Layout() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const session = getSession()
  const area = session ? AREA_OF[session.role] : null

  const signOut = () => {
    clearSession()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-dvh bg-amber-50 text-stone-900 pb-20 md:pb-0">
      <header className="sticky top-0 z-10 border-b border-amber-200 bg-amber-50/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2">
          <div className="mr-auto">
            <p className="text-lg font-bold text-amber-800">{t('appName')}</p>
            <p className="text-xs text-stone-600">{t('tagline')}</p>
          </div>
          {area && (
            <nav aria-label={t('mainNav')} className="hidden md:block">
              <NavLink to={`/${area}`} className={`inline-flex min-h-11 items-center rounded-lg px-3 font-medium text-amber-900 hover:bg-amber-100 ${focus}`}>
                {t(`areas.${area}`)}
              </NavLink>
            </nav>
          )}
          {session?.role === 'hospital_admin' && (
            <NavLink to="/approvals" className={`inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-amber-900 hover:bg-amber-100 ${focus}`}>
              {t('approvals')}
            </NavLink>
          )}
          {session && <Bell />}
          <label className="sr-only" htmlFor="lang">{t('language')}</label>
          <select
            id="lang"
            value={i18n.language}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
            className={`min-h-11 rounded-lg border border-stone-300 bg-white px-2 text-sm ${focus}`}
          >
            {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
          {session && (
            <button type="button" onClick={signOut} className={`min-h-11 rounded-lg px-3 text-sm font-medium text-stone-700 hover:bg-stone-200 ${focus}`}>
              {t('signOut')}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>

      {area && (
        <nav aria-label={t('mainNav')} className="fixed inset-x-0 bottom-0 border-t border-amber-200 bg-white md:hidden">
          <NavLink
            to={`/${area}`}
            className={({ isActive }) => `flex min-h-14 items-center justify-center font-medium ${isActive ? 'text-amber-800' : 'text-stone-600'} ${focus}`}
          >
            {t(`areas.${area}`)}
          </NavLink>
        </nav>
      )}
    </div>
  )
}
