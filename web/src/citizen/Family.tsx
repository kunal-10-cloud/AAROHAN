import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  ArrowRight, BarChart3, Building2, CalendarDays, CheckCircle2, CircleAlert, CloudFog, HeartPulse, Lightbulb, MapPin, OctagonAlert,
  ShieldCheck, Stethoscope, Sun, Thermometer, TriangleAlert, UserRound, Users, Wind, Zap,
} from 'lucide-react'
import { aqiTone, hhmm, useAir, useRecommendations, useRisk, type Household, type Level } from './data'
import { useViewPoint } from './Place'
import './family.css'

const ORDER: Level[] = ['safe', 'caution', 'high', 'danger']
// Mirrors aarohan_core.risk.LEVELS (25 / 50 / 75).
const levelOf = (score: number): Level => (score >= 75 ? 'danger' : score >= 50 ? 'high' : score >= 25 ? 'caution' : 'safe')
const worse = (a: Level, b: Level) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a)
const hourKey = (ts: string) => Math.floor(new Date(ts).getTime() / 3600000)
const dayKey = (ts: string) => new Date(ts).toLocaleDateString('en-CA')
const LEVEL_ICON = { safe: CheckCircle2, caution: CircleAlert, high: TriangleAlert, danger: OctagonAlert }

type Hour = { ts: string; score: number; level: Level; aqi?: number | null; pm25?: number | null }

/** Status is never colour alone: icon + word. */
export function LevelChip({ level }: { level: Level }) {
  const { t } = useTranslation('citizen')
  const I = LEVEL_ICON[level]
  return <span className="ub-lv" data-level={level}><I size={14} aria-hidden />{t(`level.${level}`)}</span>
}

/** Contiguous runs of consecutive hours that pass a test, as [first, last]. */
function runs(hours: Hour[], ok: (h: Hour) => boolean) {
  const out: [Hour, Hour][] = []
  hours.forEach((h, i) => {
    if (!ok(h)) return
    const prev = out.at(-1)
    if (prev && i > 0 && prev[1] === hours[i - 1]) prev[1] = h
    else out.push([h, h])
  })
  return out
}
const spanText = ([a, b]: [Hour, Hour]) => `${hhmm(a.ts)}–${hhmm(new Date(new Date(b.ts).getTime() + 3600000).toISOString())}`

function RiskChart({ hours, mode }: { hours: Hour[]; mode: '24h' | '72h' }) {
  const { t, i18n } = useTranslation('citizen')
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  // 72 hours shown as 3-hour blocks (worst hour of each), so both views have about 24 bars.
  const bars: Hour[] = mode === '24h' ? hours.slice(0, 24) : Array.from({ length: Math.ceil(Math.min(72, hours.length) / 3) }, (_, i) =>
    hours.slice(i * 3, i * 3 + 3).reduce((m, h) => (h.score > m.score ? h : m)))
  const [hover, setHover] = useState<number | null>(null)
  if (!bars.length) return <p className="hx-muted">{t('ub.fam.noForecast')}</p>
  const peak = bars.reduce((m, b, i) => (b.score > bars[m].score ? i : m), 0)
  const sel = Math.min(hover ?? peak, bars.length - 1)
  const b = bars[sel]
  const X = (i: number) => ((i + 0.5) / bars.length) * 100
  const label = (h: Hour) => (mode === '24h' ? hhmm(h.ts) : `${new Date(h.ts).toLocaleDateString(locale, { weekday: 'short' })} ${hhmm(h.ts)}`)
  const every = mode === '24h' ? 3 : 4
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setHover(Math.max(0, Math.min(bars.length - 1, Math.floor(((e.clientX - r.left) / r.width) * bars.length))))
  }
  return (
    <>
      <div className="hx-area ub-area">
        <div className="hx-yaxis" aria-hidden>{ORDER.map((l, i) => <span key={l} style={{ top: `${100 - (i + 0.5) * 25}%` }}>{t(`level.${l}`)}</span>)}</div>
        <div className="hx-plot" tabIndex={0} role="group" aria-label={t('ub.fam.chartTitle')} onPointerMove={pick} onPointerLeave={() => setHover(null)}
          onKeyDown={(e) => { const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (k) { e.preventDefault(); setHover(Math.max(0, Math.min(bars.length - 1, sel + k))) } }}>
          {[25, 50, 75].map((v) => <i key={v} className="hx-grid-line" style={{ top: `${100 - v}%` }} />)}
          <div className="ub-bars">
            {bars.map((h, i) => <i key={h.ts} data-level={h.level} data-on={i === sel || undefined} style={{ blockSize: `${Math.max(4, h.score)}%` }} />)}
          </div>
          <div className="hx-tip" style={{ left: `${X(sel)}%`, top: `${100 - Math.max(4, b.score)}%` }}
            data-edge={X(sel) < 15 ? 'start' : X(sel) > 85 ? 'end' : undefined} data-below={b.score > 70 || undefined}>
            <span>{label(b)}</span>
            <LevelChip level={b.level} />
            {b.aqi != null && <span>AQI {b.aqi}{b.pm25 != null && ` · PM2.5 ${Math.round(b.pm25)}`}</span>}
          </div>
        </div>
        <div className="ub-xaxis" aria-hidden style={{ gridTemplateColumns: `repeat(${bars.length}, 1fr)` }}>
          {bars.map((h, i) => i % every === 0 && <span key={h.ts} style={{ gridColumn: i + 1 }}>{label(h)}</span>)}
        </div>
      </div>
      <table className="hx-sr"><caption>{t('ub.fam.chartTitle')}</caption>
        <tbody>{bars.map((h) => <tr key={h.ts}><th scope="row">{label(h)}</th><td>{t(`level.${h.level}`)}{h.aqi != null && `, AQI ${h.aqi}`}</td></tr>)}</tbody>
      </table>
    </>
  )
}

