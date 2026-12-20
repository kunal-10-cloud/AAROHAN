import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { motion, useReducedMotion } from 'motion/react'
import { AttributionControl, LngLatBounds, Map as MlMap, Marker, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Building2, CloudFog, Eye, ShieldAlert, Siren, Snowflake, TrendingUp, Users, Wind } from 'lucide-react'
import { InfoTip, QueryView, StatusMark, cx, icon, s, type Tone } from '@/theme/kit'
import { api } from '../shared/api'
import { aqiTone, hhmm, useAir, type Household, type Level, type Pos } from './data'
import { useCareAccess, type CareStatus } from './CareAccess'
import { useViewPoint } from './Place'
import n from './Nearby.module.css'

setWorkerUrl(workerUrl)

type Count = number | '<5'
type Nearby = { radiusKm: number; registered: Count; atRiskNow: Count; dangerNow: Count; dangerSoon: Count; sos24h: Count; hospitals: number; generatedAt: string }
const big = (c: Count) => (c === '<5' ? 0 : c)

export function useNearby(householdId: string, vp: Pos & { isHome: boolean }) {
  const q = vp.isHome ? '' : `?lat=${vp.lat.toFixed(3)}&lon=${vp.lon.toFixed(3)}`
  return useQuery({ queryKey: ['nearby', householdId, q], queryFn: () => api<Nearby>(`/households/${householdId}/nearby${q}`) })
}

/** 5 km ring as a polygon (no turf for one circle). */
function ring(p: Pos, km: number): [number, number][] {
  return Array.from({ length: 65 }, (_, i) => {
    const a = (i / 64) * 2 * Math.PI
    return [p.lon + (km / (111.32 * Math.cos((p.lat * Math.PI) / 180))) * Math.cos(a), p.lat + (km / 110.57) * Math.sin(a)]
  })
}

const PIN: Record<CareStatus, string> = { ok: 'var(--status-safe)', filling: 'var(--status-caution)', nearFull: 'var(--status-danger)', stale: 'var(--status-stale)' }

function AreaMap({ center, hospitals, km }: { center: Pos; hospitals: { lat: number; lon: number; status: CareStatus; name: string }[]; km: number }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!el.current) return
    const m = new MlMap({
      container: el.current,
      style: {
        version: 8,
        sources: {
          base: { type: 'raster', tileSize: 256, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], attribution: '© OpenStreetMap contributors' },
          ring: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring(center, km)] } } },
        },
        layers: [
          { id: 'base', type: 'raster', source: 'base', paint: { 'raster-saturation': -0.6, 'raster-contrast': -0.1 } },
          { id: 'ring-fill', type: 'fill', source: 'ring', paint: { 'fill-color': '#0f766e', 'fill-opacity': 0.08 } },
          { id: 'ring-line', type: 'line', source: 'ring', paint: { 'line-color': '#0f766e', 'line-width': 1.5, 'line-dasharray': [3, 2] } },
        ],
      },
      center: [center.lon, center.lat], zoom: 11, interactive: true, dragRotate: false, attributionControl: false,
    })
    m.addControl(new AttributionControl({ compact: true }), 'top-right')
    const b = new LngLatBounds()
    ring(center, km).forEach((c) => b.extend(c))
    for (const h of hospitals) {
      const d = document.createElement('div')
      d.className = n.hosp
      d.style.setProperty('--pin', PIN[h.status])
      d.title = h.name
      new Marker({ element: d }).setLngLat([h.lon, h.lat]).addTo(m)
    }
    const me = document.createElement('div')
    me.className = n.me
    new Marker({ element: me }).setLngLat([center.lon, center.lat]).addTo(m)
    const fit = () => m.fitBounds(b, { padding: 16, duration: 0 })
    fit()
    const ro = new ResizeObserver(() => { m.resize(); fit() })
    ro.observe(el.current)
    return () => { ro.disconnect(); m.remove() }
  }, [center.lat, center.lon, hospitals, km])
  return <div ref={el} className={n.map} role="img" aria-hidden="true" />
}

