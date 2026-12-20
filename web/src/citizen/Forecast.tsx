import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, BarChart3, CalendarDays, Clock, HeartPulse, Lightbulb } from 'lucide-react'
import { QueryView } from '@/theme/kit'
import { useRisk, type Hazards, type Household, type Level, type MemberRisk } from './data'
import { LevelBadge } from './Home'
import PageAbout from '../shared/PageAbout'
import './forecast.css'

const LEVELS: Level[] = ['safe', 'caution', 'high', 'danger']
// Score bands from services/core/aarohan_core/risk.py LEVELS (0-24 safe, 25-49 caution, 50-74 high, 75-100 danger).
const BANDS: Record<Level, [number, number]> = { safe: [0, 24], caution: [25, 49], high: [50, 74], danger: [75, 100] }
const worse = (a: Level, b: Level) => (LEVELS.indexOf(b) > LEVELS.indexOf(a) ? b : a)
const isHigh = (l: Level) => l === 'high' || l === 'danger'

type Bar = { key: string; ts: string; score: number; level: Level; hours?: number[] }

function useFmt() {
  const { i18n } = useTranslation('citizen')
  const loc = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  return {
    day: (ts: string) => new Date(ts).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' }),
    time: (ts: string) => new Date(ts).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false }),
  }
}

/** Worst level and highest score per calendar day, plus that day's hourly scores. */
function byDay(m: MemberRisk): Bar[] {
  const days = new Map<string, Bar & { hours: number[] }>()
  for (const x of m.timeline) {
    const k = new Date(x.ts).toLocaleDateString('en-CA'), d = days.get(k)
    if (!d) days.set(k, { key: k, ts: x.ts, score: x.score, level: x.level, hours: [x.score] })
    else { d.score = Math.max(d.score, x.score); d.level = worse(d.level, x.level); d.hours.push(x.score) }
  }
  return [...days.values()]
}

/** Every k-th value so a day fits a small sparkline. shortcut: drops detail, fine for a glance. */
const sample = (xs: number[], n: number) => xs.filter((_, i) => i % Math.max(1, Math.ceil(xs.length / n)) === 0)

