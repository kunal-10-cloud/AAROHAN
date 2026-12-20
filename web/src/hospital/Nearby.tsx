import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { AttributionControl, LngLatBounds, Map as MlMap, Marker, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Activity, Ambulance, ArrowLeftRight, Building2, CircleCheck, ClipboardList, HeartPulse, Lightbulb, MapPin, PieChart, ShieldCheck, Siren, TriangleAlert, Users, Wind, Zap } from 'lucide-react'
import { Select } from '@/components/arc/select/select'
import { InfoTip } from '@/theme/kit'
import { api } from '../shared/api'
import { DataBadge, Head, Panel, QueryState, hid, useHospital, type Hospital } from './ui'
import nb from './Nearby.module.css'

setWorkerUrl(workerUrl)

type Count = number | '<5'
type Group = 'elderly' | 'children' | 'asthmaCopd' | 'cardiacHypertension' | 'pregnant'
type Cell = { members: Count; highNow?: Count; dangerNow?: Count; dangerTonight: Count }
type Catchment = { radiusKm: number; generatedAt?: string; groups: Record<Group, Cell>; total: Cell; surgeWeight: number }
type AirHour = { ts: string; aqiIn: number | null }
type Geo = Hospital & { lat: number; lon: number }
type Sort = 'highNow' | 'dangerTonight' | 'members'
const GROUPS: Group[] = ['elderly', 'children', 'asthmaCopd', 'cardiacHypertension', 'pregnant']

const num = (c?: Count) => (typeof c === 'number' ? c : 0)
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', hour12: true, timeZone: 'Asia/Kolkata' })

/** Ring of radius km around a point (same approach as the citizen map). */
function ring(lat: number, lon: number, km: number): [number, number][] {
  return Array.from({ length: 65 }, (_, i) => {
    const a = (i / 64) * 2 * Math.PI
    return [lon + (km / (111.32 * Math.cos((lat * Math.PI) / 180))) * Math.cos(a), lat + (km / 110.57) * Math.sin(a)]
  })
}

/** Catchment ring and hospitals only: no homes or individual locations are ever drawn. */
function AreaMap({ center, km, pins }: { center: { lat: number; lon: number }; km: number; pins: { lat: number; lon: number; name: string; me: boolean }[] }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!el.current) return
    const r = ring(center.lat, center.lon, km)
    const m = new MlMap({
      container: el.current,
      style: {
        version: 8,
        sources: {
          base: { type: 'raster', tileSize: 256, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], attribution: '© OpenStreetMap contributors' },
          ring: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [r] } } },
        },
        layers: [
          { id: 'base', type: 'raster', source: 'base', paint: { 'raster-saturation': -0.6, 'raster-contrast': -0.1 } },
          { id: 'ring-fill', type: 'fill', source: 'ring', paint: { 'fill-color': '#2563eb', 'fill-opacity': 0.08 } },
          { id: 'ring-line', type: 'line', source: 'ring', paint: { 'line-color': '#2563eb', 'line-width': 1.5, 'line-dasharray': [3, 2] } },
        ],
      },
      center: [center.lon, center.lat], zoom: 11, dragRotate: false, attributionControl: false,
    })
    m.addControl(new AttributionControl({ compact: true }), 'top-right')
    const b = new LngLatBounds()
    r.forEach((c) => b.extend(c))
    for (const p of pins) {
      const d = document.createElement('div')
      d.className = p.me ? nb.me : nb.pin
      d.title = p.name
      new Marker({ element: d }).setLngLat([p.lon, p.lat]).addTo(m)
    }
    const fit = () => m.fitBounds(b, { padding: 16, duration: 0 })
    fit()
    const ro = new ResizeObserver(() => { m.resize(); fit() })
    ro.observe(el.current)
    return () => { ro.disconnect(); m.remove() }
  }, [center.lat, center.lon, km, pins])
  return <div ref={el} className={nb.map} role="img" aria-hidden="true" />
}

