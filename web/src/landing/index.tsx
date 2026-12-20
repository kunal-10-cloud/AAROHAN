import './i18n'
import '../hospital/hx.css'
import './landing.css'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight, BarChart3, Bell, BedDouble, Building2, Check, ChevronDown, Clock, Database, Languages, Mail, Mouse, ShieldCheck,
  Snowflake, ThermometerSnowflake, TrendingUp, UserRound, Users, Wind,
} from 'lucide-react'
import { api } from '../shared/api'
import { LANGS } from '../shared/i18n'
import districtsFile from '../../../contracts/districts.json'

// Fallback when the API is unreachable: a labelled snapshot from the local API on 19 Nov 2026.
const EXAMPLE = [
  { id: 'UP-KNP', name: 'Kanpur', aqi: 250, minTempC: 14.6, visM: 5100 },
  { id: 'DL-NDL', name: 'New Delhi', aqi: 221, minTempC: 14.4, visM: 6300 },
  { id: 'UP-LKO', name: 'Lucknow', aqi: 294, minTempC: 14.9, visM: 4920 },
]
// From GET /replay?eventId=north-india-coldwave-jan-2024, UP-KNP leadHours (documented-day definition).
const KANPUR_LEAD_HOURS = 43
// CPCB National AQI bands (same cut-offs as hospital/Overview.tsx; inlined so the landing chunk stays small).
const BANDS = [[50, 'good'], [100, 'satisfactory'], [200, 'moderate'], [300, 'poor'], [400, 'veryPoor'], [Infinity, 'severe']] as const
const band = (aqi: number) => BANDS.find(([hi]) => aqi <= hi)![1]

const DISTRICTS = [...districtsFile.districts].sort((a, b) => a.name.localeCompare(b.name))
type Reading = { ts: string; aqiIn?: number | null; tempC?: number | null; visibilityM?: number | null }
type Today = { aqi: number; minTempC: number | null; visM: number | null; series?: number[] }

