import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { animate, motion, useReducedMotion } from 'motion/react'
import { BarChart3, BellRing, Bug, CalendarDays, CircleCheck, Clock, CloudFog, ExternalLink, Flame, Lightbulb, Mountain, Pause, Play, RotateCcw, Snowflake, Thermometer, TrendingDown, TriangleAlert, Wind } from 'lucide-react'
import './i18n'
import { api } from '../shared/api'
import { Button } from '@/components/arc/button/button'
import { Select } from '@/components/arc/select/select'
import { InfoTip, QueryView, StatusMark, cx, icon, s } from '@/theme/kit'
import { DISTRICTS } from '../citizen/data'
import tm from './tm.module.css'

type Level = 'safe' | 'caution' | 'high' | 'danger'
type Hour = { ts: string; score: number; level: Level; top: string; aqiIn: number | null; windChillC: number; visibilityM: number | null }
type DistrictReplay = { districtId: string; peakAt: string; peakScore: number; warnedAt: string | null; leadHours: number | null; status?: 'warned' | 'missed'; dangerHours?: number; hours: Hour[] }
type ReplayEvent = { eventId: string; title: string; from: string; to: string; whatHappened: string; sourceUrl: string; verified: boolean; districtIds: string[] }
type Replay = { event: ReplayEvent; coreVersion: string; districts: DistrictReplay[] }

const HAZARD_ICON: Record<string, typeof Wind> = { air: Wind, cold: Snowflake, fog: CloudFog, co: Flame, infection: Bug }
const BANDS: [Level, number, number][] = [['safe', 0, 25], ['caution', 25, 50], ['high', 50, 75], ['danger', 75, 100]]
const W = 1000, H = 240
const nameOf = (id: string) => DISTRICTS.find((d) => d.districtId === id)?.name ?? id
const locale = (lng: string) => (lng === 'hi' ? 'hi-IN' : 'en-IN')
const fmt = (iso: string, lng: string, o: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }) =>
  new Date(iso).toLocaleString(locale(lng), { ...o, timeZone: 'Asia/Kolkata' })

/** Counts up once when shown; jumps straight to the value under reduced motion. */
function CountUp({ to }: { to: number }) {
  const reduce = useReducedMotion()
  const [v, setV] = useState(reduce ? to : 0)
  useEffect(() => {
    if (reduce) { setV(to); return }
    const c = animate(0, to, { duration: 0.9, ease: [0.22, 1, 0.36, 1], onUpdate: (x) => setV(Math.round(x)) })
    return () => c.stop()
  }, [to, reduce])
  return <>{v}</>
}