/** Three-part ring: danger now, high, lower. */
function Donut({ parts, total, label }: { parts: { v: number; color: string }[]; total: string | number; label: string }) {
  const sum = parts.reduce((a, p) => a + p.v, 0) || 1
  const C = 2 * Math.PI * 42
  const offs = parts.map((_, i) => parts.slice(0, i).reduce((a, p) => a + (p.v / sum) * C, 0))
  return (
    <div className={nb.donut}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="42" fill="none" stroke="var(--hx-sunk)" strokeWidth="12" />
        {parts.map((p, i) => {
          const len = (p.v / sum) * C
          return <circle key={i} cx="50" cy="50" r="42" fill="none" stroke={p.color} strokeWidth="12" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offs[i]} transform="rotate(-90 50 50)" />
        })}
      </svg>
      <span><b className="hx-fig">{total}</b><small>{label}</small></span>
    </div>
  )
}

/** Next 24 hours of modelled air quality at the hospital, with the worst hour marked. */
function AirTrend({ hours }: { hours: AirHour[] }) {
  const { t } = useTranslation('hospital')
  const xs = hours.filter((h) => h.aqiIn != null).slice(0, 24) as { ts: string; aqiIn: number }[]
  if (xs.length < 2) return <p className="hx-pad hx-muted">{t('nb.noAir')}</p>
  const W = 320, H = 140, top = Math.max(100, Math.ceil(Math.max(...xs.map((x) => x.aqiIn)) / 100) * 100)
  const X = (i: number) => (i / (xs.length - 1)) * W
  const Y = (v: number) => H - (v / top) * H
  const pts = xs.map((x, i) => `${X(i).toFixed(1)},${Y(x.aqiIn).toFixed(1)}`).join(' ')
  const pk = xs.reduce((b, x, i) => (x.aqiIn > xs[b].aqiIn ? i : b), 0)
  return (
    <div className="hx-pad">
      <p className="hx-sr">{t('nb.airSr', { aqi: xs[pk].aqiIn, time: hhmm(xs[pk].ts) })}</p>
      <div className={nb.trend} aria-hidden="true">
        <div className={nb.yax}>{[top, top / 2, 0].map((v) => <span key={v}>{v}</span>)}</div>
        <div className={nb.plotWrap}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={nb.plot}>
            {[0.5, 1].map((f) => <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} className={nb.grid} vectorEffect="non-scaling-stroke" />)}
            <polygon points={`0,${H} ${pts} ${W},${H}`} className={nb.area} />
            <polyline points={pts} className={nb.line} vectorEffect="non-scaling-stroke" />
            <line x1={X(pk)} x2={X(pk)} y1={Y(xs[pk].aqiIn)} y2={H} className={nb.pkline} vectorEffect="non-scaling-stroke" />
          </svg>
          <span className={nb.pk} style={{ left: `${(X(pk) / W) * 100}%`, top: `${(Y(xs[pk].aqiIn) / H) * 100}%` }} />
          <span className={nb.pkLabel} style={{ left: `${Math.min(Math.max((X(pk) / W) * 100, 12), 88)}%` }}>{t('nb.peakAqi', { aqi: xs[pk].aqiIn, time: hhmm(xs[pk].ts) })}</span>
        </div>
      </div>
      <div className={nb.xax} aria-hidden="true">{xs.filter((_, i) => i % 6 === 0).map((x) => <span key={x.ts}>{hhmm(x.ts)}</span>)}</div>
    </div>
  )
}

