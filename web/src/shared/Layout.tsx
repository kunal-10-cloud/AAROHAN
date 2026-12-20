import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Bell as BellIcon, Building2, Check, Clock, House, Languages, LogOut, MessageCircle, Moon, Sun, UserRound, Users } from 'lucide-react'
import { useState } from 'react'
import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import { THEME_KEY } from '@/theme/kit'
import { LANGS } from './i18n'
import '../citizen/i18n' // tab labels live in the citizen namespace; load it on every page that shows the tabs
import { AREA_OF, clearSession, getSession } from './auth'
import { useNoteCount } from './Notifications'
import l from './Layout.module.css'

const navCls = ({ isActive }: { isActive: boolean }) => `${l.navLink} ${isActive ? l.active : ''}`
const tabCls = ({ isActive }: { isActive: boolean }) => `${l.tab} ${isActive ? l.tabOn : ''}`
const ic = { size: 20, strokeWidth: 1.75, 'aria-hidden': true } as const

export default function Layout() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const session = getSession()
  const area = session ? AREA_OF[session.role] : null
  const unread = useNoteCount(!!session)
  const { pathname } = useLocation()
  // Citizens get their own four sections; every other role keeps area + Time Machine.
  const links: [string, string, typeof House, boolean?][] = area === 'citizen'
    ? [['/citizen', t('nav.home', { ns: 'citizen' }), House, true], ['/citizen/help', t('nav.help', { ns: 'citizen' }), Building2],
       ['/citizen/saathi', t('nav.saathi', { ns: 'citizen' }), MessageCircle], ['/citizen/household', t('nav.household', { ns: 'citizen' }), Users]]
    : area ? [[`/${area}`, t(`areas.${area}`), House], ['/timemachine', t('timeMachine'), Clock]] : []

  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const toggleTheme = () => {
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    localStorage.setItem(THEME_KEY, next)
    setDark(!dark)
  }
  const qc = useQueryClient()
  const signOut = () => {
    clearSession()
    qc.clear()  // the next person on this device must not see the last one's family or account
    navigate('/', { replace: true })
  }

  // The entry page brings its own top bar and footer.
  if (pathname === '/' || pathname === '/about') return <Outlet />
  // The hospital console brings its own shell (sidebar on desktop, tabs on phone).
  if ((area === 'hospital' && (pathname.startsWith('/hospital') || pathname === '/approvals')) || (area === 'citizen' && pathname.startsWith('/citizen')) || (area === 'admin' && pathname.startsWith('/admin'))) return <Outlet />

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
          <div className={l.actions}>
            <DropdownMenu label={LANGS.find((x) => x.code === i18n.language)?.label ?? t('language')} icon={<Languages size={16} />}
              items={LANGS.map((x) => ({ label: x.label, icon: i18n.language === x.code ? <Check size={16} /> : <span />, onSelect: () => i18n.changeLanguage(x.code) }))} />
            {session && (
              <Link to="/notifications" className={l.icon} aria-label={unread ? t('notificationsUnread', { count: unread }) : t('notifications')}>
                <BellIcon {...ic} />
                {unread > 0 && <span aria-hidden="true" className={l.count}>{unread}</span>}
              </Link>
            )}
            {session ? (
              <DropdownMenu label={t(`roles.${session.role}`)} icon={<UserRound size={16} />} items={[
                { label: dark ? t('lightTheme', { defaultValue: 'Light theme' }) : t('darkTheme', { defaultValue: 'Dark theme' }), icon: dark ? <Sun size={16} /> : <Moon size={16} />, onSelect: toggleTheme },
                ...(area === 'citizen' ? [{ label: t('timeMachine'), icon: <Clock size={16} />, onSelect: () => navigate('/timemachine') }] : []),
                { label: t('signOut'), icon: <LogOut size={16} />, onSelect: signOut, destructive: true, separatorBefore: true },
              ]} />
            ) : (
              <>
                <DropdownMenu label={dark ? t('darkTheme', { defaultValue: 'Dark theme' }) : t('lightTheme', { defaultValue: 'Light theme' })} icon={dark ? <Moon size={16} /> : <Sun size={16} />}
                  items={[{ label: dark ? t('lightTheme', { defaultValue: 'Light theme' }) : t('darkTheme', { defaultValue: 'Dark theme' }), onSelect: toggleTheme }]} />
                <Link to="/login" className={`${l.navLink} ${l.active}`}>{t('signIn')}</Link>
              </>
            )}
          </div>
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