/** Next 24 h of public district readings: AQI now (and its 24 h curve), coldest temperature and lowest visibility. */
function useToday(id: string) {
  return useQuery({
    queryKey: ['landing-readings', id],
    queryFn: async (): Promise<Today> => {
      const to = new Date(Date.now() + 24 * 3600_000).toISOString()
      const rs = (await api<Reading[]>(`/districts/${id}/readings?to=${encodeURIComponent(to)}`)).slice(0, 24)
      const nums = (k: keyof Reading) => rs.map((r) => r[k]).filter((v): v is number => typeof v === 'number')
      if (!rs.length || !nums('aqiIn').length) throw new Error('no readings')
      const min = (k: keyof Reading) => { const v = nums(k); return v.length ? Math.min(...v) : null }
      return { aqi: Math.round(nums('aqiIn')[0]), minTempC: min('tempC'), visM: min('visibilityM'), series: nums('aqiIn') }
    },
    retry: 1,
    staleTime: 5 * 60_000,
  })
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 120},${36 - ((v - lo) / span) * 32}`).join(' ')
  return (
    <svg className="ld-spark" viewBox="0 0 120 40" aria-hidden="true">
      <polygon points={`0,40 ${pts} 120,40`} fill="var(--hx-accent-soft)" />
      <polyline points={pts} fill="none" stroke="var(--hx-accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

const FLAKES = Array.from({ length: 28 }, (_, i) => ({ x: (i * 53) % 520, y: (i * 37) % 300, r: 1.4 + (i % 4) * .6, d: 6 + (i % 5) * 2, o: -(i % 7) }))

/** Drawn hospital in snow. Decorative: the facts sit in the floating cards next to it. */
function HospitalScene() {
  const windows = []
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) windows.push(<rect key={`${r}-${c}`} x={196 + c * 34} y={150 + r * 34} width="22" height="22" rx="2" className="ld-win" />)
  return (
    <svg className="ld-scene" viewBox="0 0 520 400" aria-hidden="true">
      <defs>
        <linearGradient id="ld-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--ld-sky-1)" /><stop offset="1" stopColor="var(--ld-sky-2)" /></linearGradient>
        <clipPath id="ld-clip"><path d="M110 20 H460 Q500 20 500 60 V350 Q500 390 460 390 H60 Q20 390 20 350 V190 Q20 150 50 125 L80 40 Q90 20 110 20 Z" /></clipPath>
      </defs>
      <g clipPath="url(#ld-clip)">
        <rect width="520" height="400" fill="url(#ld-sky)" />
        <path d="M0 250 Q120 200 240 240 T520 220 V400 H0 Z" className="ld-hill" />
        <rect x="70" y="200" width="120" height="140" className="ld-wing" />
        {[0, 1, 2].map((r) => [0, 1, 2].map((c) => <rect key={`w${r}${c}`} x={84 + c * 34} y={218 + r * 34} width="20" height="20" rx="2" className="ld-win" />))}
        <rect x="66" y="194" width="128" height="10" rx="5" className="ld-snowcap" />
        <rect x="180" y="110" width="230" height="230" className="ld-block" />
        {windows}
        <rect x="174" y="102" width="242" height="12" rx="6" className="ld-snowcap" />
        <rect x="262" y="290" width="66" height="50" rx="3" className="ld-door" />
        <rect x="282" y="62" width="26" height="26" rx="4" className="ld-sign" />
        <path d="M295 67 v16 M287 75 h16" stroke="var(--hx-accent)" strokeWidth="4" strokeLinecap="round" />
        {[[40, 300, 1], [440, 290, 1.2], [482, 312, .9]].map(([x, y, sc]) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${sc})`}>
            <path d="M0 -70 L26 -20 H12 L32 20 H-32 L-12 -20 H-26 Z" className="ld-tree" />
            <path d="M0 -70 L14 -44 H-14 Z M-8 -20 H8 L14 -8 H-14 Z" className="ld-snowcap" />
            <rect x="-4" y="20" width="8" height="14" className="ld-trunk" />
          </g>
        ))}
        <path d="M0 340 Q140 322 260 338 T520 330 V400 H0 Z" className="ld-ground" />
        <g className="ld-flakes">
          {FLAKES.map((f, i) => <circle key={i} cx={f.x} cy={f.y} r={f.r} style={{ animationDuration: `${f.d}s`, animationDelay: `${f.o}s` }} />)}
        </g>
      </g>
    </svg>
  )
}

function List({ id, title, items, icon: I }: { id?: string; title: string; items: string[]; icon: typeof Check }) {
  return (
    <section id={id} className="hx-panel">
      <header><h2><I size={18} aria-hidden="true" />{title}</h2></header>
      <ul className="hx-pad ld-list">{items.map((x) => <li key={x}><Check size={16} aria-hidden="true" />{x}</li>)}</ul>
    </section>
  )
}