export default function Family({ household }: { household: Household }) {
  const { t, i18n } = useTranslation('citizen')
  const vp = useViewPoint(household)
  const risk = useRisk(household.householdId)
  const air = useAir(vp)
  const recs = useRecommendations(household.householdId, i18n.language)
  const [mode, setMode] = useState<'24h' | '72h'>('24h')
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  const ms = risk.data?.members ?? []

  // Family hour = the worst member that hour; air joined on the hour.
  const airAt = new Map((air.data?.hours ?? []).map((x) => [hourKey(x.ts), x]))
  const hours: Hour[] = (ms[0]?.timeline ?? []).map((x, i) => {
    const score = Math.max(...ms.map((m) => m.timeline[i]?.score ?? 0))
    const a = airAt.get(hourKey(x.ts))
    return { ts: x.ts, score, level: levelOf(score), aqi: a?.aqiIn, pm25: a?.pm25 }
  })
  const day24 = hours.slice(0, 24)
  const lv = ms.length ? ms.map((m) => m.now.level).reduce(worse) : null
  const highRuns = runs(day24, (h) => h.score >= 50).slice(0, 3)
  // Best time outdoors: the longest daytime (07–18) stretch within 5 points of the day's lowest risk.
  const daytime = new Set(day24.filter((h) => { const hr = new Date(h.ts).getHours(); return hr >= 7 && hr <= 17 }))
  const minDay = Math.min(...[...daytime].map((h) => h.score))
  const len = (r: [Hour, Hour]) => day24.indexOf(r[1]) - day24.indexOf(r[0])
  const best = runs(day24, (h) => daytime.has(h) && h.score <= minDay + 5).sort((a, b) => len(b) - len(a))[0]

  const days = new Map<string, { ts: string; level: Level; lo?: number; hi?: number }>()
  hours.forEach((h) => {
    const d = days.get(dayKey(h.ts))
    days.set(dayKey(h.ts), d ? { ...d, level: worse(d.level, h.level) } : { ts: h.ts, level: h.level })
  })
  air.data?.hours.forEach((x) => {
    const d = days.get(dayKey(x.ts))
    if (d && x.aqiIn != null) { d.lo = Math.min(d.lo ?? x.aqiIn, x.aqiIn); d.hi = Math.max(d.hi ?? x.aqiIn, x.aqiIn) }
  })
  const outlook = [...days.values()].slice(0, 3)

  const now = air.data?.hours.find((x) => x.aqiIn != null)
  const band = aqiTone(now?.aqiIn)
  const quick = [
    { to: '#fam-today', I: ShieldCheck, k: 'check' },
    { to: '/citizen/help', I: Building2, k: 'hosp' },
    { to: '/citizen/forecast', I: CalendarDays, k: 'plan' },
    { to: '/citizen/sos', I: CircleAlert, k: 'sos' },
  ]
  const busy = risk.isPending
  return (
    <div className="hx-page ub-fam">
      <header className="hx-head">
        <div>
          <h1>{t('ub.fam.title')}</h1>
          <p>{t('ub.fam.sub', { place: vp.name })}</p>
        </div>
      </header>

      {risk.isError && (
        <div className="hx-notice" data-tone="crit" role="alert">
          <CircleAlert size={18} aria-hidden /><p>{t('error')}</p>
          <button type="button" className="hx-btn" onClick={() => risk.refetch()}>{t('retry')}</button>
        </div>
      )}

      {lv && (
        <section className="ub-banner" data-level={lv} aria-labelledby="fam-banner">
          <span className="ub-banner-ic" aria-hidden><HeartPulse size={26} /></span>
          <div>
            <h2 id="fam-banner">{t(`ub.fam.banner.${lv}`)}</h2>
            <p>{t(`hero.${lv}`)}</p>
          </div>
          <Link to="/citizen/forecast" className="hx-btn hx-btn--primary">{t('ub.fam.seeForecast')}<ArrowRight size={16} aria-hidden /></Link>
        </section>
      )}

      <section className="hx-panel ub-cond" aria-label={t('cond.title')}>
        <div className="ub-cond-cell">
          <span className="ub-ic"><MapPin size={18} aria-hidden /></span>
          <span><small className="hx-muted">{t('ub.fam.location')}</small><b>{vp.name}</b></span>
        </div>
        {now && (
          <>
            {now.tempC != null && (
              <div className="ub-cond-cell">
                <Thermometer size={20} aria-hidden className="ub-accent" />
                <span><b className="num">{Math.round(now.tempC)}°C</b>{now.windChillC != null && <small className="hx-muted">{t('ub.fam.feels', { c: Math.round(now.windChillC) })}</small>}</span>
              </div>
            )}
            {now.pm25 != null && <div className="ub-cond-cell"><Wind size={20} aria-hidden className="ub-accent" /><span><small className="hx-muted">PM2.5</small><b className="num">{Math.round(now.pm25)} µg/m³</b></span></div>}
            {now.visibilityM != null && <div className="ub-cond-cell"><CloudFog size={20} aria-hidden className="ub-accent" /><span><small className="hx-muted">{t('cond.vis')}</small><b className="num">{(now.visibilityM / 1000).toFixed(1)} km</b></span></div>}
            <div className="ub-cond-cell ub-cond-aqi">
              <span className="ub-aqi">AQI <b className="num">{now.aqiIn}</b></span>
              {band && <span className="ub-lv" data-level={band}>{t(`air.band.${band}`)}</span>}
            </div>
          </>
        )}
        {air.isPending && <span className="hx-skel" style={{ blockSize: 20, inlineSize: '40%' }} />}
        {air.isError && <span className="hx-muted hx-small">{t('error')}</span>}
        {air.isSuccess && !now && <span className="hx-muted hx-small">{t('air.emptyTitle')}</span>}
      </section>

      <div className="ub-row2">
        <section className="hx-panel" aria-labelledby="fam-fc">
          <header>
            <h2 id="fam-fc"><BarChart3 size={18} aria-hidden className="ub-accent" />{t('ub.fam.chartTitle')}</h2>
            <div className="ub-tabs" role="tablist" aria-label={t('ub.fam.chartTitle')}>
              {(['24h', '72h'] as const).map((m) => (
                <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}>{t(`ub.fam.tab.${m}`)}</button>
              ))}
            </div>
          </header>
          <div className="hx-pad">
            {busy ? <div className="hx-skel" style={{ blockSize: 200 }} /> : <RiskChart key={mode} hours={hours} mode={mode} />}
          </div>
        </section>

        <section className="hx-panel" aria-labelledby="fam-mean">
          <header><h2 id="fam-mean"><Lightbulb size={18} aria-hidden className="ub-accent" />{t('ub.fam.meansTitle')}</h2></header>
          <ul className="ub-means">
            <li>
              <span className="ub-ic" data-tone="crit"><TriangleAlert size={18} aria-hidden /></span>
              <span><b>{t('ub.fam.highPeriods')}</b><span className="hx-muted">{busy ? '…' : highRuns.length ? (len(highRuns[0]) >= day24.length - 1 ? t('ub.fam.allDay') : highRuns.map(spanText).join(', ')) : t('ub.fam.noHigh')}</span></span>
            </li>
            {best && (
              <li>
                <span className="ub-ic"><Sun size={18} aria-hidden /></span>
                <span><b>{t('ub.fam.bestOutdoors')}</b><span className="hx-muted">{spanText(best)}</span></span>
              </li>
            )}
            {recs.data && recs.data.general.length > 0 && (
              <li>
                <span className="ub-ic"><HeartPulse size={18} aria-hidden /></span>
                <span><b>{t('ub.fam.recs')}</b><span className="hx-muted">{recs.data.general.slice(0, 2).join(' ')}</span></span>
              </li>
            )}
          </ul>
        </section>
      </div>

      {outlook.length > 0 && (
        <section className="hx-stack" aria-labelledby="fam-out">
          <h2 id="fam-out" className="ub-h2"><CalendarDays size={20} aria-hidden className="ub-accent" />{t('ub.fam.outlook')}</h2>
          <ul className="hx-cards ub-outlook">
            {outlook.map((d, i) => (
              <li key={d.ts} className="hx-card" data-level={d.level}>
                <span className="ub-out-day">{i === 0 ? t('home2.today') : new Date(d.ts).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <LevelChip level={d.level} />
                {d.hi != null && <span className="hx-small hx-muted num">AQI {d.lo === d.hi ? d.hi : `${d.lo}–${d.hi}`}</span>}
                <Wind size={30} aria-hidden className="ub-out-ic" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="hx-stack" aria-labelledby="fam-qa">
        <h2 id="fam-qa" className="ub-h2"><Zap size={20} aria-hidden className="ub-accent" />{t('ub.fam.quick')}</h2>
        <ul className="ub-quick">
          {quick.map(({ to, I, k }) => {
            const body = <><I size={24} aria-hidden /><span>{t(`ub.fam.qa.${k}`)}</span><ArrowRight size={18} aria-hidden /></>
            return <li key={k}>{to.startsWith('#') ? <a href={to} className="ub-qa">{body}</a> : <Link to={to} className="ub-qa" data-tone={k === 'sos' ? 'crit' : undefined}>{body}</Link>}</li>
          })}
        </ul>
      </section>

      <section className="hx-stack" id="fam-today" aria-labelledby="fam-today-h">
        <div className="ub-between">
          <h2 id="fam-today-h" className="ub-h2"><Users size={20} aria-hidden className="ub-accent" />{t('ub.fam.today')}</h2>
          <Link to="/citizen/household" className="hx-link">{t('ub.fam.edit')}</Link>
        </div>
        {busy && <div className="hx-skel" style={{ blockSize: 120 }} />}
        {risk.isSuccess && ms.length === 0 && <p className="hx-muted">{t('home.noMembers')}</p>}
        <ul className="ub-members">
          {ms.map((m) => {
            const mem = household.members.find((x) => x.memberId === m.memberId)
            const act = [...m.actions].sort((a, b) => a.priority - b.priority)[0]
            return (
              <li key={m.memberId} className="hx-card ub-member" data-level={m.now.level}>
                <div className="ub-between">
                  <h3><UserRound size={20} aria-hidden />{m.nickname}</h3>
                  <LevelChip level={m.now.level} />
                </div>
                {act && <p>{act.text}</p>}
                <div className="ub-between">
                  {mem?.history?.answered ? <span className="hx-chip" data-tone="ok"><CheckCircle2 size={14} aria-hidden />{t('hist.done')}</span> : <span />}
                  <Link to={`/citizen/forecast/${m.memberId}`} className="hx-link">{t('ub.fam.next72')}</Link>
                </div>
              </li>
            )
          })}
        </ul>
        <Link to="/citizen/triage" className="hx-btn ub-triage"><Stethoscope size={18} aria-hidden />{t('ub.fam.childUnwell')}<ArrowRight size={16} aria-hidden /></Link>
      </section>
    </div>
  )
}
