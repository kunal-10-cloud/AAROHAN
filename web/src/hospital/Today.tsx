import { useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Activity, AlertTriangle, ArrowLeftRight, ArrowRight, BedDouble, ClipboardList, Plus, TrendingDown, TrendingUp, UserPlus, Wind } from 'lucide-react'
import { api } from '../shared/api'
import {
  ALERT_AT, Chip, DataBadge, Empty, Head, NEED_ICON, Panel, QueryState, STALE_MS, Wait, districtOf, hid, isOpenSos, oxTone, useFmt, useForecast,
  useHospital, useSos, useTransfers, useUpdates, type Cat, type Hospital, type FPoint, type ShiftRow, type Tone,
} from './ui'
import { useAckSos } from './Queues'
import HospMap from './HospMap'
import { aqiBand } from './Overview'
import './overview.css'

const DRIVERS = [['air', /air|aqi|pollution/i], ['cold', /cold/i], ['flu', /flu/i]] as const
const driverKeys = (ds: string[]) => DRIVERS.filter(([, re]) => ds.some((d) => re.test(d))).map(([k]) => k)

/** Per category: total expected over 7 days, first→last day change, drivers. Categories with no beds of that kind are hidden. */
export function illness(series: FPoint[]) {
  const has = (c: Cat) => series.some((p) => p.category === c && p.capacityRatio != null)
  return (['resp', 'cardiac', 'paeds'] as Cat[]).filter((c) => has(c) || !series.some((p) => p.capacityRatio != null)).map((c) => {
    const xs = series.filter((p) => p.category === c).sort((a, b) => a.date.localeCompare(b.date))
    const first = xs[0]?.expected ?? 0, last = xs.at(-1)?.expected ?? 0
    return { c, total: Math.round(xs.reduce((s, p) => s + p.expected, 0)), pct: first ? Math.round(((last - first) / first) * 100) : null, drivers: driverKeys(xs.flatMap((p) => p.drivers)) }
  })
}

type Alert = { key: string; tag: string; tone: Tone; title: string; meta: ReactNode; action: ReactNode; open?: string }

/** Things that need a person now: open SOS, and capacity problems in the latest shift or the forecast. */
function CriticalAlerts({ now, firstOver }: { now?: ShiftRow; firstOver?: FPoint }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const sq = useSos()
  const ack = useAckSos()
  const sos: Alert[] = (sq.data?.items ?? []).filter(isOpenSos)
    .sort((a, b) => (a.status === 'escalated' ? 0 : 1) - (b.status === 'escalated' ? 0 : 1) || a.createdAt.localeCompare(b.createdAt))
    .map((x) => ({
      key: x.sosId, tag: 'SOS', tone: 'crit', title: t(`type_${x.type}`, { defaultValue: x.type }), open: `/hospital/sos?id=${x.sosId}`,
      meta: <>{t('age', { band: x.ageBand })} · <Wait iso={x.createdAt} /></>,
      action: <button type="button" className="hx-btn hx-btn--crit" disabled={ack.isPending && ack.variables?.id === x.sosId} onClick={() => ack.mutate({ id: x.sosId })}>{t('ack')}</button>,
    }))
  const cap: Alert[] = []
  if (now && now.oxygen.status !== 'ok') cap.push({ key: 'ox', tag: 'O₂', tone: now.oxygen.status === 'critical' ? 'crit' : 'warn', title: t('x.oxAlert', { status: t(now.oxygen.status).toLowerCase() }),
    meta: t('b_cyl', { count: now.oxygen.cylindersFull }), action: <Link to="/hospital/update/oxygen" className="hx-btn">{t('b_updateNow')}</Link> })
  if (now && now.icu.free === 0) cap.push({ key: 'icu', tag: 'ICU', tone: 'crit', title: t('x.icuNone'), meta: t('b_vent', { count: now.icu.ventilatorsFree }),
    action: <Link to="/hospital/transfers/new?need=icu" className="hx-btn">{t('x.newTransfer')}</Link> })
  if (firstOver) cap.push({ key: 'fc', tag: t('x.tagBeds'), tone: 'warn', title: t('x.crosses', { day: fmt.day(firstOver.date), date: fmt.date(firstOver.date) }),
    meta: t(`sc_${firstOver.category}`), action: <a href="#fc-h" className="hx-btn hx-btn--ghost">{t('x.seeForecast')}</a> })
  const items = [...sos, ...cap]
  return (
    <Panel id="al-h" title={t('x.critical')} icon={<AlertTriangle size={18} aria-hidden style={{ color: items.length ? 'var(--hx-crit)' : 'var(--hx-text-2)' }} />}
      meta={items.length ? <span className="hx-tally" data-tone="crit">{items.length}</span> : undefined}>
      {sq.isLoading && <QueryState q={sq} rows={2} />}
      {!sq.isLoading && !items.length && <Empty title={t('x.noAlerts')} body={t('x.allClearBody')} />}
      {items.length > 0 && (
        <ul className="hx-alerts">
          {items.map((x) => (
            <li key={x.key} className="hx-alert" data-tone={x.tone}>
              <span className="hx-tagicon" data-tone={x.tone}>{x.tag}</span>
              {x.open ? <Link to={x.open} className="hx-alert-main"><b>{x.title}</b><span>{x.meta}</span></Link>
                : <span className="hx-alert-main"><b>{x.title}</b><span>{x.meta}</span></span>}
              <span className="hx-alert-act">{x.action}</span>
            </li>
          ))}
        </ul>
      )}
      {ack.isError && <p role="alert" className="hx-err hx-pad"><AlertTriangle size={14} aria-hidden />{t('ackFailed')}</p>}
    </Panel>
  )
}