/** Hourly or daily bars of the risk score, coloured by level; pointer or arrow keys pick a bar. */
function Trend({ m }: { m: MemberRisk }) {
  const { t } = useTranslation('citizen')
  const fmt = useFmt()
  const [view, setView] = useState<'hourly' | 'daily'>('hourly')
  const [pick, setPick] = useState<number | null>(null)
  const days = byDay(m)
  const bars: Bar[] = view === 'hourly' ? m.timeline.map((x) => ({ key: x.ts, ts: x.ts, score: x.score, level: x.level })) : days
  const peakI = bars.reduce((b, x, i) => (x.score > bars[b].score ? i : b), 0)
  const sel = Math.min(pick ?? peakI, bars.length - 1)
  const X = (i: number) => ((i + 0.5) / bars.length) * 100
  const cur = bars[sel]
  const move = (i: number) => setPick(Math.max(0, Math.min(bars.length - 1, i)))
  const label = (b: Bar) => (view === 'hourly' ? `${fmt.day(b.ts)} · ${fmt.time(b.ts)}` : fmt.day(b.ts))
  const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, Home: -bars.length, End: bars.length }
  return (
    <section className="hx-panel fc-panel" aria-labelledby="trend-h">
      <div className="fc-panelhead">
        <h2 id="trend-h"><BarChart3 size={20} aria-hidden="true" />{t('ua.fc.trend')}</h2>
        <div className="hx-filter" role="group" aria-label={t('ua.fc.view')}>
          {(['hourly', 'daily'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => { setView(v); setPick(null) }}>{t(`ua.fc.${v}`)}</button>
          ))}
        </div>
      </div>
      <div className="fc-chart">
        <div className="hx-yaxis" aria-hidden="true">
          {LEVELS.map((l) => <span key={l} style={{ top: `${100 - (BANDS[l][0] + BANDS[l][1]) / 2}%` }}>{t(`level.${l}`)}</span>)}
        </div>
        <div className="hx-plot fc-plot" tabIndex={0} role="group" aria-label={t('ua.fc.chartLabel', { name: m.nickname })} aria-describedby="fc-now"
          onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); move(Math.floor(((e.clientX - r.left) / r.width) * bars.length)) }}
          onPointerLeave={() => setPick(null)}
          onKeyDown={(e) => { const k = keys[e.key]; if (k) { e.preventDefault(); move(sel + k) } }}>
          {[25, 50, 75].map((v) => <i key={v} className="hx-grid-line" style={{ top: `${100 - v}%` }} />)}
          <div className="fc-bars" data-view={view}>
            {bars.map((b, i) => <span key={b.key} className="fc-bar" data-level={b.level} data-on={i === sel || undefined} style={{ blockSize: `${Math.max(b.score, 3)}%` }} />)}
          </div>
          <div className="hx-tip" style={{ left: `${X(sel)}%`, top: `${100 - Math.max(cur.score, 3)}%` }}
            data-edge={X(sel) < 12 ? 'start' : X(sel) > 88 ? 'end' : undefined} data-below={cur.score > 78 || undefined}>
            <span>{label(cur)}</span>
            <span className="fc-tiplevel" data-level={cur.level}><AlertTriangle size={14} aria-hidden="true" /><strong>{t(`level.${cur.level}`)}</strong> ({t('ua.fc.score', { score: cur.score })})</span>
          </div>
        </div>
        <div className="hx-xaxis fc-xaxis" aria-hidden="true">{days.map((d) => <span key={d.key}>{fmt.day(d.ts)}</span>)}</div>
      </div>
      <p id="fc-now" className="hx-sr" aria-live="polite">{label(cur)}: {t(`level.${cur.level}`)}, {t('ua.fc.score', { score: cur.score })}</p>
      <table className="hx-sr">
        <caption>{t('ua.fc.chartCaption', { name: m.nickname })}</caption>
        <thead><tr><th scope="col">{t('ua.fc.time')}</th><th scope="col">{t('ua.fc.level')}</th><th scope="col">{t('ua.fc.scoreCol')}</th></tr></thead>
        <tbody>{bars.map((b) => <tr key={b.key}><th scope="row">{label(b)}</th><td>{t(`level.${b.level}`)}</td><td>{b.score}</td></tr>)}</tbody>
      </table>
    </section>
  )
}

