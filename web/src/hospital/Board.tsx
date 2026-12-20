import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Link } from 'react-router-dom'
import { api } from '../shared/api'
import { getSession } from '../shared/auth'
import { illness, useUpdates, type ShiftRow } from './Dashboard'

// Hospital staff home, ordered by what a shift needs first: capacity now, what is waiting,
// the week ahead, why, and the shift history. Query keys match the inner pages so the cache is shared.
type Cat = 'resp' | 'cardiac' | 'paeds'
type FPoint = { date: string; category: Cat; expected: number; capacityRatio?: number | null; drivers: string[] }
type Hospital = { hospitalId: string; name: string; isDemoData: boolean
  capacity: { bedsFree: number; icuFree: number; oxygenStatus: 'ok' | 'low' | 'critical'; lastShiftUpdate: string } | null }
type Sos = { sosId: string; ageBand: string; type: string; status: string; createdAt: string }
type Transfer = { transferId: string; fromName: string; need: string; urgency: string; ageBand: string; status: string; requestedAt: string }

const ALERT_AT = 0.85
const STALE_MS = 8 * 3600_000
const id = () => getSession()?.scopeId ?? ''

function useFmt() {
  const { i18n } = useTranslation()
  const lng = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  const rtf = new Intl.RelativeTimeFormat(lng, { numeric: 'auto' })
  return {
    time: (iso: string) => new Date(iso).toLocaleString(lng, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }),
    clock: (ms: number) => new Date(ms).toLocaleTimeString(lng, { hour: 'numeric', minute: '2-digit' }),
    day: (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(lng, { weekday: 'short', day: 'numeric' }),
    ago: (iso: string) => {
      const m = Math.round((new Date(iso).getTime() - Date.now()) / 60000)
      return Math.abs(m) < 60 ? rtf.format(m, 'minute') : Math.abs(m) < 1440 ? rtf.format(Math.round(m / 60), 'hour') : rtf.format(Math.round(m / 1440), 'day')
    },
  }
}

function QueryState({ q }: { q: { isLoading: boolean; isError: boolean; refetch: () => unknown } }) {
  const { t } = useTranslation('hospital')
  if (q.isLoading) return <p role="status" className="wf-body wf-muted wf-small">{t('loading')}</p>
  if (q.isError) return <p role="alert" className="wf-body">{t('error')} <button type="button" className="wf-link" onClick={() => q.refetch()}>{t('retry')}</button></p>
  return null
}

/** "3 more than last shift": a change always says what it compares to. */
function vsLast(t: TFunction<'hospital'>, now?: number, prev?: number) {
  if (now == null || prev == null) return t('kpi_noCompare')
  const d = now - prev
  return d === 0 ? t('b_same') : t(d > 0 ? 'b_more' : 'b_fewer', { n: Math.abs(d) })
}

function CapacityBoard({ rows, openSos }: { rows: ShiftRow[]; openSos?: number }) {
  const { t } = useTranslation('hospital')
  const [prev, now] = rows.length >= 2 ? rows.slice(-2) : [undefined, rows.at(-1)]
  const free = (r?: ShiftRow) => (r ? Object.values(r.beds).reduce((s, b) => s + b.free, 0) : undefined)
  return (
    <dl className="wf-board" aria-label={t('b_now')} style={{ margin: 0 }}>
      <div>
        <dt>{t('b_beds')}</dt>
        <dd><span className="wf-fig">{free(now) ?? '–'}</span><span className="wf-note">{vsLast(t, free(now), free(prev))}</span></dd>
      </div>
      <div>
        <dt>{t('b_icu')}</dt>
        <dd><span className="wf-fig">{now?.icu.free ?? '–'}</span><span className="wf-note">{now ? t('b_vent', { count: now.icu.ventilatorsFree }) : ''}</span></dd>
      </div>
      <div>
        <dt>{t('oxygen')}</dt>
        <dd><span className="wf-fig" data-quiet={now?.oxygen.status === 'ok' || undefined}>{now ? t(now.oxygen.status) : '–'}</span><span className="wf-note">{now ? t('b_cyl', { count: now.oxygen.cylindersFull }) : ''}</span></dd>
      </div>
      <div>
        <dt>{t('openSos')}</dt>
        <dd><span className="wf-fig" data-quiet={!openSos || undefined}>{openSos ?? '–'}</span><span className="wf-note">{openSos ? <Link to="sos" className="wf-link" style={{ color: 'inherit' }}>{t('b_openInbox')}</Link> : t('b_noneOpen')}</span></dd>
      </div>
    </dl>
  )
}

