import Snow from './Snow'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeftRight, Bell, ClipboardList, Clock, Languages, BedDouble, LayoutDashboard, LogOut, Menu, Moon, ShieldCheck, Siren, Sun, UserRound, Users, X,
} from 'lucide-react'
import { THEME_KEY } from '@/theme/kit'
import { LANGS } from '../shared/i18n'
import { clearSession, getSession } from '../shared/auth'
import { useNoteCount } from '../shared/Notifications'
import { STALE_MS, hid, isOpenSos, useHospital, useSos, useTransfers } from './ui'

export type Item = { to: string; label: string; icon: typeof Siren; end?: boolean; count?: number; tone?: 'crit' }
export type Nav = { main: Item[]; more: Item[]; groups: [string, Item[]][] }
const ic = { size: 20, strokeWidth: 1.75, 'aria-hidden': true } as const

function useNav() {
  const { t } = useTranslation('hospital')
  const sos = useSos()
  const inc = useTransfers('incoming')
  const { hospital } = useHospital()
  const open = (sos.data?.items ?? []).filter(isOpenSos).length
  const waiting = (inc.data?.items ?? []).filter((x) => x.status === 'requested').length
  const last = hospital?.capacity?.lastShiftUpdate
  const due = !!hospital && (!last || Date.now() - Date.parse(last) > STALE_MS)
  const admin = getSession()?.role === 'hospital_admin'
  const main: Item[] = [
    { to: '/hospital', label: t('x.nav.today'), icon: LayoutDashboard, end: true },
    { to: '/hospital/infrastructure', label: t('x.nav.infra'), icon: BedDouble },
    { to: '/hospital/sos', label: t('x.nav.sos'), icon: Siren, count: open || undefined, tone: 'crit' },
    { to: '/hospital/transfers', label: t('x.nav.transfers'), icon: ArrowLeftRight, count: waiting || undefined },
    { to: '/hospital/update', label: t('x.nav.update'), icon: ClipboardList, count: due ? 1 : undefined },
    { to: '/hospital/nearby', label: t('x.nav.area'), icon: Users },
  ]
  const more: Item[] = [
    ...(admin ? [{ to: '/approvals', label: t('x.nav.approvals'), icon: ShieldCheck }] : []),
    { to: '/timemachine', label: t('x.nav.timeMachine'), icon: Clock },
  ]
  // Desktop sidebar sections; phones keep the flat tab order of `main`.
  const by = (...to: string[]) => to.map((x) => [...main, ...more].find((i) => i.to === x)!).filter(Boolean)
  const groups: [string, Item[]][] = [
    [t('x.grp.overview'), by('/hospital', '/hospital/infrastructure')],
    [t('x.grp.emergency'), by('/hospital/sos', '/hospital/transfers')],
    [t('x.grp.capacity'), by('/hospital/update', '/hospital/nearby')],
    [t('x.grp.insights'), by('/timemachine')],
    ...(admin ? [[t('x.grp.admin'), by('/approvals')] as [string, Item[]]] : []),
  ]
  return { main, more, groups, hospital, due }
}

function Count({ n, tone, label }: { n?: number; tone?: 'crit'; label?: string }) {
  if (!n) return null
  return <span className="hx-count" data-tone={tone} aria-label={label}>{n}</span>
}

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const toggle = () => {
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    localStorage.setItem(THEME_KEY, next)
    setDark(!dark)
  }
  return [dark, toggle] as const
}

function useSignOut() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  return () => { clearSession(); qc.clear(); navigate('/', { replace: true }) }
}