function Body({ m }: { m: MemberRisk }) {
  const { t } = useTranslation('citizen')
  const fmt = useFmt()
  const tl = m.timeline
  const overall = tl.map((x) => x.level).reduce(worse, 'safe' as Level)
  const high = tl.filter((x) => isHigh(x.level)).length
  const pct = Math.round((high / tl.length) * 100)
  const peak = tl.reduce((b, x) => (x.score > b.score ? x : b), tl[0])
  const top = (Object.entries(peak.hazards) as [keyof Hazards, number][]).reduce((a, b) => (b[1] > a[1] ? b : a))[0]
  const days = byDay(m)
  const tip = [...m.actions].sort((a, b) => a.priority - b.priority)[0]
  return (
    <>
      <dl className="hx-cards fc-kpis">
        <div className="hx-card fc-kpi" data-level={overall}>
          <span className="fc-kicon"><AlertTriangle size={24} aria-hidden="true" /></span>
          <dt>{t('ua.fc.overall')}</dt>
          <dd><span className="hx-fig fc-levelfig">{t(`level.${overall}`)}</span><span className="hx-small hx-muted">{t('ua.fc.mainCause', { hazard: t(`hazard.${top}`) })}</span></dd>
        </div>
        <div className="hx-card fc-kpi">
          <span className="fc-kicon"><CalendarDays size={24} aria-hidden="true" /></span>
          <dt>{t('ua.fc.highest')}</dt>
          <dd><span className="hx-fig">{fmt.day(peak.ts)}, {fmt.time(peak.ts)}</span><span className="hx-small hx-muted">{t('ua.fc.score', { score: peak.score })}</span></dd>
        </div>
        <div className="hx-card fc-kpi">
          <span className="fc-kicon"><BarChart3 size={24} aria-hidden="true" /></span>
          <dt>{t('ua.fc.slots')}</dt>
          <dd><span className="hx-fig">{t('ua.fc.slotsValue', { n: high, total: tl.length })}</span><span className="hx-small hx-muted">{t('ua.fc.slotsPct', { pct })}</span></dd>
        </div>
        <div className="hx-card fc-kpi">
          <span className="fc-kicon"><Clock size={24} aria-hidden="true" /></span>
          <dt>{t('ua.fc.range')}</dt>
          <dd><span className="hx-fig">{t('ua.fc.rangeValue', { n: tl.length })}</span><span className="hx-small hx-muted">{fmt.day(tl[0].ts)} – {fmt.day(tl[tl.length - 1].ts)}</span></dd>
        </div>
      </dl>

      <div className="fc-grid">
        <Trend m={m} />
        <section className="hx-panel fc-panel" aria-labelledby="means-h">
          <div className="fc-panelhead"><h2 id="means-h"><Lightbulb size={20} aria-hidden="true" />{t('ua.fc.means')}</h2></div>
          <ul className="fc-means">
            <li data-level={high ? 'high' : 'safe'}><span className="fc-micon"><AlertTriangle size={20} aria-hidden="true" /></span>
              <span><b>{t('ua.fc.periods')}</b>{t('ua.fc.periodsValue', { n: high, pct })}</span></li>
            <li><span className="fc-micon"><CalendarDays size={20} aria-hidden="true" /></span>
              <span><b>{t('ua.fc.critical')}</b>{t('ua.fc.criticalValue', { day: fmt.day(peak.ts), time: fmt.time(peak.ts) })}</span></li>
            <li><span className="fc-micon"><HeartPulse size={20} aria-hidden="true" /></span>
              <span><b>{t('ua.fc.suggestion')}</b>{tip ? tip.text : t('ua.fc.noSuggestion')}</span></li>
          </ul>
        </section>
      </div>

      <section className="fc-daily" aria-labelledby="daily-h">
        <h2 id="daily-h" className="fc-h2"><CalendarDays size={22} aria-hidden="true" />{t('ua.fc.summary')}</h2>
        <ul className="fc-days">
          {days.map((d) => (
            <li key={d.key} className="hx-card fc-day" data-level={d.level}>
              <b>{fmt.day(d.ts)}</b>
              <LevelBadge level={d.level} />
              <span className="hx-small">{t('ua.fc.peakScore', { score: d.score })}</span>
              <span className="fc-spark" aria-hidden="true">{sample(d.hours ?? [], 6).map((v, i) => <i key={i} style={{ blockSize: `${Math.max(v, 6)}%` }} />)}</span>
            </li>
          ))}
        </ul>
      </section>

      <ul className="hx-panel fc-legend" aria-label={t('ua.fc.legendLabel')}>
        {LEVELS.map((l) => (
          <li key={l} data-level={l}><i aria-hidden="true" /><span><b>{t(`level.${l}`)}</b> ({BANDS[l][0]}–{BANDS[l][1]})<br /><span className="hx-muted">{t(`ua.fc.legend.${l}`)}</span></span></li>
        ))}
      </ul>
    </>
  )
}

export default function Forecast({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const { memberId } = useParams()
  const risk = useRisk(household.householdId)
  const ms = risk.data?.members ?? []
  const m = memberId ? ms.find((x) => x.memberId === memberId) : [...ms].sort((a, b) => b.peak.score - a.peak.score)[0]
  return (
    <div className="hx-page fc-page">
      <Link to="/citizen" className="hx-crumb"><ArrowLeft size={18} aria-hidden="true" />{t('ua.fc.back')}</Link>
      <div className="hx-head">
        <div>
          <span className="fc-title"><h1>{m ? t('ua.fc.title', { name: m.nickname }) : t('ua.fc.titlePlain')}</h1><PageAbout /></span>
          <p>{t('ua.fc.sub')}</p>
        </div>
        {ms.length > 1 && (
          <nav className="hx-filter" aria-label={t('ua.fc.members')}>
            {ms.map((x) => <Link key={x.memberId} to={`/citizen/forecast/${x.memberId}`} aria-current={x.memberId === m?.memberId ? 'page' : undefined}>{x.nickname}</Link>)}
          </nav>
        )}
      </div>
      <QueryView q={risk} lines={6} empty={!m || m.timeline.length === 0} emptyTitle={memberId && risk.data && !m ? t('timeline.notFound') : t('ua.fc.empty')}>
        {() => <Body m={m!} />}
      </QueryView>
    </div>
  )
}
