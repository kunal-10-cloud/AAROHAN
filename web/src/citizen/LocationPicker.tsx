import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Map as MlMap, Marker, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { LocateFixed, MapPin, Search } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { InfoTip, s, icon } from '@/theme/kit'
import { districtOf, nearestDistrict, type Pos } from './data'
import lp from './LocationPicker.module.css'

setWorkerUrl(workerUrl)

export type Spot = { districtId: string; lat?: number; lon?: number; placeName?: string; how?: 'gps' | 'map' | 'search' | 'district' }

type Hit = { id: number; label: string; place: string; lat: number; lon: number }

/** Name a place from an OSM address: locality first, then its city. */
function shortName(a: Record<string, string>, fallback = ''): string {
  const local = a.suburb ?? a.neighbourhood ?? a.quarter ?? a.village ?? a.hamlet ?? a.town ?? a.city_district
  const city = a.city ?? a.town ?? a.county ?? a.state_district
  return [local, city, local || city ? null : fallback].filter((x, i, xs) => x && xs.indexOf(x) === i).join(', ').slice(0, 80)
}

/** Locality, town or district search with coordinates. shortcut: OpenStreetMap Nominatim, debounced to respect its
 *  1 request/second policy; move to a server-side geocoder with caching if traffic grows. */