/** Aarogya-Setu-style awareness: what is happening within 5 km, on a map, with one clear number. */
export function NearbyCard({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const reduce = useReducedMotion()
  const vp = useViewPoint(household)
  const q = useNearby(household.householdId, vp)
  const care = useCareAccess(household.householdId, { lat: vp.lat, lon: vp.lon })
  const hs = care.data?.hospitals ?? []
  return (
    <section className={cx(s.card, n.card)} aria-labelledby="near-h">
      <div className={n.head}>
        <div className={s.titleRow}>
          <h2 id="near-h" className={s.h3}>{t('near.title', { km: 5 })}</h2>
          <InfoTip label={t('near.about')}><p>{t('near.help')}</p><p>{t('near.privacy')}</p></InfoTip>
        </div>
        <span className={s.chip}>{t('near.estimated')}</span>
      </div>
      <div className={n.mapWrap}>
        <AreaMap center={vp} hospitals={hs} km={5} />
        <QueryView q={q} lines={2}>{() => {
          const d = q.data!
          const tone: Tone = big(d.dangerNow) >= 5 ? 'danger' : big(d.atRiskNow) >= 5 ? 'high' : 'safe'
          return (
            <motion.div className={cx(n.banner, s[tone])} role="status"
              initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
              <span className={n.bannerIcon}><ShieldAlert {...icon} /></span>
              <span className={n.bannerText}>
                <strong className={n.bannerNum}>{d.atRiskNow === '<5' ? t('near.few') : d.atRiskNow}</strong>
                <span>{t('near.atRisk', { count: big(d.atRiskNow) })}</span>
              </span>
            </motion.div>
          )
        }}</QueryView>
      </div>
      {q.data && (
        <dl className={n.stats}>
          <div><dt><Users size={16} aria-hidden="true" />{t('near.danger')}</dt><dd>{q.data.dangerNow}</dd></div>
          <div><dt><TrendingUp size={16} aria-hidden="true" />{t('near.soon')}</dt><dd>{q.data.dangerSoon}</dd></div>
          <div><dt><Siren size={16} aria-hidden="true" />{t('near.sos')}</dt><dd>{q.data.sos24h}</dd></div>
          <div><dt><Building2 size={16} aria-hidden="true" />{t('near.hospitals')}</dt><dd>{q.data.hospitals}</dd></div>
        </dl>
      )}
    </section>
  )
}

/** Four tiles: the conditions that drive today's advice. */
export function Conditions({ household }: { household: Household }) {
  const { t, i18n } = useTranslation('citizen')
  const vp = useViewPoint(household)
  const air = useAir(vp)
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  return (
    <section aria-labelledby="cond-h" className={s.stackSm}>
      <div className={s.titleRow}>
        <h2 id="cond-h" className={s.h3}>{t('cond.title')}</h2>
        <InfoTip label={t('cond.about')}><p>{t('air.sourceNote', { time: air.data ? hhmm(air.data.fetchedAt) : '' })}</p></InfoTip>
      </div>
      <QueryView q={air} lines={2} empty={!air.data?.hours.some((h) => h.aqiIn != null)} emptyTitle={t('air.emptyTitle')} emptyText={t('air.emptyText')}>{() => {
        const hs = air.data!.hours
        const now = hs.find((h) => h.aqiIn != null)!
        const peak = hs.reduce((a, b) => ((b.aqiIn ?? 0) > (a.aqiIn ?? 0) ? b : a))
        const chill = now.windChillC ?? now.tempC
        const vis = now.visibilityM
        const coldTone: Level = chill == null ? 'safe' : chill <= 4 ? 'danger' : chill <= 8 ? 'high' : chill <= 12 ? 'caution' : 'safe'
        const fogTone: Level = vis == null ? 'safe' : vis < 200 ? 'danger' : vis < 500 ? 'high' : vis < 1000 ? 'caution' : 'safe'
        const day = new Date(peak.ts).toLocaleDateString(locale, { weekday: 'short' })
        const tiles: { I: typeof Wind; label: string; value: string; tone: Level; word: string }[] = [
          { I: Wind, label: t('cond.aqi'), value: String(now.aqiIn), tone: aqiTone(now.aqiIn)!, word: t(`air.band.${aqiTone(now.aqiIn)}`) },
          { I: Snowflake, label: t('cond.feels'), value: chill == null ? '–' : `${Math.round(chill)}°`, tone: coldTone, word: t(`cond.cold.${coldTone}`) },
          { I: vis != null && vis < 1000 ? CloudFog : Eye, label: t('cond.vis'), value: vis == null ? '–' : `${(vis / 1000).toFixed(1)} km`, tone: fogTone, word: t(`cond.fog.${fogTone}`) },
          { I: TrendingUp, label: t('cond.worst', { day }), value: String(peak.aqiIn), tone: aqiTone(peak.aqiIn)!, word: `${hhmm(peak.ts)}` },
        ]
        return (
          <ul className={n.tiles}>
            {tiles.map(({ I, label, value, tone, word }) => (
              <li key={label} className={cx(n.tile, s[tone])}>
                <span className={n.tileLabel}><I size={16} aria-hidden="true" />{label}</span>
                <span className={n.tileValue}>{value}</span>
                {I === TrendingUp ? <span className={s.small}>{word}</span> : <StatusMark tone={tone}>{word}</StatusMark>}
              </li>
            ))}
          </ul>
        )
      }}</QueryView>
    </section>
  )
}