/** Tiny line for a snapshot card; one value per day. */
function Spark({ xs, tone }: { xs: number[]; tone: string }) {
  if (xs.length < 2) return null
  const lo = Math.min(...xs), hi = Math.max(...xs), sp = hi - lo || 1
  const pts = xs.map((v, k) => `${((k / (xs.length - 1)) * 100).toFixed(1)},${(30 - ((v - lo) / sp) * 26).toFixed(1)}`).join(' ')
  return (
    <svg className={tm.spark} viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true" style={{ color: tone }}>
      <polygon points={`0,32 ${pts} 100,32`} fill="currentColor" opacity={0.12} />
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth={1.75} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Average, max and min per IST day, so a month of hours becomes a readable sparkline. */
function daily(hours: Hour[], pick: (h: Hour) => number | null, how: 'avg' | 'max' | 'min') {
  const by = new Map<string, number[]>()
  for (const h of hours) {
    const v = pick(h)
    if (v == null) continue
    const k = new Date(h.ts).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
    by.set(k, [...(by.get(k) ?? []), v])
  }
  return [...by.values()].map((xs) => (how === 'max' ? Math.max(...xs) : how === 'min' ? Math.min(...xs) : xs.reduce((a, b) => a + b, 0) / xs.length))
}
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

// Start each replay a day before the warning so the story is short to watch.
const startAt = (x?: DistrictReplay) => (x?.warnedAt ? Math.max(0, x.hours.findIndex((h) => h.ts === x.warnedAt) - 24) : 0)

export default function TimeMachine() {
  const { t, i18n } = useTranslation('timemachine')
  const lng = i18n.language
  const reduce = useReducedMotion()
  const evq = useQuery({ queryKey: ['replayEvents'], queryFn: () => api<{ events: ReplayEvent[] }>('/replay/events') })
  const [eventId, setEventId] = useState('')
  const id = eventId || (evq.data?.events.find((e) => e.eventId.includes('coldwave')) ?? evq.data?.events[0])?.eventId || ''
  const rq = useQuery({ queryKey: ['replay', id], queryFn: () => api<Replay>(`/replay?eventId=${id}`), enabled: !!id })
  const [did, setDid] = useState('')
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const d = rq.data?.districts.find((x) => x.districtId === did) ?? rq.data?.districts[0]
  const n = d?.hours.length ?? 0
  const svg = useRef<SVGSVGElement>(null)

  useEffect(() => { setI(startAt(d)); setPlaying(false) }, [d])
  useEffect(() => {
    if (!playing) return
    const h = setInterval(() => setI((x) => (x + 1 < n ? x + 1 : (setPlaying(false), x))), 45)
    return () => clearInterval(h)
  }, [playing, n])

  const at = (ts: string | null) => (ts && d ? d.hours.findIndex((x) => x.ts === ts) : -1)
  const warnI = at(d?.warnedAt ?? null)
  const peakI = at(d?.peakAt ?? null)
  const lowI = d && n ? d.hours.reduce((b, x, k) => (x.score < d.hours[b].score ? k : b), 0) : -1
  const aqis = d ? d.hours.map((x) => x.aqiIn).filter((v): v is number => v != null) : []
  const stat = d ? {
    avg: Math.round(mean(d.hours.map((x) => x.score)) ?? 0),
    max: Math.max(...d.hours.map((x) => x.score)),
    aqi: aqis.length ? Math.round(mean(aqis)!) : null,
    cold: Math.round(Math.min(...d.hours.map((x) => x.windChillC))),
    dangerH: d.hours.filter((x) => x.level === 'danger').length,
    hazard: Object.entries(d.hours.reduce<Record<string, number>>((a, x) => ({ ...a, [x.top]: (a[x.top] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
  } : null
  const X = (k: number) => (n > 1 ? (k / (n - 1)) * W : 0)
  const Y = (score: number) => H - (Math.min(score, 100) / 100) * H
  const pct = (k: number) => `${(X(k) / W) * 100}%`
  const line = d ? d.hours.map((h, k) => `${k ? 'L' : 'M'}${X(k).toFixed(1)},${Y(h.score).toFixed(1)}`).join('') : ''
  const days = d ? d.hours.map((h, k) => [h, k] as const)
    .filter(([h]) => new Date(h.ts).toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }) === '00') : []
  const scrub = (e: PointerEvent<SVGSVGElement>) => {
    if (!svg.current || !n || (e.type === 'pointermove' && e.buttons !== 1)) return
    const r = svg.current.getBoundingClientRect()
    setPlaying(false)
    setI(Math.round(Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1) * (n - 1)))
  }
  const h = d?.hours[Math.min(i, n - 1)]
  const HazardIcon = HAZARD_ICON[h?.top ?? ''] ?? Thermometer
  const TopIcon = HAZARD_ICON[stat?.hazard ?? ''] ?? Thermometer
  const togglePlay = () => { if (i >= n - 1) setI(startAt(d)); setPlaying((p) => !p) }
  const still = reduce || playing ? { duration: 0 } : undefined

  return (
    <div className={s.page}>
      <header className={s.titleRow}>
        <h1 className={s.h1}>{t('title')}</h1>
        <InfoTip label={t('aboutPage')}><p>{t('lead')}</p><p>{t('limitation', { version: rq.data?.coreVersion ?? '' })}</p></InfoTip>
      </header>

      <QueryView q={evq} lines={2}>{() => (
        <div className={tm.pickers}>
          <Select label={t('event')} value={id} onValueChange={(v) => { setEventId(v); setDid('') }}
            options={(evq.data?.events ?? []).map((e) => ({ value: e.eventId, label: e.title }))} />
          {rq.data && (
            <Select label={t('district')} value={d?.districtId ?? ''} onValueChange={setDid}
              options={rq.data.districts.map((x) => ({ value: x.districtId, label: nameOf(x.districtId) }))} />
          )}
        </div>
      )}</QueryView>

      <QueryView q={{ isPending: !!id && rq.isPending, isError: rq.isError, refetch: rq.refetch }} lines={6}>{() => rq.data && d && h ? (
        <>
          <div className={tm.top}>

            <motion.section key={`${id}-${d.districtId}`} className={cx(s.card, tm.outcome, d.warnedAt ? tm.good : tm.none)} role="status"
              initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
              <div className={s.titleRow}>
                <CalendarDays {...icon} />
                <p className={s.small} style={{ flex: 1 }}>{rq.data.event.title} · {t('dates', { from: fmt(rq.data.event.from, lng, { dateStyle: 'medium' }), to: fmt(rq.data.event.to, lng, { dateStyle: 'medium' }) })}</p>
                <InfoTip label={t('aboutEvent')}>
                  <p>{rq.data.event.whatHappened}</p>
                  <p><a className={s.link} href={rq.data.event.sourceUrl} target="_blank" rel="noreferrer">{t('source')} <ExternalLink size={14} aria-hidden="true" /></a> · {rq.data.event.verified ? t('verified') : t('unverified')}</p>
                  <p>{t('outcomeHelp')}</p>
                </InfoTip>
              </div>
              {d.warnedAt && d.leadHours != null ? (
                <div className={tm.heroGrid}>
                  <div className={tm.heroCell}>
                    <Clock size={28} aria-hidden="true" className={tm.heroIcon} />
                    <div>
                      <p className={s.small}>{t('inPlace', { place: nameOf(d.districtId) })}</p>
                      <p className={tm.hero}><span className={s.big}><CountUp to={d.leadHours} /></span><span>{t('hoursEarly')}</span></p>
                    </div>
                  </div>
                  <div className={tm.heroCell}>
                    <BellRing size={24} aria-hidden="true" className={tm.warnIcon} />
                    <p className={tm.heroFact}><strong>{t('warnMark')}</strong>{fmt(d.warnedAt, lng)}</p>
                  </div>
                  <div className={tm.heroCell}>
                    <Mountain size={24} aria-hidden="true" className={tm.peakIcon} />
                    <p className={tm.heroFact}><strong>{t('peakMark')}</strong>{fmt(d.peakAt, lng)}<span>{t('scoreOf', { score: d.peakScore })}</span></p>
                  </div>
                </div>
              ) : (
                <>
                  <p className={s.h3}>{t('notWarned')}</p>
                  <p className={s.small}>{t('peak', { score: d.peakScore, time: fmt(d.peakAt, lng) })}</p>
                </>
              )}
            </motion.section>
          </div>

          <section className={cx(s.card, s.stack)} aria-labelledby="tm-chart">
            <div className={cx(s.row, s.between)}>
              <div className={s.titleRow}>
                <h2 id="tm-chart" className={s.h3}>{t('chartTitle', { place: nameOf(d.districtId) })}</h2>
                <InfoTip label={t('howToRead')}><p>{t('chartHelp')}</p></InfoTip>
              </div>
              <ul className={tm.legend} aria-label={t('legend')}>
                {BANDS.map(([lv]) => <li key={lv}><span className={cx(tm.swatch, tm[lv])} aria-hidden="true" />{t(lv)}</li>)}
              </ul>
            </div>

            <div className={tm.plot}>
              <div className={tm.chart}>
              <svg ref={svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={tm.svg} aria-hidden="true"
                onPointerDown={scrub} onPointerMove={scrub}>
                {BANDS.map(([lv, a, b]) => <rect key={lv} x={0} width={W} y={Y(b)} height={Y(a) - Y(b)} className={cx(tm.band, tm[lv])} />)}
                <path d={`${line}L${W},${H}L0,${H}Z`} className={tm.area} />
                <path d={line} className={tm.line} vectorEffect="non-scaling-stroke" />
                {warnI >= 0 && <line x1={X(warnI)} x2={X(warnI)} y1={0} y2={H} className={tm.warnLine} vectorEffect="non-scaling-stroke" />}
                {lowI >= 0 && <line x1={X(lowI)} x2={X(lowI)} y1={Y(d.hours[lowI].score)} y2={H} className={tm.lowLine} vectorEffect="non-scaling-stroke" />}
                {peakI >= 0 && <line x1={X(peakI)} x2={X(peakI)} y1={0} y2={H} className={tm.peakLine} vectorEffect="non-scaling-stroke" />}
                <line x1={X(i)} x2={X(i)} y1={0} y2={H} className={tm.head} vectorEffect="non-scaling-stroke" />
              </svg>
              <motion.span className={cx(tm.dot, tm[h.level])} aria-hidden="true" initial={false}
                animate={{ left: pct(i), top: `${(Y(h.score) / H) * 100}%` }}
                transition={still ?? { type: 'spring', stiffness: 400, damping: 34 }} />
              {warnI >= 0 && <span className={cx(tm.flag, tm.flagWarn)} style={{ left: pct(warnI) }}><BellRing size={14} aria-hidden="true" />{t('warnMark')}</span>}
              {peakI >= 0 && <span className={cx(tm.flag, tm.flagPeak, peakI > n / 2 && tm.flagLeft)} style={{ left: pct(peakI) }}><Mountain size={14} aria-hidden="true" />{t('highest', { time: fmt(d.peakAt, lng, { day: 'numeric', month: 'short', hour: 'numeric' }) })}</span>}
              {lowI >= 0 && <span className={cx(tm.flag, tm.flagLow, lowI > n / 2 && tm.flagLeft)} style={{ left: pct(lowI), top: `calc(${(Y(d.hours[lowI].score) / H) * 100}% - 32px)` }}><TrendingDown size={14} aria-hidden="true" />{t('lowest', { time: fmt(d.hours[lowI].ts, lng, { day: 'numeric', month: 'short', hour: 'numeric' }) })}</span>}
              </div>
              <div className={tm.days} aria-hidden="true">
                {days.map(([x, k], j) => <span key={x.ts} className={cx(j % 2 ? tm.odd : '', j % 4 ? tm.notFourth : '')} style={{ left: pct(k) }}>{fmt(x.ts, lng, { day: 'numeric', month: 'short' })}</span>)}
              </div>
            </div>

            <div className={tm.controls}>
              <Button onClick={togglePlay}>{playing ? <Pause {...icon} /> : <Play {...icon} />}{playing ? t('pause') : t('play')}</Button>
              <Button variant="secondary" onClick={() => { setPlaying(false); setI(startAt(d)) }}><RotateCcw {...icon} />{t('restart')}</Button>
              <label className={tm.range}>
                <span className={s.srOnly}>{t('timeline')}</span>
                <input type="range" min={0} max={n - 1} value={i} onChange={(e) => { setPlaying(false); setI(Number(e.target.value)) }}
                  aria-valuetext={fmt(h.ts, lng)} />
              </label>
            </div>
            <div className={s.row} style={{ gap: 'var(--gap-2)' }}>
              {warnI >= 0 && <Button variant="secondary" size="sm" onClick={() => { setPlaying(false); setI(warnI) }}><BellRing {...icon} />{t('goWarn')}</Button>}
              {peakI >= 0 && <Button variant="secondary" size="sm" onClick={() => { setPlaying(false); setI(peakI) }}><Mountain {...icon} />{t('goPeak')}</Button>}
            </div>
          </section>

          <section className={cx(s.card, s.stack)} aria-labelledby="tm-hour">
            <div className={cx(s.row, s.between)}>
              <h2 id="tm-hour" className={s.h3}>{t('atHour', { time: fmt(h.ts, lng) })}</h2>
              <StatusMark tone={h.level}>{t(h.level)}</StatusMark>
            </div>
            <div className={tm.meter} aria-hidden="true">
              <motion.span className={cx(tm.fill, tm[h.level])} initial={false} animate={{ width: `${Math.max(h.score, 2)}%` }} transition={still ?? { duration: 0.3 }} />
            </div>
            <dl className={tm.facts}>
              <div className={s.stat}><dt className={s.small}>{t('score')}</dt><dd className={cx(s.h3, s.num)}>{h.score}/100</dd></div>
              <div className={s.stat}><dt className={s.small}>{t('top')}</dt><dd className={s.h3} style={{ display: 'flex', gap: 'var(--gap-1)', alignItems: 'center' }}><HazardIcon {...icon} />{t(h.top)}</dd></div>
              <div className={s.stat}><dt className={s.small}>{t('aqi')}</dt><dd className={cx(s.h3, s.num)}>{h.aqiIn ?? '–'}</dd></div>
              <div className={s.stat}><dt className={s.small}>{t('chill')}</dt><dd className={cx(s.h3, s.num)}>{Math.round(h.windChillC)} °C</dd></div>
              <div className={s.stat}><dt className={s.small}>{t('vis')}</dt><dd className={cx(s.h3, s.num)}>{h.visibilityM == null ? '–' : `${(h.visibilityM / 1000).toFixed(1)} km`}</dd></div>
            </dl>
          </section>

          {stat && (
            <div className={tm.bottom}>
              <section className={cx(s.card, s.stack)} aria-labelledby="tm-ins">
                <h2 id="tm-ins" className={cx(s.h3, tm.secTitle)}><Lightbulb {...icon} />{t('insights')}</h2>
                <ul className={tm.ins}>
                  <li data-tone="danger"><TriangleAlert size={18} aria-hidden="true" /><span>{t('insDanger', { n: stat.dangerH, place: nameOf(d.districtId) })}</span></li>
                  {stat.hazard && <li data-tone="caution"><TopIcon size={18} aria-hidden="true" /><span>{t('insHazard', { hazard: t(stat.hazard) })}</span></li>}
                  {d.warnedAt && d.leadHours != null
                    ? <li data-tone="safe"><CircleCheck size={18} aria-hidden="true" /><span>{t('insLead', { n: d.leadHours })}</span></li>
                    : <li data-tone="high"><BellRing size={18} aria-hidden="true" /><span>{t('insMissed')}</span></li>}
                </ul>
              </section>
              <section className={cx(s.card, s.stack)} aria-labelledby="tm-snap">
                <h2 id="tm-snap" className={cx(s.h3, tm.secTitle)}><BarChart3 {...icon} />{t('snapshot')}</h2>
                <dl className={tm.snap}>
                  <div><dt className={s.small}>{t('avgScore')}</dt><dd><b className={s.num}>{stat.avg}</b><small>/100</small></dd><Spark xs={daily(d.hours, (x) => x.score, 'avg')} tone="var(--accent)" /></div>
                  <div><dt className={s.small}>{t('maxScore')}</dt><dd><b className={s.num}>{stat.max}</b><small>/100</small></dd><Spark xs={daily(d.hours, (x) => x.score, 'max')} tone="var(--status-danger)" /></div>
                  <div><dt className={s.small}>{t('avgAqi')}</dt><dd><b className={s.num}>{stat.aqi ?? '–'}</b></dd><Spark xs={daily(d.hours, (x) => x.aqiIn, 'avg')} tone="var(--accent)" /></div>
                  <div><dt className={s.small}>{t('lowTemp')}</dt><dd><b className={s.num}>{stat.cold} °C</b></dd><Spark xs={daily(d.hours, (x) => x.windChillC, 'min')} tone="var(--accent-strong)" /></div>
                </dl>
              </section>
            </div>
          )}
        </>
      ) : null}</QueryView>
    </div>
  )
}