function usePlaceSearch(q: string, lang: string) {
  const [term, setTerm] = useState(q)
  useEffect(() => { const h = setTimeout(() => setTerm(q.trim()), 500); return () => clearTimeout(h) }, [q])
  return useQuery({
    queryKey: ['geo', term, lang], enabled: term.length >= 3, staleTime: 3_600_000,
    queryFn: async () => {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=in&limit=8&accept-language=${lang === 'hi' ? 'hi' : 'en'}&q=${encodeURIComponent(term)}`)
      if (!r.ok) throw new Error(String(r.status))
      const rows = (await r.json()) as { place_id: number; lat: string; lon: string; name?: string; address?: Record<string, string> }[]
      return rows.map((x): Hit => {
        const a = x.address ?? {}
        const label = [x.name, a.city ?? a.town ?? a.county, a.state].filter((y, i, ys) => y && ys.indexOf(y) === i).join(', ')
        // The list shows what was found (a landmark is fine); home is saved as its locality.
        return { id: x.place_id, label: label.slice(0, 80), place: shortName(a, label), lat: Number(x.lat), lon: Number(x.lon) }
      })
    },
  })
}

/** "Govind Nagar, Kanpur" for a point. shortcut: OpenStreetMap Nominatim (1 request/s policy); move to a server-side geocoder if traffic grows. */
async function placeName(p: Pos, lang: string): Promise<string | undefined> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&lat=${p.lat}&lon=${p.lon}&accept-language=${lang === 'hi' ? 'hi' : 'en'}`)
    return shortName((await r.json()).address ?? {}) || undefined
  } catch {
    return undefined
  }
}

/** Map with a draggable pin: the family confirms or fine-tunes where home is. */
function PinMap({ value, onMove }: { value: Pos; onMove: (p: Pos) => void }) {
  const { t } = useTranslation('citizen')
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<MlMap | null>(null)
  const pin = useRef<Marker | null>(null)
  const move = useRef(onMove)
  const start = useRef(value)
  useEffect(() => { move.current = onMove })
  useEffect(() => {
    if (!el.current) return
    const v = start.current
    const m = new MlMap({
      container: el.current,
      style: { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap contributors' } },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }] },
      center: [v.lon, v.lat], zoom: 14, attributionControl: { compact: true }, dragRotate: false,
    })
    const color = getComputedStyle(document.documentElement).getPropertyValue('--accent-strong').trim() || '#0f766e'
    const p = new Marker({ color, draggable: true }).setLngLat([v.lon, v.lat]).addTo(m)
    p.on('dragend', () => { const ll = p.getLngLat(); move.current({ lat: ll.lat, lon: ll.lng }) })
    m.on('click', (e) => { p.setLngLat(e.lngLat); move.current({ lat: e.lngLat.lat, lon: e.lngLat.lng }) })
    map.current = m
    pin.current = p
    return () => m.remove()
  }, [])
  useEffect(() => {
    const ll = pin.current?.getLngLat()
    if (!ll || (Math.abs(ll.lat - value.lat) < 1e-6 && Math.abs(ll.lng - value.lon) < 1e-6)) return
    pin.current!.setLngLat([value.lon, value.lat])
    map.current?.easeTo({ center: [value.lon, value.lat], zoom: 14, duration: 400 })
  }, [value.lat, value.lon])
  return <div ref={el} className={lp.map} role="application" aria-label={t('loc.mapLabel')} />
}

/** GPS (high accuracy), place search with coordinates, and a pin to confirm. Always ends in a named point. */
export default function LocationPicker({ value, onChange, why = true }: { value: Spot; onChange: (v: Spot) => void; why?: boolean }) {
  const { t, i18n } = useTranslation('citizen')
  const lang = i18n.language
  const [gps, setGps] = useState<'idle' | 'busy' | 'denied'>('idle')
  const [accuracy, setAccuracy] = useState<number | null>(null)
  const [q, setQ] = useState('')
  const hits = usePlaceSearch(q, lang)
  const pt = value.lat != null && value.lon != null ? { lat: value.lat, lon: value.lon } : null

  const choose = async (p: Pos, how: Spot['how'], name?: string) => {
    const next: Spot = { lat: p.lat, lon: p.lon, districtId: nearestDistrict(p).districtId, how, placeName: name }
    onChange(next)
    if (!name) {
      const n = await placeName(p, lang)
      if (n) onChange({ ...next, placeName: n })
    }
  }
  const locate = () => {
    if (!navigator.geolocation) return setGps('denied')
    setGps('busy')
    navigator.geolocation.getCurrentPosition(
      (pos) => { setGps('idle'); setAccuracy(Math.round(pos.coords.accuracy)); choose({ lat: pos.coords.latitude, lon: pos.coords.longitude }, 'gps') },
      () => setGps('denied'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  }

  return (
    <div className={s.stack}>
      <div className={s.titleRow}>
        <Button type="button" size="lg" loading={gps === 'busy'} onClick={locate} className={lp.gps}><LocateFixed {...icon} />{t('loc.gps')}</Button>
        {why && <InfoTip label={t('loc.whyLabel')}><p>{t('loc.why')}</p></InfoTip>}
      </div>
      {gps === 'denied' && <p role="status" className={s.small}>{t('loc.denied')}</p>}

      <div className={lp.search}>
        <Input label={t('loc.search')} placeholder={t('loc.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)}
          autoComplete="off" aria-controls="loc-results" />
        {q.trim().length >= 3 && (
          <ul id="loc-results" className={lp.results} aria-label={t('loc.results')} aria-busy={hits.isFetching}>
            {hits.isError && <li className={s.small}>{t('loc.searchFailed')}</li>}
            {hits.data?.length === 0 && <li className={s.small}>{t('loc.noMatch')}</li>}
            {hits.data?.map((h) => (
              <li key={h.id}>
                <button type="button" className={lp.hit} onClick={() => { setQ(''); setAccuracy(null); choose({ lat: h.lat, lon: h.lon }, 'search', h.place) }}>
                  <Search size={16} aria-hidden="true" /><span>{h.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {pt ? (
        <div className={lp.confirm}>
          <p role="status" className={lp.chosen}>
            <MapPin {...icon} color="var(--accent-strong)" />
            <span>
              <strong>{value.placeName ?? t('loc.finding')}</strong>
              <span className={s.small}>{districtOf(value.districtId)?.name}{accuracy ? ` · ${t('loc.accuracy', { m: accuracy })}` : ''}</span>
            </span>
          </p>
          <PinMap value={pt} onMove={(p) => { setAccuracy(null); choose(p, 'map') }} />
          <p className={s.small}>{t('loc.dragHelp')}</p>
        </div>
      ) : (
        <p className={s.small}>{t('loc.pickFirst')}</p>
      )}
    </div>
  )
}