/** The one main chart: per day, the fullest ward's expected bed use, on an honest 0-100% scale. */
function LoadChart() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const q = useQuery({ queryKey: ['forecast', id()], queryFn: () => api<{ series: FPoint[] }>(`/forecast/hospitals/${id()}?days=7`) })
  const byDay = new Map<string, FPoint>()
  for (const p of q.data?.series ?? []) if (p.capacityRatio != null && (byDay.get(p.date)?.capacityRatio ?? -1) < p.capacityRatio) byDay.set(p.date, p)
  const days = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))
  const peak = days.reduce<FPoint | null>((a, b) => (!a || b.capacityRatio! > a.capacityRatio! ? b : a), null)
  const over = days.filter((d) => d.capacityRatio! >= ALERT_AT).length
  const top = Math.max(1, ...days.map((d) => d.capacityRatio!))
  const pct = (r: number) => Math.round(r * 100)
  return (
    <section className="wf-panel" aria-labelledby="load-h">
      <header>
        <h2 id="load-h">{t('b_load')}</h2>
        <span className="wf-small wf-muted">{t('b_loadHelp')}</span>
      </header>
      <QueryState q={q} />
      {q.isSuccess && !days.length && <p className="wf-body">{t('noForecast')}</p>}
      {peak && (
        <div className="wf-body">
          <p style={{ margin: '0 0 12px' }}>
            <strong style={{ fontWeight: 800 }}>{t('b_loadPeak', { day: fmt.day(peak.date), pct: pct(peak.capacityRatio!), cat: t(`sc_${peak.category}`) })}</strong>
            <span className="wf-muted"> · {over ? t('b_loadOver', { count: over }) : t('b_loadUnder')}</span>
          </p>
          {/* Bars on an honest 0-100% scale; the value sits inside the plot above each bar, the alert line spans them */}
          <div className="wf-chart" aria-hidden="true">
            <span className="cap" style={{ bottom: `calc(var(--wf-chart-h) * 0.88)` }}><span>{t('b_full')}</span></span>
            <span className="alert" style={{ bottom: `calc(var(--wf-chart-h) * ${(ALERT_AT / top) * 0.88})` }} />
            {days.map((d) => (
              <div key={d.date}>
                <span className="bar" data-peak={d === peak ? '' : undefined} data-over={d.capacityRatio! >= ALERT_AT ? '' : undefined}
                  style={{ blockSize: `${(d.capacityRatio! / top) * 88}%` }}><span className="val">{pct(d.capacityRatio!)}%</span></span>
              </div>
            ))}
          </div>
          <div className="wf-days" aria-hidden="true">{days.map((d) => <span key={d.date}>{fmt.day(d.date)}</span>)}</div>
          <p className="wf-legend wf-small wf-muted">
            <span><span className="wf-key wf-key--line" aria-hidden="true" />{t('b_alertLine')}</span>
            <span><span className="wf-key" aria-hidden="true" style={{ background: 'var(--wf-accent)' }} />{t('b_keyPeak')}</span>
            {over > 0 && <span><span className="wf-key" aria-hidden="true" style={{ background: 'var(--wf-amber)' }} />{t('b_keyOver')}</span>}
          </p>
          <table className="sr-only">
            <caption>{t('b_load')}</caption>
            <tbody>{days.map((d) => <tr key={d.date}><th scope="row">{fmt.day(d.date)}</th><td>{pct(d.capacityRatio!)}% {t(`sc_${d.category}`)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/** Everything that needs a person: open SOS and incoming transfer requests, newest first. */
function Queue({ sos, sosQ }: { sos: Sos[]; sosQ: { isLoading: boolean; isError: boolean; refetch: () => unknown; dataUpdatedAt: number } }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const tq = useQuery({ queryKey: ['transfers', id(), 'incoming'], refetchInterval: 10_000,
    queryFn: () => api<{ items: Transfer[] }>(`/hospitals/${id()}/transfers?direction=incoming`) })
  const items = [
    ...sos.map((s) => ({ key: s.sosId, at: s.createdAt, to: 'sos', tag: 'SOS', urgent: s.status === 'escalated',
      title: t(`type_${s.type}`, { defaultValue: s.type }), meta: t('age', { band: s.ageBand }) })),
    ...(tq.data?.items ?? []).filter((x) => x.status === 'requested').map((x) => ({ key: x.transferId, at: x.requestedAt, to: 'transfers',
      tag: t('b_transferTag'), urgent: x.urgency === 'critical', title: t('trFrom', { name: x.fromName }), meta: t(`need_${x.need}`, { defaultValue: x.need }) })),
  ].sort((a, b) => b.at.localeCompare(a.at))
  return (
    <section className="wf-panel" aria-labelledby="queue-h">
      <header>
        <h2 id="queue-h" className="wf-row" style={{ gap: 8 }}>
          <span className="wf-dot" data-blink key={items.length} aria-hidden="true" />{t('b_queue')}
        </h2>
        {sosQ.dataUpdatedAt > 0 && <span className="wf-small wf-muted">{t('b_checked', { time: fmt.clock(sosQ.dataUpdatedAt) })}</span>}
      </header>
      <QueryState q={sosQ} />
      {!sosQ.isLoading && !sosQ.isError && !items.length && <p className="wf-body wf-muted" style={{ margin: 0 }}>{t('b_queueEmpty')}</p>}
      {items.length > 0 && (
        <ul className="wf-list">
          {items.slice(0, 6).map((x) => (
            <li key={x.key}>
              <Link to={x.to} className="wf-rowlink">
                <span className="wf-row wf-between"><span className={`wf-tag${x.urgent ? ' wf-tag--bad' : ''}`}>{x.tag}</span><span className="wf-small wf-muted">{fmt.ago(x.at)}</span></span>
                <span style={{ fontWeight: 500 }}>{x.title}</span><span className="wf-small wf-muted">{x.meta}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Admissions() {
  const { t } = useTranslation('hospital')
  const q = useQuery({ queryKey: ['forecast', id()], queryFn: () => api<{ series: FPoint[] }>(`/forecast/hospitals/${id()}?days=7`) })
  const rows = illness(q.data?.series ?? [])
  const max = Math.max(1, ...rows.map((r) => r.total))
  return (
    <section className="wf-panel" aria-labelledby="adm-h">
      <header><h2 id="adm-h">{t('b_admissions')}</h2><span className="wf-small wf-muted">{t('badge_estimated')}</span></header>
      <QueryState q={q} />
      {rows.length > 0 && (
        <ul className="wf-list">
          {rows.map((r) => (
            <li key={r.c} className="wf-body" style={{ display: 'grid', gap: 6 }}>
              <div className="wf-row wf-between">
                <span style={{ fontWeight: 500 }}>{t(`sc_${r.c}`)}</span>
                <span style={{ fontWeight: 800, fontSize: '1.25rem' }}>{r.total}</span>
              </div>
              <span aria-hidden="true" style={{ display: 'block', blockSize: 6, inlineSize: `${(r.total / max) * 100}%`, background: 'var(--wf-ink)' }} />
              <div className="wf-row wf-between wf-small wf-muted">
                <span>{r.drivers.length ? r.drivers.map((d) => t(`drv_${d}`)).join(', ') : t('drv_none')}</span>
                <span>{r.pct == null || r.pct === 0 ? t('b_riseSame') : t(r.pct > 0 ? 'b_riseUp' : 'b_riseDown', { n: Math.abs(r.pct) })}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Drivers() {
  const { t } = useTranslation('hospital')
  const district = id().slice(0, 6)
  const tq = useQuery({ queryKey: ['trend', district, 30], queryFn: () => api<{ points: { kind: string; aqiIn: number | null }[] }>(`/districts/${district}/trend?days=30`) })
  const cq = useQuery({ queryKey: ['catchment', id()], queryFn: () => api<{ radiusKm: number; total: { dangerTonight: number | '<5' } }>(`/hospitals/${id()}/catchment`) })
  const obs = (tq.data?.points ?? []).filter((p) => p.kind === 'observed' && p.aqiIn != null)
  const aqi = obs.at(-1)?.aqiIn ?? null, week = obs.at(-8)?.aqiIn ?? null
  const row = (label: string, value: React.ReactNode, note: React.ReactNode, to: string, link: string) => (
    <li className="wf-body" style={{ display: 'grid', gap: 4 }}>
      <span className="wf-small wf-muted">{label}</span>
      <span style={{ fontWeight: 800, fontSize: '1.5rem', lineHeight: 1.1 }}>{value}</span>
      <span className="wf-small">{note} <Link to={to} className="wf-link">{link}</Link></span>
    </li>
  )
  return (
    <section className="wf-panel" aria-labelledby="drv-h">
      <header><h2 id="drv-h">{t('b_drivers')}</h2><span className="wf-small wf-muted">{t('badge_modelled')}</span></header>
      <ul className="wf-list">
        {row(t('kpi_aqi'), aqi ?? '–', aqi != null && week != null ? (aqi === week ? t('b_aqiSame') : t(aqi > week ? 'b_aqiUp' : 'b_aqiDown', { n: Math.abs(aqi - week) })) : '', '/timemachine', t('b_lastWinter'))}
        {row(t('ca_danger'), cq.data?.total.dangerTonight ?? '–', cq.data ? t('b_withinKm', { km: cq.data.radiusKm }) : '', 'nearby', t('nearbyTitle'))}
      </ul>
    </section>
  )
}

function ShiftLog({ rows, demo }: { rows: ShiftRow[]; demo: boolean }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const recent = [...rows].reverse().slice(0, 8)
  return (
    <section className="wf-panel" aria-labelledby="log-h">
      <header><h2 id="log-h">{t('b_log')}</h2>{(demo || rows.some((r) => r.isSynthetic)) && <span className="wf-tag">{t('demo')}</span>}</header>
      {!rows.length && <p className="wf-body">{t('inf_empty')} <Link to="update" className="wf-link">{t('shiftUpdate')}</Link></p>}
      {rows.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table className="wf-table">
            <thead><tr><th scope="col">{t('shift')}</th><th scope="col" className="wf-num">{t('inf_general')}</th><th scope="col" className="wf-num">{t('inf_icu')}</th><th scope="col" className="wf-num wf-wide">{t('ventilatorsFree')}</th><th scope="col">{t('oxygen')}</th><th scope="col" className="wf-num wf-wide">{t('cylindersFull')}</th></tr></thead>
            <tbody>
              {recent.map((r) => (
                <tr key={r.ts}>
                  <td>{fmt.time(r.ts)} <span className="wf-muted">{t(`shift_${r.shift}`)}</span></td>
                  <td className="wf-num">{r.beds.general?.free ?? '–'}</td>
                  <td className="wf-num">{r.icu.free}</td>
                  <td className="wf-num wf-wide">{r.icu.ventilatorsFree}</td>
                  <td>{r.oxygen.status === 'ok' ? t('ok') : <span className="wf-tag wf-tag--bad">{t(r.oxygen.status)}</span>}</td>
                  <td className="wf-num wf-wide">{r.oxygen.cylindersFull}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default function Board() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const district = id().slice(0, 6)
  const hq = useQuery({ queryKey: ['hospitals', district], queryFn: () => api<{ hospitals: Hospital[] }>(`/hospitals?districtId=${district}`) })
  const sq = useQuery({ queryKey: ['sosInbox', id()], refetchInterval: 10_000, queryFn: () => api<{ items: Sos[] }>(`/hospitals/${id()}/sos`) })
  const uq = useUpdates()
  const h = hq.data?.hospitals.find((x) => x.hospitalId === id())
  const c = h?.capacity
  const stale = !!c && Date.now() - new Date(c.lastShiftUpdate).getTime() > STALE_MS
  const open = (sq.data?.items ?? []).filter((s) => s.status === 'sent' || s.status === 'routed' || s.status === 'escalated')
  const demo = !!h?.isDemoData
  const nav: [string, string, number?][] = [['sos', t('sosInbox'), open.length || undefined], ['transfers', t('transfers')], ['ambulances', t('ambulances')], ['nearby', t('nearbyTitle')]]

  return (
    <div className="wf-page">
      <header className="wf-row wf-between" style={{ alignItems: 'flex-end', gap: 16 }}>
        <div style={{ display: 'grid', gap: 8, minInlineSize: 0 }}>
          <h1>{h?.name ?? (hq.isLoading ? t('loading') : id())}</h1>
          <p className="wf-row wf-small" style={{ margin: 0, gap: 8 }}>
            {c && <span className={`wf-dot${stale ? ' wf-dot--stale' : ''}`} aria-hidden="true" />}
            <span>{c ? t('b_updated', { ago: fmt.ago(c.lastShiftUpdate), time: fmt.time(c.lastShiftUpdate) }) : hq.isSuccess ? t('never') : ''}</span>
            <span className="wf-muted">· {id()}</span>
            {demo && <span className="wf-tag">{t('demo')}</span>}
          </p>
        </div>
        <Link to="update" className="wf-btn wf-btn--primary">{t('shiftUpdate')}</Link>
      </header>

      {hq.isSuccess && h && !c && (
        <div className="wf-notice" role="status"><span>{t('setupNeeded')}</span><Link to="setup" className="wf-btn" style={{ borderColor: 'currentColor', color: 'inherit' }}>{t('setupStart')}</Link></div>
      )}
      {stale && (
        <div className="wf-notice" role="status"><span>{t('b_stale')}</span><Link to="update" className="wf-btn" style={{ borderColor: 'currentColor', color: 'inherit' }}>{t('b_updateNow')}</Link></div>
      )}
      <QueryState q={hq} />

      <nav className="wf-cells" aria-label={t('sections')}>
        <a href="#top" aria-current="page">{t('tab_overview')}</a>
        {nav.map(([to, label, n]) => (
          <Link key={to} to={to}>{label}{n ? <span className="wf-count">{n}</span> : null}</Link>
        ))}
      </nav>

      <CapacityBoard rows={uq.data?.items ?? []} openSos={sq.data ? open.length : undefined} />

      <div className="wf-split">
        <div className="wf-stack"><LoadChart /><ShiftLog rows={uq.data?.items ?? []} demo={demo} /></div>
        <div className="wf-stack"><Queue sos={open} sosQ={sq} /><Drivers /><Admissions /></div>
      </div>
    </div>
  )
}