/** Who around the hospital is at risk now: aggregate counts only, never individual people. */
export default function Nearby() {
  const { t } = useTranslation('hospital')
  const q = useQuery({ queryKey: ['catchment', hid()], queryFn: () => api<Catchment>(`/hospitals/${hid()}/catchment`) })
  const hq = useHospital()
  const me = hq.hospital as Geo | undefined
  const aq = useQuery({ queryKey: ['air', me?.lat, me?.lon], queryFn: () => api<{ hours: AirHour[] }>(`/air?lat=${me!.lat}&lon=${me!.lon}`), enabled: !!me })
  const [sort, setSort] = useState<Sort>('highNow')
  const c = q.data
  const list = useMemo(() => (hq.data?.hospitals ?? []) as Geo[], [hq.data])
  const pins = useMemo(() => list.map((h) => ({ lat: h.lat, lon: h.lon, name: h.name, me: h.hospitalId === hid() })), [list])
  const few = (v?: Count) => (v === '<5' ? t('nb.few') : v ?? 0)

  const members = num(c?.total.members), high = num(c?.total.highNow), danger = num(c?.total.dangerNow)
  const lowPct = members ? Math.round(((members - high) / members) * 100) : null
  const highPct = members ? Math.round((high / members) * 100) : 0
  const parts = [
    { key: 'danger', v: danger, color: 'var(--hx-crit)' },
    { key: 'high', v: Math.max(0, high - danger), color: 'var(--hx-warn)' },
    { key: 'lower', v: Math.max(0, members - high), color: 'var(--hx-ok)' },
  ]
  const rows = c ? [...GROUPS].sort((a, b) => num(c.groups[b][sort]) - num(c.groups[a][sort])) : []
  const effect = c ? Math.round((c.surgeWeight - 1) * 100) : 0
  const beds = list.reduce((a, h) => a + (h.capacity?.bedsFree ?? 0), 0)
  const peakAqi = Math.max(0, ...(aq.data?.hours ?? []).slice(0, 24).map((h) => h.aqiIn ?? 0))

  const kpis = [
    { icon: Users, label: t('nb.people', { km: c?.radiusKm ?? '' }), value: few(c?.total.members) },
    { icon: ShieldCheck, label: t('nb.lowPct'), value: lowPct == null ? t('nb.few') : `${lowPct}%` },
    { icon: TriangleAlert, label: t('nb.highNow'), value: few(c?.total.highNow), tone: high ? 'crit' : undefined },
    { icon: Building2, label: t('nb.hospitals'), value: list.length, link: { to: '/hospital/transfers/new', label: t('nb.viewAll') } },
  ]

  return (
    <div className="hx-page">
      <Head title={t('nearbyTitle')} sub={t('nb.sub')} actions={<InfoTip label={t('nb.about')}><p>{t('nearbyHelp')}</p><p>{t('ca_privacy')}</p></InfoTip>} />
      <QueryState q={q} />
      {c && (
        <>
          <ul className={nb.kpis}>
            {kpis.map((k) => (
              <li key={k.label} className="hx-panel" data-tone={k.tone}>
                <span className={nb.kicon}><k.icon size={20} aria-hidden /></span>
                <span className={nb.kbody}><b className="hx-fig">{k.value}</b><span className="hx-small hx-muted">{k.label}</span></span>
                {k.link && <Link to={k.link.to} className="hx-link hx-small">{k.link.label}</Link>}
              </li>
            ))}
          </ul>

          <div className={nb.row3}>
            <Panel id="nb-dist" icon={<PieChart size={18} aria-hidden />} title={t('nb.dist')} meta={<DataBadge kind="estimated" />}>
              <div className={nb.distBody}>
                <Donut parts={parts} total={few(c.total.members)} label={t('nb.total')} />
                <ul className={nb.legend}>
                  {parts.map((p) => (
                    <li key={p.key}>
                      <i style={{ background: p.color }} />
                      <span>{t(`nb.lvl_${p.key}`)}</span>
                      <b>{members ? `${Math.round((p.v / members) * 100)}%` : ''}</b>
                      <span className="hx-muted">({p.key === 'danger' && c.total.dangerNow === '<5' ? t('nb.few') : p.v})</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Panel>
            <Panel id="nb-trend" icon={<HeartPulse size={18} aria-hidden />} title={t('nb.trend')} meta={<DataBadge kind="modelled" />}>
              <QueryState q={aq} />
              {aq.data && <AirTrend hours={aq.data.hours} />}
            </Panel>
            <Panel id="nb-map" icon={<MapPin size={18} aria-hidden />} title={t('nb.map')} meta={<InfoTip label={t('nb.aboutMap')}><p>{t('nb.mapHelp', { km: c.radiusKm })}</p></InfoTip>}>
              {me && <div className="hx-pad"><AreaMap center={me} km={c.radiusKm} pins={pins} /></div>}
              <p className="hx-legend hx-pad" style={{ marginBlockStart: 0, paddingBlockStart: 0 }}>
                <span><i className={nb.me} />{t('nb.you')}</span>
                <span><i className={nb.pin} />{t('nb.otherHosp')}</span>
              </p>
            </Panel>
          </div>

          <div className={nb.row2}>
            <Panel id="nb-groups" icon={<Users size={18} aria-hidden />} title={t('nb.groups')}
              meta={<span className={nb.sort}><Select label={t('nb.sortBy')} value={sort} onValueChange={(v) => setSort(v as Sort)}
                options={(['highNow', 'dangerTonight', 'members'] as Sort[]).map((v) => ({ value: v, label: t(`nb.sort_${v}`) }))} /></span>}>
              <div className="hx-tablewrap">
                <table className="hx-table">
                  <thead><tr><th>{t('ca_group')}</th><th className="r">{t('nb.colPeople')}</th><th className="r">{t('nb.colHigh')}</th><th className="r">{t('nb.colDanger')}</th><th className="r">{t('nb.colTonight')}</th></tr></thead>
                  <tbody>
                    {rows.map((g) => {
                      const x = c.groups[g]
                      return (
                        <tr key={g}>
                          <th>{t(`ca_${g}`)}</th>
                          <td className="r">{few(x.members)}</td>
                          <td className="r">{few(x.highNow)}</td>
                          <td className="r">{few(x.dangerNow)}</td>
                          <td className="r">{few(x.dangerTonight)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <p className="hx-foot">{t('ca_privacy')}</p>
            </Panel>

            <div className="hx-stack" style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
              <Panel id="nb-ins" icon={<Lightbulb size={18} aria-hidden />} title={t('nb.insights')}>
                <ul className={nb.ins}>
                  <li data-tone={highPct >= 50 ? 'crit' : 'warn'}><TriangleAlert size={18} aria-hidden /><span><b>{t('nb.insHigh', { pct: highPct })}</b><span className="hx-small hx-muted">{t('nb.insHighSub', { km: c.radiusKm })}</span></span></li>
                  {peakAqi > 0 && <li data-tone={peakAqi > 200 ? 'warn' : 'ok'}><Wind size={18} aria-hidden /><span><b>{t('nb.insAir', { aqi: peakAqi })}</b><span className="hx-small hx-muted">{t('nb.insAirSub')}</span></span></li>}
                  <li data-tone="active"><Activity size={18} aria-hidden /><span><b>{t('nb.insSurge', { pct: `${effect > 0 ? '+' : ''}${effect}%` })}</b><span className="hx-small hx-muted">{t('x.surgeHelp', { w: c.surgeWeight.toFixed(2) })}</span></span></li>
                  {list.length > 0 && <li data-tone="ok"><CircleCheck size={18} aria-hidden /><span><b>{t('nb.insBeds', { n: beds })}</b><span className="hx-small hx-muted">{t('nb.insBedsSub', { n: list.length })}</span></span></li>}
                </ul>
              </Panel>
              <Panel id="nb-act" icon={<Zap size={18} aria-hidden />} title={t('nb.actions')}>
                <div className={nb.acts}>
                  <Link to="/hospital/ambulances" className="hx-btn"><Ambulance size={18} aria-hidden />{t('nb.actAmb')}</Link>
                  <Link to="/hospital/transfers/new" className="hx-btn"><ArrowLeftRight size={18} aria-hidden />{t('nb.actTransfer')}</Link>
                  <Link to="/hospital/update" className="hx-btn"><ClipboardList size={18} aria-hidden />{t('nb.actUpdate')}</Link>
                  <Link to="/hospital/sos" className="hx-btn hx-btn--crit"><Siren size={18} aria-hidden />{t('nb.actSos')}</Link>
                </div>
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