/** Desktop top bar, as in the reference: page context on the left, language, theme, alerts and who you are on the right. */
function DeskBar({ name, unread }: { name: string; unread: number }) {
  const { t, i18n } = useTranslation()
  const [dark, toggle] = useTheme()
  const role = getSession()?.role
  return (
    <header className="hx-deskbar">
      <span className="hx-deskbar-title" title={name}>{name}</span>
      <label className="hx-pillbtn">
        <Languages size={16} aria-hidden /><span className="hx-sr">{t('language')}</span>
        <select value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
          {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
      </label>
      <button type="button" className="hx-roundbtn" onClick={toggle} aria-label={dark ? t('lightTheme', { defaultValue: 'Light theme' }) : t('darkTheme', { defaultValue: 'Dark theme' })}>
        {dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
      </button>
      <Link to="/notifications" className="hx-roundbtn" aria-label={t('notifications')}><Bell size={18} aria-hidden /><Count n={unread} /></Link>
      <span className="hx-who"><span className="hx-who-av" aria-hidden><UserRound size={16} /></span>{t(`roles.${role}`)}</span>
    </header>
  )
}

function Prefs({ onDone }: { onDone?: () => void }) {
  const { t, i18n } = useTranslation()
  const [dark, toggle] = useTheme()
  const signOut = useSignOut()
  return (
    <>
      <label className="hx-navlink" style={{ cursor: 'pointer' }}>
        <Languages {...ic} />
        <span className="hx-sr">{t('language')}</span>
        <select className="hx-select" value={i18n.language} onChange={(e) => { i18n.changeLanguage(e.target.value); onDone?.() }}
          style={{ minBlockSize: 36, border: 0, padding: 0, background: 'transparent', fontWeight: 500, color: 'inherit' }}>
          {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
      </label>
      <button type="button" className="hx-navlink" onClick={toggle} style={{ border: 0, background: 'none', font: 'inherit', cursor: 'pointer', textAlign: 'start' }}>
        {dark ? <Sun {...ic} /> : <Moon {...ic} />}{dark ? t('lightTheme', { defaultValue: 'Light theme' }) : t('darkTheme', { defaultValue: 'Dark theme' })}
      </button>
      <button type="button" className="hx-navlink" onClick={signOut} style={{ border: 0, background: 'none', font: 'inherit', cursor: 'pointer', textAlign: 'start' }}>
        <LogOut {...ic} />{t('signOut')}
      </button>
    </>
  )
}

export default function Shell({ children }: { children: ReactNode }) {
  const nav = useNav()
  const name = nav.hospital?.name ?? hid()
  return <ConsoleShell nav={nav} home="/hospital" title={name} subtitle={name}>{children}</ConsoleShell>
}

/** The one app shell for every signed-in area (hospital, citizen, admin): sidebar on desktop, top bar and bottom tabs on phone. */
export function ConsoleShell({ nav, home, title, subtitle, children }: { nav: Nav; home: string; title: string; subtitle: string; children: ReactNode }) {
  const { t, i18n } = useTranslation('hospital')
  const { main, more, groups } = nav
  const signOut = useSignOut()
  const unread = useNoteCount(true)
  const loc = useLocation()
  // The sheet belongs to the page it was opened on, so navigating anywhere closes it.
  const [sheetAt, setSheetAt] = useState<string | null>(null)
  const sheet = sheetAt === loc.pathname
  const setSheet = (open: boolean) => setSheetAt(open ? loc.pathname : null)
  useEffect(() => {
    if (!sheet) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSheet(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheet])
  const name = title
  const link = (x: Item) => (
    <NavLink key={x.to} to={x.to} end={x.end} className="hx-navlink">
      <x.icon {...ic} />{x.label}<Count n={x.count} tone={x.tone} />
    </NavLink>
  )
  const tabs = main.slice(0, 4)
  const moreActive = !tabs.some((x) => (x.end ? loc.pathname === x.to : loc.pathname.startsWith(x.to)))

  return (
    <div className="hx hx-shell" lang={i18n.language === 'hi' ? 'hi' : 'en'}>
      <a href="#hx-main" className="hx-sr" style={{ position: 'absolute' }}>{t('x.skip')}</a>
      <Snow />
      <aside className="hx-side" aria-label={t('x.nav.label')}>
        <Link to={home} className="hx-brand">
          <span className="hx-logo" aria-hidden>आ</span>
          <span style={{ minInlineSize: 0 }}><b>{t('appName', { ns: 'translation' })}</b><small title={subtitle}>{subtitle}</small></span>
        </Link>
        <nav aria-label={t('x.nav.label')} className="hx-sidenav">
          {groups.map(([label, items]) => (
            <div key={label} role="group" aria-label={label}>
              <p className="hx-navlabel">{label}</p>
              {items.map(link)}
            </div>
          ))}
        </nav>
        <div className="hx-side-foot">
          <button type="button" className="hx-navlink" onClick={signOut} style={{ border: 0, background: 'none', font: 'inherit', cursor: 'pointer', textAlign: 'start' }}>
            <LogOut {...ic} />{t('signOut', { ns: 'translation' })}
          </button>
        </div>
      </aside>

      <header className="hx-topbar">
        <Link to={home} className="hx-brand">
          <span className="hx-logo" aria-hidden>आ</span>
          <span style={{ minInlineSize: 0 }}><b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxInlineSize: '52vw' }}>{name}</b></span>
        </Link>
        <Link to="/notifications" className="hx-iconbtn" aria-label={t('notifications', { ns: 'translation' })}><Bell {...ic} /><Count n={unread} /></Link>
      </header>

      <div className="hx-col">
        <DeskBar name={name} unread={unread} />
        <main id="hx-main" className="hx-main">{children}</main>
      </div>

      <nav className="hx-tabs" aria-label={t('x.nav.label')}>
        {tabs.map((x) => (
          <NavLink key={x.to} to={x.to} end={x.end} className="hx-tab">
            <x.icon {...ic} /><Count n={x.count} tone={x.tone} /><span>{x.label}</span>
          </NavLink>
        ))}
        <button type="button" className="hx-tab" aria-expanded={sheet} aria-current={moreActive && !sheet ? 'page' : undefined} onClick={() => setSheet(true)}>
          <Menu {...ic} /><span>{t('x.nav.more')}</span>
        </button>
      </nav>

      {sheet && (
        <>
          <div className="hx-sheet-back" onClick={() => setSheet(false)} aria-hidden />
          <div className="hx-sheet" role="dialog" aria-modal="true" aria-label={t('x.nav.more')}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px 4px' }}>
              <b>{t('x.nav.more')}</b>
              <button type="button" className="hx-iconbtn" onClick={() => setSheet(false)} aria-label={t('x.close')} autoFocus><X {...ic} /></button>
            </div>
            {main.slice(4).map(link)}
            {more.map(link)}
            <div style={{ borderBlockStart: '1px solid var(--hx-rule-2)', marginBlock: 4 }} />
            <Prefs onDone={() => setSheet(false)} />
          </div>
        </>
      )}
    </div>
  )
}
