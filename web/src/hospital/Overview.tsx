import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ArrowLeftRight, Bell, BedDouble, Building2, ChartLine, ClipboardList, MapPin, ShieldAlert, Siren, Thermometer, Users, Wind, Zap } from 'lucide-react'
import { api } from '../shared/api'
import { DISTRICTS } from '../citizen/data'
import { InfoTip } from '@/theme/kit'
import { DataBadge, Empty, Head, Panel, QueryState, Seg, STALE_MS, districtOf, hid, isOpenSos, useFmt, useHospital, useSos, useTransfers, type Tone } from './ui'
import HospMap, { type MapHosp } from './HospMap'
import './overview.css'

type Reading = { ts: string; aqiIn: number | null; pm25: number | null; tempC: number | null }
type TPoint = { date: string; kind: 'observed' | 'forecast'; pm25: number | null; aqiIn: number | null; minTempC: number | null }
type Catchment = { radiusKm: number; total: { members: number | '<5' } }

// CPCB AQI bands: upper bound, i18n key, tone. Words always shown next to colour.
const BANDS = [[50, 'good', 'ok'], [100, 'satisfactory', 'ok'], [200, 'moderate', 'neutral'], [300, 'poor', 'warn'], [400, 'veryPoor', 'crit'], [Infinity, 'severe', 'crit']] as const
export const aqiBand = (aqi: number) => BANDS.find(([hi]) => aqi <= hi)!

const hourIso = (ms: number) => new Date(ms).toISOString().slice(0, 13) + ':00:00Z'
export function useDistrictTrend() {
  const d = districtOf()
  return useQuery({ queryKey: ['trend', d, 30], queryFn: () => api<{ points: TPoint[] }>(`/districts/${d}/trend?days=30`), enabled: !!d })
}

/** Risk for a day from its AQI and coldest temperature: the worse of the two wins. */
function dayRisk(p: TPoint): { key: 'low' | 'moderate' | 'high' | 'danger'; tone: Tone } {
  const a = p.aqiIn ?? 0, c = p.minTempC ?? 99
  if (a > 300 || c <= 4) return { key: 'danger', tone: 'crit' }
  if (a > 200 || c <= 8) return { key: 'high', tone: 'warn' }
  if (a > 100 || c <= 12) return { key: 'moderate', tone: 'neutral' }
  return { key: 'low', tone: 'ok' }
}
const coldKey = (c: number) => (c <= 4 ? 'severe' : c <= 10 ? 'cold' : c <= 16 ? 'cool' : 'mild')

