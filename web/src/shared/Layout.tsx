import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Bell as BellIcon, Building2, Clock, House, MessageCircle, Users } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { ThemeToggle } from '@/theme/kit'
import { LANGS } from './i18n'
import { AREA_OF, clearSession, getSession } from './auth'
import { useNoteCount } from './Notifications'
import l from './Layout.module.css'

const navCls = ({ isActive }: { isActive: boolean }) => `${l.navLink} ${isActive ? l.active : ''}`
const tabCls = ({ isActive }: { isActive: boolean }) => `${l.tab} ${isActive ? l.tabOn : ''}`
const SHORT: Record<string, string> = { hi: 'हि', en: 'EN', hinglish: 'HG' }
const ic = { size: 20, strokeWidth: 1.75, 'aria-hidden': true } as const

export default function Layout() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const session = getSession()
  const area = session ? AREA_OF[session.role] : null
  const unread = useNoteCount(!!session)
  // Citizens get their own four sections; every other role keeps area + Time Machine.
  const links: [string, string, typeof House, boolean?][] = area === 'citizen'
    ? [['/citizen', t('nav.home', { ns: 'citizen' }), House, true], ['/citizen/help', t('nav.help', { ns: 'citizen' }), Building2],
       ['/citizen/saathi', t('nav.saathi', { ns: 'citizen' }), MessageCircle], ['/citizen/household', t('nav.household', { ns: 'citizen' }), Users]]
    : area ? [[`/${area}`, t(`areas.${area}`), House], ['/timemachine', t('timeMachine'), Clock]] : []

  const signOut = () => {
    clearSession()
    navigate('/', { replace: true })
  }

  return (
    <div className={l.shell}>
      <header className={l.header}>
        <div className={l.bar}>
          <Link to="/" className={l.brand}>
            <span aria-hidden="true" className={l.logo}>आ</span>
            <span><span className={l.name}>{t('appName')}</span><span className={l.tag}>{t('tagline')}</span></span>
          </Link>
          {links.length > 0 && (
            <nav aria-label={t('mainNav')} className={l.nav}>
              {links.map(([to, label, , end]) => <NavLink key={to} to={to} end={end} className={navCls}>{label}</NavLink>)}
            </nav>
          )}
          <div role="group" aria-label={t('language')} className={l.langs}>
            {LANGS.map((x) => (
              <button key={x.code} type="button" lang={x.html} aria-label={x.label} aria-pressed={i18n.language === x.code} onClick={() => i18n.changeLanguage(x.code)} className={l.lang}>
                <span className={l.long}>{x.label}</span><span className={l.short} aria-hidden="true">{SHORT[x.code]}</span>
              </button>
            ))}
          </div>
          <ThemeToggle />
          {session && (
            <Link to="/notifications" className={l.icon} aria-label={unread ? t('notificationsUnread', { count: unread }) : t('notifications')}>
              <BellIcon {...ic} />
              {unread > 0 && <span aria-hidden="true" className={l.count}>{unread}</span>}
            </Link>
          )}
          {session ? (
            <details className={l.menu}>
              <summary aria-label={t('account')}>{t(`roles.${session.role}`).slice(0, 1)}</summary>
              <div className={l.pop}>
                <p style={{ margin: 0, fontWeight: 500 }}>{t(`roles.${session.role}`)}</p>
                <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>{session.sub}{session.scopeId ? ` · ${session.scopeId}` : ''}</p>
                <Button variant="secondary" onClick={signOut}>{t('signOut')}</Button>
              </div>
            </details>
          ) : (
            <Link to="/login" className={`${l.navLink} ${l.active}`}>{t('signIn')}</Link>
          )}
        </div>
      </header>

      <main className={l.main}>
        <Outlet />
      </main>

      <footer className={l.footer}>
        <div className={l.footIn}>
          <p style={{ margin: 0 }}>{t('footer.sources')}</p>
          <p style={{ margin: 0 }}><Link to="/about#privacy">{t('footer.privacy')}</Link> · <Link to="/about#data">{t('footer.data')}</Link></p>
        </div>
      </footer>

      {links.length > 0 && (
        <nav aria-label={t('mainNav')} className={l.tabbar}>
          {links.map(([to, label, I, end]) => <NavLink key={to} to={to} end={end} className={tabCls}><I {...ic} />{label}</NavLink>)}
        </nav>
      )}
    </div>
  )
}