export default function Landing() {
  const { t, i18n } = useTranslation('landing')
  const [id, setId] = useState('UP-KNP')
  const live = useToday(id)
  const d: Today | undefined = live.data ?? EXAMPLE.find((x) => x.id === id)
  const dash = live.isPending ? '…' : '—'
  const place = DISTRICTS.find((x) => x.districtId === id)?.name ?? id
  const { hash, pathname } = useLocation()
  useEffect(() => {
    const target = hash ? hash.slice(1) : pathname === '/about' ? 'about' : ''
    if (target) document.getElementById(target)?.scrollIntoView()
  }, [hash, pathname])
  const arr = (k: string) => t(k, { returnObjects: true }) as string[]
  const source = live.data ? t('todayLive') : d ? t('todayExample') : live.isPending ? t('todayLoading') : t('todayUnavailable')
  const features = [[BedDouble, 'f1'], [Bell, 'f2'], [BarChart3, 'f3'], [Users, 'f4']] as const
  const here = (h: string) => (hash || '#home') === h ? 'true' : undefined

  return (
    <div className="hx ld" lang={i18n.language === 'hi' ? 'hi' : 'en'}>
      <a href="#ld-main" className="hx-sr">{t('ud.skip')}</a>
      <header className="ld-top">
        <Link to="/" className="hx-brand ld-brand">
          <span className="hx-logo" aria-hidden="true">आ</span>
          <span><b>{t('appName', { ns: 'translation' })}</b><small>{t('ud.tagline')}</small></span>
        </Link>
        <nav className="ld-nav" aria-label={t('ud.navLabel')}>
          <a href="#home" aria-current={here('#home')}>{t('ud.home')}</a>
          <a href="#about" aria-current={here('#about')}>{t('ud.about')}</a>
          <a href="#contact" aria-current={here('#contact')}>{t('ud.contact')}</a>
        </nav>
        <div className="ld-topact">
          <label className="hx-pillbtn">
            <Languages size={16} aria-hidden="true" /><span className="hx-sr">{t('language', { ns: 'translation' })}</span>
            <select value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
              {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </label>
          <Link to="/login" className="hx-btn hx-btn--primary">{t('ud.getStarted')}<ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </header>

      <main id="ld-main">
        <section id="home" className="ld-hero" aria-labelledby="ld-h1">
          <div className="ld-copy">
            <span className="ld-chip"><Snowflake size={16} aria-hidden="true" />{t('ud.chip')}</span>
            <h1 id="ld-h1">{t('ud.h1a')} <span>{t('ud.h1b')}</span></h1>
            <p>{t('ud.lead')}</p>
            <div className="ld-ctas">
              <Link to="/login?as=citizen" className="hx-btn hx-btn--primary hx-btn--lg"><UserRound size={20} aria-hidden="true" />{t('ud.patient')}</Link>
              <Link to="/login?as=hospital" className="hx-btn hx-btn--lg ld-outline"><Building2 size={20} aria-hidden="true" />{t('ud.hospital')}</Link>
            </div>
          </div>

          <div className="ld-visual">
            <HospitalScene />
            <section className="ld-float ld-float--a" aria-label={t('ud.cardAqi', { place })}>
              <p className="ld-float-h"><TrendingUp size={18} aria-hidden="true" />{t('ud.cardAqi', { place })}</p>
              <div className="ld-float-row">
                <p className="ld-big num">{d?.aqi ?? dash}{d && <small>{t(`ud.band.${band(d.aqi)}`)}</small>}</p>
                {live.data?.series && <Spark values={live.data.series} />}
              </div>
              <p className="ld-float-s">{live.data ? t('ud.cardAqiSub') : t('ud.cardExample')}</p>
            </section>
            <section className="ld-float ld-float--b" aria-label={t('ud.cardCold')}>
              <p className="ld-float-h"><ThermometerSnowflake size={18} aria-hidden="true" />{t('ud.cardCold')}</p>
              <p className="ld-big num">{d?.minTempC != null ? `${d.minTempC.toFixed(1)}°C` : dash}</p>
              <p className="ld-float-s"><Wind size={14} aria-hidden="true" />{t('ud.lowVis')} {d?.visM != null ? `${(d.visM / 1000).toFixed(1)} km` : dash}</p>
            </section>
          </div>
        </section>

        <ul className="ld-features">
          {features.map(([I, k]) => (
            <li key={k}>
              <span className="ld-ficon"><I size={26} strokeWidth={1.6} aria-hidden="true" /></span>
              <span><b>{t(`ud.${k}`)}</b><span>{t(`ud.${k}s`)}</span></span>
            </li>
          ))}
        </ul>

        <a href="#how" className="ld-scroll"><Mouse size={26} strokeWidth={1.5} aria-hidden="true" />{t('ud.scroll')}<ChevronDown size={18} aria-hidden="true" /></a>

        <section id="how" className="ld-sec" aria-labelledby="ld-how">
          <h2 id="ld-how">{t('howTitle')}</h2>
          <ol className="ld-steps">
            {['how1', 'how2', 'how3'].map((k, i) => <li key={k}><span className="ld-n" aria-hidden="true">{i + 1}</span><p>{t(k)}</p></li>)}
          </ol>
          <div className="ld-two">
            <section className="hx-panel" aria-labelledby="ld-today">
              <header>
                <h2 id="ld-today">{t('todayTitle')}</h2>
                <label className="ld-pick">{t('district')}
                  <select className="hx-select" value={id} onChange={(e) => setId(e.target.value)}>
                    {DISTRICTS.map((x) => <option key={x.districtId} value={x.districtId}>{x.name}</option>)}
                  </select>
                </label>
              </header>
              <dl className="hx-kpis ld-kpis">
                <div className="hx-kpi"><dt>{t('aqi')}</dt><dd><span className="hx-fig">{d?.aqi ?? dash}</span>{d && <span className="hx-delta">{t(`ud.band.${band(d.aqi)}`)}</span>}</dd></div>
                <div className="hx-kpi"><dt>{t('minTemp')}</dt><dd><span className="hx-fig">{d?.minTempC != null ? `${d.minTempC.toFixed(1)}°C` : dash}</span></dd></div>
                <div className="hx-kpi"><dt>{t('visibility')}</dt><dd><span className="hx-fig">{d?.visM != null ? `${(d.visM / 1000).toFixed(1)} km` : dash}</span></dd></div>
              </dl>
              <p className="hx-foot" role="status"><span className="hx-tag">{t('badgeModelled').split(':')[0]}</span> {source}</p>
            </section>
            <section className="hx-panel" aria-labelledby="ld-tm">
              <header><h2 id="ld-tm"><Clock size={18} aria-hidden="true" />{t('tmTitle')}</h2></header>
              <div className="hx-pad ld-tm">
                <p className="hx-fig num">{KANPUR_LEAD_HOURS}<small> {t('ud.hoursEarly')}</small></p>
                <p>{t('tmBody', { hours: KANPUR_LEAD_HOURS })}</p>
                <Link to="/timemachine" className="hx-btn">{t('tmCta')}<ArrowRight size={16} aria-hidden="true" /></Link>
              </div>
            </section>
          </div>
        </section>

        <section id="about" className="ld-sec" aria-labelledby="ld-about">
          <h2 id="ld-about">{t('ud.aboutTitle')}</h2>
          <p className="ld-sub">{t('ud.aboutBody')}</p>
          <div className="ld-two">
            <List title={t('familiesTitle')} items={arr('families')} icon={UserRound} />
            <List title={t('hospitalsTitle')} items={arr('hospitals')} icon={Building2} />
            <section id="data" className="hx-panel">
              <header><h2><Database size={18} aria-hidden="true" />{t('honestTitle')}</h2></header>
              <ul className="hx-pad ld-list">{arr('honest').map((x) => <li key={x}><Check size={16} aria-hidden="true" />{x}</li>)}</ul>
              <p className="hx-foot">{t('badgeModelled')} {t('badgeDemo')}</p>
            </section>
            <List id="privacy" title={t('privacyTitle')} items={arr('privacy')} icon={ShieldCheck} />
          </div>
        </section>

        <section id="contact" className="ld-sec ld-contact" aria-labelledby="ld-contact">
          <span className="ld-ficon"><Mail size={26} strokeWidth={1.6} aria-hidden="true" /></span>
          <div>
            <h2 id="ld-contact">{t('ud.contactTitle')}</h2>
            <p>{t('ud.contactBody')}</p>
          </div>
          <div className="ld-ctas">
            <Link to="/login?as=citizen" className="hx-btn hx-btn--primary">{t('ud.patient')}</Link>
            <Link to="/login?as=hospital" className="hx-btn">{t('ud.hospital')}</Link>
          </div>
        </section>
      </main>

      <footer className="ld-foot"><p>{t('footer.sources', { ns: 'translation' })}</p></footer>
    </div>
  )
}