function Level({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className="hx-lvl" data-tone={tone}>{children}</span>
}

function Kpis({ now, prev, trend, hospitals, catchment, loading }: {
  now?: Reading; prev?: Reading; trend: TPoint[]; hospitals: number | undefined; catchment?: Catchment; loading: boolean
}) {
  const { t } = useTranslation('hospital')
  const obs = trend.filter((p) => p.kind === 'observed')
  const y = obs.at(-2)?.aqiIn, a = now?.aqiIn != null ? Math.round(now.aqiIn) : null
  const band = a != null ? aqiBand(a) : null
  const pm = now?.pm25 != null ? Math.round(now.pm25) : null, pmPrev = prev?.pm25 != null ? Math.round(prev.pm25) : null
  const diff = (x: number | null, y0: number | null | undefined) => x != null && y0 != null && x !== y0
    ? <span className="hx-trend"><b data-good={x < y0}>{t(x > y0 ? 'ov.up' : 'ov.down', { n: Math.abs(x - y0) })}</b> {t('ov.vsYesterday')}</span> : null
  const card = (I: typeof Wind, label: string, fig: React.ReactNode, foot: React.ReactNode) => (
    <div className="hx-card"><dt><I size={17} aria-hidden />{label}</dt><dd><span className="hx-figrow"><span className="hx-fig">{loading ? '…' : fig}</span></span>{foot}</dd></div>
  )
  return (
    <dl className="hx-ovkpis" aria-label={t('ov.now')}>
      {card(Wind, t('ov.aqi'), a ?? '–', <span className="hx-figrow">{band && <Level tone={band[2]}>{t(`trend.c_${band[1]}`)}</Level>}{diff(a, y != null ? Math.round(y) : null)}</span>)}
      {card(Thermometer, t('ov.temp'), now?.tempC != null ? `${Math.round(now.tempC)}°C` : '–',
        <span className="hx-trend">{now?.tempC != null ? t(`ov.cold_${coldKey(now.tempC)}`) : ''}</span>)}
      {card(ChartLine, t('ov.pm25'), pm != null ? <>{pm} <small>µg/m³</small></> : '–', diff(pm, pmPrev))}
      {card(Building2, t('ov.hospitals'), hospitals ?? '–', <span className="hx-trend">{t('ov.inDistrict')}</span>)}
      {card(Users, t('ov.atRisk'), catchment?.total.members === '<5' ? t('x.hiddenFew') : catchment?.total.members ?? '–',
        <span className="hx-trend">{catchment ? t('ov.atRiskFoot', { km: catchment.radiusKm }) : ''}</span>)}
    </dl>
  )
}

type Range = '24h' | '7d' | '30d'
function AqiTrend({ trend, tq }: { trend: TPoint[]; tq: ReturnType<typeof useDistrictTrend> }) {
  const { t, i18n } = useTranslation('hospital')
  const hour = (ts: string) => new Date(ts).toLocaleTimeString(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', { hour: 'numeric' })
  const fmt = useFmt()
  const [range, setRange] = useState<Range>('24h')
  const d = districtOf()
  const [from] = useState(() => hourIso(Date.now() - 24 * 3600_000))
  const rq = useQuery({ queryKey: ['readings24', d, from], enabled: range === '24h' && !!d,
    queryFn: () => api<Reading[]>(`/districts/${d}/readings?from=${encodeURIComponent(from)}&to=${encodeURIComponent(hourIso(Date.now()))}`) })
  const pts = range === '24h'
    ? (rq.data ?? []).filter((r) => r.aqiIn != null).map((r) => ({ x: r.ts, v: Math.round(r.aqiIn!), lab: hour(r.ts) }))
    : trend.filter((p) => p.kind === 'observed' && p.aqiIn != null).slice(range === '7d' ? -7 : -30).map((p) => ({ x: p.date, v: p.aqiIn!, lab: fmt.date(p.date) }))
  const q = range === '24h' ? rq : tq
  const has = pts.length > 0
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(600)
  useEffect(() => {
    if (!box.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [has])
  const H = 220, L = 34, B = 22
  const top = Math.max(100, Math.ceil(Math.max(...pts.map((p) => p.v), 0) / 100) * 100)
  const X = (i: number) => L + (pts.length < 2 ? (W - L) / 2 : (i / (pts.length - 1)) * (W - L - 8))
  const Y = (v: number) => 8 + (1 - v / top) * (H - B - 8)
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i)},${Y(p.v)}`).join(' ')
  const peak = pts.reduce((m, p, i) => (p.v > (pts[m]?.v ?? -1) ? i : m), 0)
  const every = Math.max(1, Math.ceil(pts.length / Math.max(3, Math.floor(W / 90))))
  return (
    <Panel id="ov-aqi" title={t('ov.trend')} icon={<ChartLine size={18} aria-hidden />} meta={
      <span className="hx-segrow"><Seg name="ov-range" legend={t('ov.range')} value={range} options={['24h', '7d', '30d'] as const} onChange={setRange} label={(r) => t(`ov.r_${r}`)} /></span>}>
      <QueryState q={q} rows={3} />
      {q.isSuccess && !pts.length && <Empty title={t('trend.noData')} />}
      {pts.length > 0 && (
        <div className="hx-pad hx-ovchart" ref={box}>
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden>
            {[0, .25, .5, .75, 1].map((f) => <g key={f}><line className="gl" x1={L} x2={W} y1={Y(top * f)} y2={Y(top * f)} /><text className="ax" x={L - 6} y={Y(top * f) + 4} textAnchor="end">{Math.round(top * f)}</text></g>)}
            <path d={`${line} L${X(pts.length - 1)},${Y(0)} L${X(0)},${Y(0)} Z`} fill="var(--hx-accent)" fillOpacity=".12" />
            <path d={line} fill="none" stroke="var(--hx-accent)" strokeWidth="2" />
            {pts.map((p, i) => i % every === 0 && <text key={p.x} className="ax" x={X(i)} y={H - 4} textAnchor="middle">{p.lab}</text>)}
            <circle cx={X(peak)} cy={Y(pts[peak].v)} r="5" fill={aqiBand(pts[peak].v)[2] === 'crit' ? 'var(--hx-crit)' : 'var(--hx-accent)'} stroke="var(--hx-surface)" strokeWidth="2" />
            <text x={Math.min(Math.max(X(peak), L + 60), W - 60)} y={Math.max(Y(pts[peak].v) - 12, 12)} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--hx-text)">
              {pts[peak].v} · {t(`trend.c_${aqiBand(pts[peak].v)[1]}`)}
            </text>
          </svg>
          <p className="hx-small hx-muted">{t('ov.peak', { v: pts[peak].v, at: pts[peak].lab })}</p>
          <table className="hx-sr"><caption>{t('ov.trend')}</caption><tbody>{pts.map((p) => <tr key={p.x}><th scope="row">{p.lab}</th><td>{p.v}</td></tr>)}</tbody></table>
        </div>
      )}
    </Panel>
  )
}

function DistrictMap() {
  const { t } = useTranslation('hospital')
  const hq = useQuery({ queryKey: ['hospitals', districtOf()], queryFn: () => api<{ hospitals: (MapHosp & { hospitalId: string; capacity: { oxygenStatus: 'ok' | 'low' | 'critical' } | null })[] }>(`/hospitals?districtId=${districtOf()}`) })
  const dist = DISTRICTS.find((x) => x.districtId === districtOf())
  const pins = useMemo(() => (hq.data?.hospitals ?? []).map((h) => ({ id: h.hospitalId, name: h.name, lat: h.lat, lon: h.lon, status: h.capacity?.oxygenStatus ?? ('none' as const), me: h.hospitalId === hid() })), [hq.data])
  return (
    <Panel id="ov-map" title={t('ov.map', { d: dist?.name ?? '' })} icon={<MapPin size={18} aria-hidden />}
      meta={<Link to="/hospital/nearby" className="hx-link">{t('ov.areaRisk')}</Link>}>
      <QueryState q={hq} rows={3} />
      {dist && hq.isSuccess && <HospMap center={dist} hospitals={pins} label={t('ov.mapLabel', { n: pins.length, d: dist.name })} />}
      <p className="hx-legend hx-pad">
        <span><i style={{ background: 'var(--hx-accent)' }} />{t('ov.pinOk')}</span>
        <span><i style={{ background: 'var(--hx-warn)' }} />{t('ov.pinLow')}</span>
        <span><i style={{ background: 'var(--hx-crit)' }} />{t('ov.pinCrit')}</span>
      </p>
    </Panel>
  )
}

function RiskForecast({ trend, tq }: { trend: TPoint[]; tq: ReturnType<typeof useDistrictTrend> }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const days = trend.filter((p) => p.kind === 'forecast').slice(0, 3)
  return (
    <Panel id="ov-risk" title={t('ov.risk')} icon={<ShieldAlert size={18} aria-hidden />}
      meta={<span className="hx-figrow"><DataBadge kind="modelled" /><InfoTip label={t('ov.riskAbout')}><p>{t('ov.riskHelp')}</p></InfoTip></span>}>
      <QueryState q={tq} rows={2} />
      {tq.isSuccess && !days.length && <Empty title={t('trend.noData')} />}
      {days.length > 0 && (
        <ul className="hx-risk3">
          {days.map((p) => {
            const r = dayRisk(p)
            return (
              <li key={p.date}>
                <b>{fmt.day(p.date)} <span className="hx-muted" style={{ fontWeight: 400 }}>{fmt.date(p.date)}</span></b>
                <Level tone={r.tone}>{r.tone === 'crit' && <ShieldAlert size={14} aria-hidden />}{t(`ov.risk_${r.key}`)}</Level>
                <span className="hx-small hx-muted">{t('ov.riskLine', { aqi: p.aqiIn ?? '–', c: p.minTempC != null ? Math.round(p.minTempC) : '–' })}</span>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

function Alerts({ trend }: { trend: TPoint[] }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const sq = useSos(), tq = useTransfers('incoming'), hq = useHospital()
  const open = (sq.data?.items ?? []).filter(isOpenSos).length
  const waiting = (tq.data?.items ?? []).filter((x) => x.status === 'requested').length
  const fc = trend.filter((p) => p.kind === 'forecast')
  const badAir = fc.find((p) => (p.aqiIn ?? 0) > 200), cold = fc.find((p) => (p.minTempC ?? 99) <= 10)
  const c = hq.hospital?.capacity
  const items: { k: string; tone: Tone; title: string; sub: string; to?: string }[] = [
    ...(open ? [{ k: 'sos', tone: 'crit' as Tone, title: t('ov.alSos', { count: open }), sub: t('ov.alSosSub'), to: '/hospital/sos' }] : []),
    ...(waiting ? [{ k: 'tr', tone: 'warn' as Tone, title: t('ov.alTransfers', { count: waiting }), sub: t('ov.alTransfersSub'), to: '/hospital/transfers' }] : []),
    ...(badAir ? [{ k: 'aqi', tone: 'warn' as Tone, title: t('ov.alAqi', { v: badAir.aqiIn, day: fmt.day(badAir.date) }), sub: t('ov.alAqiSub') }] : []),
    ...(cold ? [{ k: 'cold', tone: 'active' as Tone, title: t('ov.alCold', { c: Math.round(cold.minTempC!), day: fmt.day(cold.date) }), sub: t('ov.alColdSub') }] : []),
    ...(c && Date.now() - Date.parse(c.lastShiftUpdate) > STALE_MS ? [{ k: 'due', tone: 'warn' as Tone, title: t('x.dueTitle'), sub: t('x.dueBody', { ago: fmt.ago(c.lastShiftUpdate) }), to: '/hospital/update' }] : []),
  ]
  return (
    <Panel id="ov-al" title={t('ov.alerts')} icon={<Bell size={18} aria-hidden />} meta={<Link to="/notifications" className="hx-link">{t('ov.viewAll')}</Link>}>
      {sq.isLoading && <QueryState q={sq} rows={2} />}
      {!sq.isLoading && !items.length && <Empty title={t('x.noAlerts')} body={t('x.allClearBody')} />}
      {items.length > 0 && (
        <ul className="hx-alerts">
          {items.map((x) => {
            const body = <><b>{x.title}</b><span>{x.sub}</span></>
            return (
              <li key={x.k} className="hx-alert" data-tone={x.tone}>
                <span className="hx-tagicon" data-tone={x.tone}>{x.tone === 'crit' ? <Siren size={14} aria-hidden /> : <Bell size={14} aria-hidden />}</span>
                {x.to ? <Link to={x.to} className="hx-alert-main">{body}</Link> : <span className="hx-alert-main">{body}</span>}
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

function Quick() {
  const { t } = useTranslation('hospital')
  const xs = [
    ['/hospital/update', ClipboardList, 'shiftUpdate'], ['/hospital/infrastructure', BedDouble, 'x.nav.infra'],
    ['/hospital/transfers/new', ArrowLeftRight, 'x.newTransfer'], ['/hospital/sos', Siren, 'x.nav.sos', 'crit'],
  ] as const
  return (
    <Panel id="ov-q" title={t('ov.quick')} icon={<Zap size={18} aria-hidden />}>
      <div className="hx-quick">
        {xs.map(([to, I, k, tone]) => <Link key={to} to={to} data-tone={tone}><I size={20} aria-hidden />{t(k)}</Link>)}
      </div>
    </Panel>
  )
}

function greet(h: number) { return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening' }

export default function Overview() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const d = districtOf()
  const dist = DISTRICTS.find((x) => x.districtId === d)
  const hq = useHospital()
  const tq = useDistrictTrend()
  const [from] = useState(() => hourIso(Date.now() - 24 * 3600_000))
  const nq = useQuery({ queryKey: ['readingsNow', d, from], enabled: !!d,
    queryFn: () => api<Reading[]>(`/districts/${d}/readings?from=${encodeURIComponent(from)}&to=${encodeURIComponent(hourIso(Date.now() + 3600_000))}`) })
  const cq = useQuery({ queryKey: ['catchment', hid()], queryFn: () => api<Catchment>(`/hospitals/${hid()}/catchment`) })
  const rs = (nq.data ?? []).filter((r) => Date.parse(r.ts) <= Date.now())
  const now = rs.at(-1), prev = rs[0]
  const trend = tq.data?.points ?? []
  return (
    <div className="hx-page">
      <Head title={t(`ov.hello_${greet(new Date().getHours())}`)}
        sub={<>{t('ov.sub', { d: dist?.name ?? d })}{now ? ` · ${t('x.updated', { ago: fmt.ago(now.ts) })}` : ''}</>}
        actions={<Link to="/hospital/update" className="hx-btn hx-btn--primary"><ClipboardList size={18} aria-hidden />{t('shiftUpdate')}</Link>} />
      {nq.isError && <div className="hx-panel"><QueryState q={nq} /></div>}
      <Kpis now={now} prev={prev} trend={trend} hospitals={hq.data?.hospitals.length} catchment={cq.data} loading={nq.isLoading} />
      <div className="hx-grid hx-grid--main">
        <AqiTrend trend={trend} tq={tq} />
        <DistrictMap />
      </div>
      <div className="hx-grid hx-grid--ov3">
        <RiskForecast trend={trend} tq={tq} />
        <Alerts trend={trend} />
        <Quick />
      </div>
    </div>
  )
}