/** Incoming transfer requests: review in full, or accept in one tap. */
function PendingApprovals() {
  const { t } = useTranslation('hospital')
  const qc = useQueryClient()
  const tq = useTransfers('incoming')
  const accept = useMutation({
    mutationFn: (id: string) => api(`/transfers/${id}/accept`, { method: 'POST', body: '{}' }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['transfers'] }),
  })
  const items = (tq.data?.items ?? []).filter((x) => x.status === 'requested')
    .sort((a, b) => (a.urgency === 'critical' ? 0 : 1) - (b.urgency === 'critical' ? 0 : 1) || a.requestedAt.localeCompare(b.requestedAt))
  return (
    <Panel id="ap-h" title={t('x.approvals')} icon={<ArrowLeftRight size={18} aria-hidden style={{ color: 'var(--hx-text-2)' }} />}
      meta={items.length ? <span className="hx-tally">{items.length}</span> : undefined}>
      {tq.isLoading && <QueryState q={tq} rows={2} />}
      {!tq.isLoading && !items.length && <Empty title={t('x.noApprovals')} body={t('x.noApprovalsBody')} />}
      {items.length > 0 && (
        <ul className="hx-alerts">
          {items.map((x) => {
            const I = NEED_ICON[x.need]
            return (
              <li key={x.transferId} className="hx-approval">
                <span className="hx-avatar"><I size={18} aria-hidden /></span>
                <span className="hx-alert-main"><b>{x.fromName}</b><span>{t(`need_${x.need}`)} · {t('age', { band: x.ageBand })} · <Wait iso={x.requestedAt} /></span></span>
                {x.urgency === 'critical' && <Chip tone="crit">{t('urg_critical')}</Chip>}
                <span className="hx-approval-act">
                  <Link to={`/hospital/transfers?id=${x.transferId}`} className="hx-btn hx-btn--soft">{t('x.review')}</Link>
                  <button type="button" className="hx-btn hx-btn--primary" disabled={accept.isPending && accept.variables === x.transferId} onClick={() => accept.mutate(x.transferId)}>{t('accept')}</button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {accept.isError && <p role="alert" className="hx-err hx-pad"><AlertTriangle size={14} aria-hidden />{t('x.acceptFailed')}</p>}
    </Panel>
  )
}

function Trend({ a, b, goodUp = true }: { a?: number; b?: number; goodUp?: boolean }) {
  const { t } = useTranslation('hospital')
  if (a == null || b == null) return <span className="hx-trend">{t('kpi_noCompare')}</span>
  if (a === b) return <span className="hx-trend">{t('b_same')}</span>
  const up = a > b
  const I = up ? TrendingUp : TrendingDown
  return <span className="hx-trend"><b data-good={up === goodUp}><I size={15} aria-hidden />{t(up ? 'x.nMore' : 'x.nFewer', { n: Math.abs(a - b) })}</b> {t('x.vsLast')}</span>
}

function Cards({ rows, loading, daily }: { rows: ShiftRow[]; loading: boolean; daily: { date: string; total: number }[] }) {
  const { t } = useTranslation('hospital')
  const [prev, now] = rows.length >= 2 ? rows.slice(-2) : [undefined, rows.at(-1)]
  const bed = (r: ShiftRow | undefined, c: string) => r?.beds[c]?.free
  const g = now?.beds.general, gTotal = g ? g.free + g.occupied : 0
  const week = Math.round(daily.reduce((s, d) => s + d.total, 0))
  const first = daily[0]?.total, last = daily.at(-1)?.total
  const pct = first && last ? Math.round(((last - first) / first) * 100) : null
  const card = (icon: typeof BedDouble, label: string, fig: ReactNode, foot: ReactNode, tone?: Tone) => {
    const I = icon
    return <div className="hx-card" data-tone={tone}><dt><I size={17} aria-hidden />{label}</dt><dd><span className="hx-fig">{loading ? '…' : fig}</span>{foot}</dd></div>
  }
  return (
    <dl className="hx-cards" aria-label={t('b_now')}>
      {card(BedDouble, t('b_beds'), bed(now, 'general') ?? '–', <>{gTotal > 0 && <span className="hx-trend">{t('ov.ofTotal', { n: gTotal })}</span>}<Trend a={bed(now, 'general')} b={bed(prev, 'general')} /></>)}
      {card(Activity, t('b_icu'), now?.icu.free ?? '–', <span className="hx-trend">{now ? t('b_vent', { count: now.icu.ventilatorsFree }) : ''}</span>, now?.icu.free === 0 ? 'crit' : undefined)}
      {card(Wind, t('oxygen'), now ? <Chip tone={oxTone(now.oxygen.status)}>{t(now.oxygen.status)}</Chip> : '–', <Trend a={now?.oxygen.cylindersFull} b={prev?.oxygen.cylindersFull} />)}
      {card(UserPlus, t('x.admissions'), daily.length ? week : '–',
        <span className="hx-trend">{pct == null ? '' : pct === 0 ? t('b_riseSame') : <><b data-good={pct < 0}>{pct > 0 ? <TrendingUp size={15} aria-hidden /> : <TrendingDown size={15} aria-hidden />}{Math.abs(pct)}%</b> {t('x.byDay7')}</>}</span>)}
    </dl>
  )
}

/** Smooth path through points (Catmull-Rom as cubic Béziers), so the line reads as a trend, not a zigzag. */
function smooth(pts: [number, number][]) {
  return pts.reduce((d, p, i) => {
    if (!i) return `M${p[0]},${p[1]}`
    const p0 = pts[i - 2] ?? pts[i - 1], p1 = pts[i - 1], p2 = p, p3 = pts[i + 1] ?? p
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    return `${d} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`
  }, '')
}

/** The fullest ward each day for the next 7 days, as an area chart against the 85% and 100% lines. */
function BedLoad({ days, q }: { days: FPoint[]; q: ReturnType<typeof useForecast> }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const [hover, setHover] = useState<number | null>(null)
  const firstOver = days.find((d) => d.capacityRatio! >= ALERT_AT)
  const peakI = days.reduce((m, d, i) => (d.capacityRatio! > days[m].capacityRatio! ? i : m), 0)
  const peak = days[peakI]
  const top = Math.max(1.1, ...days.map((d) => d.capacityRatio!)) * 1.08
  const pct = (r: number) => Math.round(r * 100)
  const X = (i: number) => (days.length < 2 ? 50 : (i / (days.length - 1)) * 100), Y = (r: number) => (1 - r / top) * 100
  const pts = days.map((d, i) => [X(i), Y(d.capacityRatio!)] as [number, number])
  const line = smooth(pts)
  const sel = hover ?? peakI
  const ticks = [0, .25, .5, .75, 1].filter((v) => v <= top)
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setHover(Math.max(0, Math.min(days.length - 1, Math.round(((e.clientX - r.left) / r.width) * (days.length - 1)))))
  }
  return (
    <Panel id="fc-h" title={t('x.forecast')} meta={<DataBadge kind="modelled" />}>
      <QueryState q={q} rows={2} />
      {q.isSuccess && !days.length && <p className="hx-pad hx-muted">{t('noForecast')}</p>}
      {peak && (
        <div className="hx-pad" style={{ display: 'grid', gap: 10 }}>
          <p>{firstOver ? <strong>{t('x.crosses', { day: fmt.day(firstOver.date), date: fmt.date(firstOver.date) })}</strong> : <strong>{t('x.under')}</strong>}{' '}
            <span className="hx-muted">{t('x.peakAt', { pct: pct(peak.capacityRatio!), cat: t(`sc_${peak.category}`), day: fmt.day(peak.date) })}</span></p>
          <div className="hx-area">
            <div className="hx-yaxis" aria-hidden>{ticks.map((v) => <span key={v} style={{ top: `${Y(v)}%` }}>{pct(v)}%</span>)}</div>
            <div className="hx-plot" tabIndex={0} role="group" aria-label={t('x.forecast')}
              onPointerMove={pick} onPointerLeave={() => setHover(null)}
              onKeyDown={(e) => { const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (k) { e.preventDefault(); setHover(Math.max(0, Math.min(days.length - 1, sel + k))) } }}>
              {ticks.map((v) => <i key={v} className="hx-grid-line" style={{ top: `${Y(v)}%` }} />)}
              <i className="hx-ref" data-tone="warn" style={{ top: `${Y(ALERT_AT)}%` }}><span>85%</span></i>
              <i className="hx-ref" data-tone="crit" style={{ top: `${Y(1)}%` }}><span>100%</span></i>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                <defs><linearGradient id="hx-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--hx-accent)" stopOpacity=".28" /><stop offset="1" stopColor="var(--hx-accent)" stopOpacity="0" /></linearGradient></defs>
                <path d={`${line} L100,100 L0,100 Z`} fill="url(#hx-fill)" />
                <path d={line} fill="none" stroke="var(--hx-accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              </svg>
              <i className="hx-cursor" style={{ left: `${X(sel)}%` }} />
              <i className="hx-point" data-tone={days[sel].capacityRatio! >= 1 ? 'crit' : days[sel].capacityRatio! >= ALERT_AT ? 'warn' : undefined} style={{ left: `${X(sel)}%`, top: `${Y(days[sel].capacityRatio!)}%` }} />
              <div className="hx-tip" style={{ left: `${X(sel)}%`, top: `${Y(days[sel].capacityRatio!)}%` }} data-edge={sel === 0 ? 'start' : sel === days.length - 1 ? 'end' : undefined}
                data-below={Y(days[sel].capacityRatio!) < 40 || undefined}>
                <span>{fmt.day(days[sel].date)} {fmt.date(days[sel].date)}</span><b>{pct(days[sel].capacityRatio!)}%</b> <span>{t(`sc_${days[sel].category}`)}</span>
              </div>
            </div>
            <div className="hx-xaxis" aria-hidden>{days.map((d, i) => <span key={d.date} data-on={i === sel || undefined}>{fmt.day(d.date)}</span>)}</div>
          </div>
          <table className="hx-sr"><caption>{t('x.forecast')}</caption>
            <tbody>{days.map((d) => <tr key={d.date}><th scope="row">{fmt.date(d.date)}</th><td>{pct(d.capacityRatio!)}% {t(`sc_${d.category}`)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

/** Expected admissions per day as pill bars; the busiest day is marked, hover any day for the split by illness. */
function DailyAdmissions({ daily, q }: { daily: { date: string; total: number; by: Partial<Record<Cat, number>> }[]; q: ReturnType<typeof useForecast> }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...daily.map((d) => d.total))
  const busiest = daily.reduce((m, d, i) => (d.total > daily[m].total ? i : m), 0)
  const sel = hover ?? busiest
  return (
    <Panel id="adm-h" title={t('x.perDay')} meta={<DataBadge kind="estimated" />}>
      <QueryState q={q} rows={2} />
      {daily.length > 0 && (
        <div className="hx-pad">
          <p className="hx-pillsum" aria-live="polite">
            <span><strong>{fmt.day(daily[sel].date)} {fmt.date(daily[sel].date)}</strong>{sel === busiest && hover == null ? ` · ${t('x.busiest')}` : ''}<br /><b>{Math.round(daily[sel].total)}</b></span>
            {(Object.entries(daily[sel].by) as [Cat, number][]).map(([c, n]) => <span key={c}>{t(`sc_${c}`)} <strong>{Math.round(n)}</strong></span>)}
          </p>
          <div className="hx-pills" onPointerLeave={() => setHover(null)}>
            {daily.map((d, i) => (
              <button type="button" key={d.date} className="hx-pill" data-on={i === sel || undefined} onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                aria-label={`${fmt.day(d.date)} ${fmt.date(d.date)}: ${Math.round(d.total)}`}>
                <span className="hx-pill-track"><span style={{ blockSize: `${(d.total / max) * 100}%` }} /></span>
                <span className="hx-pill-day">{fmt.day(d.date)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Panel>
  )
}

function Outside() {
  const { t } = useTranslation('hospital')
  const d = districtOf()
  const tq = useQuery({ queryKey: ['trend', d, 30], queryFn: () => api<{ points: { kind: string; aqiIn: number | null }[] }>(`/districts/${d}/trend?days=30`) })
  const cq = useQuery({ queryKey: ['catchment', hid()], queryFn: () => api<{ radiusKm: number; total: { dangerTonight: number | '<5' } }>(`/hospitals/${hid()}/catchment`) })
  const obs = (tq.data?.points ?? []).filter((p) => p.kind === 'observed' && p.aqiIn != null)
  const aqi = obs.at(-1)?.aqiIn ?? null, week = obs.at(-8)?.aqiIn ?? null
  const hq = useHospital()
  const me = hq.data?.hospitals.find((h) => h.hospitalId === hid()) as (Hospital & { lat?: number; lon?: number }) | undefined
  const others = hq.data?.hospitals as (Hospital & { lat: number; lon: number })[] | undefined
  const pins = useMemo(() => (others ?? []).map((h) => ({ id: h.hospitalId, name: h.name, lat: h.lat, lon: h.lon, status: h.capacity?.oxygenStatus ?? ('none' as const), me: h.hospitalId === hid() })), [others])
  return (
    <Panel id="out-h" title={t('x.outside')} meta={<DataBadge kind="modelled" />}>
      <div className="hx-outside">
      <dl style={{ display: 'grid' }}>
        <div className="hx-kpi" style={{ borderInlineEnd: 0 }}>
          <dt>{t('kpi_aqi')}</dt>
          <dd><span className="hx-figrow"><span className="hx-fig" style={{ fontSize: '1.75rem' }}>{aqi ?? <span className="hx-muted" style={{ fontSize: '1rem', fontWeight: 500 }}>{t('trend.noData')}</span>}</span>
            {aqi != null && <span className="hx-lvl" data-tone={aqiBand(aqi)[2]}>{t(`trend.c_${aqiBand(aqi)[1]}`)}</span>}</span>
            <span className="hx-delta">{aqi != null && week != null ? (aqi === week ? t('b_aqiSame') : t(aqi > week ? 'b_aqiUp' : 'b_aqiDown', { n: Math.abs(aqi - week) })) : ''}{' '}
              <Link to="/timemachine" className="hx-link">{t('b_lastWinter')}</Link></span></dd>
        </div>
        <div className="hx-kpi" style={{ borderInlineEnd: 0, borderBlockEnd: 0 }}>
          <dt>{t('ca_danger')}</dt>
          <dd><span className="hx-fig" style={{ fontSize: '1.75rem' }}>{cq.data?.total.dangerTonight ?? '–'}</span>
            <span className="hx-delta">{cq.data ? t('b_withinKm', { km: cq.data.radiusKm }) : ''} <Link to="/hospital/nearby" className="hx-link">{t('x.seeGroups')}</Link></span></dd>
        </div>
      </dl>
      {me?.lat != null && me.lon != null && <div className="hx-map--sm" style={{ overflow: 'hidden' }}>
        <HospMap center={{ lat: me.lat, lon: me.lon }} hospitals={pins} km={cq.data?.radiusKm ?? 10} label={t('ov.ringLabel', { km: cq.data?.radiusKm ?? 10 })} /></div>}
      </div>
    </Panel>
  )
}

function History({ rows, demo }: { rows: ShiftRow[]; demo: boolean }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const recent = [...rows].reverse().slice(0, 6)
  return (
    <Panel id="log-h" title={t('b_log')} meta={(demo || rows.some((r) => r.isSynthetic)) ? <DataBadge kind="demo" /> : undefined}>
      {!rows.length && <Empty title={t('inf_empty')} action={<Link to="/hospital/update" className="hx-btn">{t('shiftUpdate')}</Link>} />}
      {rows.length > 0 && (
        <div className="hx-tablewrap">
          <table className="hx-table">
            <thead><tr>
              <th scope="col">{t('shift')}</th><th scope="col" className="r">{t('x.colGeneral')}</th><th scope="col" className="r wide">{t('x.colPaeds')}</th>
              <th scope="col" className="r">{t('x.colIcu')}</th><th scope="col" className="r wide">{t('x.colVent')}</th><th scope="col">{t('oxygen')}</th>
            </tr></thead>
            <tbody>
              {recent.map((r) => (
                <tr key={r.ts}>
                  <th scope="row">{fmt.time(r.ts)} <span className="hx-muted" style={{ fontWeight: 400 }}>· {t(`shift_${r.shift}`)}</span></th>
                  <td className="r">{r.beds.general?.free ?? '–'}</td><td className="r wide">{r.beds.paeds?.free ?? '–'}</td>
                  <td className="r">{r.icu.free}</td><td className="r wide">{r.icu.ventilatorsFree}</td>
                  <td><Chip tone={oxTone(r.oxygen.status)}>{t(r.oxygen.status)}</Chip></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

export default function Infrastructure() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const hq = useHospital()
  const uq = useUpdates()
  const fq = useForecast()
  const h = hq.hospital
  const c = h?.capacity
  const stale = !!c && Date.now() - Date.parse(c.lastShiftUpdate) > STALE_MS
  const rows = uq.data?.items ?? []
  const series = fq.data?.series ?? []
  const byDay = new Map<string, FPoint>()
  for (const p of series) if (p.capacityRatio != null && (byDay.get(p.date)?.capacityRatio ?? -1) < p.capacityRatio) byDay.set(p.date, p)
  const days = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))
  const daily = [...new Set(series.map((p) => p.date))].sort().map((date) => {
    const xs = series.filter((p) => p.date === date)
    return { date, total: xs.reduce((s, p) => s + p.expected, 0), by: Object.fromEntries(xs.map((p) => [p.category, p.expected])) as Partial<Record<Cat, number>> }
  })
  return (
    <div className="hx-page">
      <Head
        title={h?.name ?? (hq.isLoading ? t('loading') : hid())}
        sub={<span className="hx-fresh" data-stale={stale || !c || undefined}>{c && !stale ? `${t('ov.online')} · ` : ''}{c ? t('x.updated', { ago: fmt.ago(c.lastShiftUpdate) }) : hq.isSuccess ? t('never') : ''}</span>}
        actions={<>
          <Link to="/hospital/transfers/new" className="hx-btn"><Plus size={18} aria-hidden />{t('x.newTransfer')}</Link>
          <Link to="/hospital/update" className="hx-btn hx-btn--primary"><ClipboardList size={18} aria-hidden />{t('shiftUpdate')}</Link>
        </>}
      />
      {hq.isSuccess && h && !c && (
        <div className="hx-notice" data-tone="warn" role="status"><AlertTriangle size={20} aria-hidden /><p>{t('setupNeeded')}</p>
          <Link to="/hospital/setup" className="hx-btn">{t('setupStart')}<ArrowRight size={16} aria-hidden /></Link></div>
      )}
      {stale && (
        <div className="hx-notice" data-tone="warn" role="status"><AlertTriangle size={20} aria-hidden />
          <p><b>{t('x.dueTitle')}</b> <span className="hx-muted">{t('x.dueBody', { ago: fmt.ago(c!.lastShiftUpdate) })}</span></p>
          <Link to="/hospital/update" className="hx-btn">{t('b_updateNow')}<ArrowRight size={16} aria-hidden /></Link></div>
      )}
      {hq.isError && <div className="hx-panel"><QueryState q={hq} /></div>}

      <Cards rows={rows} loading={uq.isLoading} daily={daily} />
      <div className="hx-grid hx-grid--half">
        <CriticalAlerts now={rows.at(-1)} firstOver={days.find((d) => d.capacityRatio! >= ALERT_AT)} />
        <PendingApprovals />
      </div>
      <div className="hx-grid hx-grid--main">
        <BedLoad days={days} q={fq} />
        <DailyAdmissions daily={daily} q={fq} />
      </div>
      <div className="hx-grid hx-grid--main">
        <History rows={rows} demo={!!h?.isDemoData} />
        <Outside />
      </div>
    </div>
  )
}
