import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Map as MlMap, Marker, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { LocateFixed, Map as MapIcon, MapPin } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Combobox } from '@/components/arc/combobox/combobox'
import { s, icon } from '@/theme/kit'
import { DISTRICTS, STATES, districtOf, getPosition, nearestDistrict, round1km, type Pos } from './data'

setWorkerUrl(workerUrl)

export type Spot = { districtId: string; lat?: number; lon?: number; how?: 'gps' | 'map' | 'district' }

/** Click the map to drop a pin. The pin is rounded to ~1 km like every other location. */
function MapPick({ center, value, onPick }: { center: Pos; value?: Pos; onPick: (p: Pos) => void }) {
  const { t } = useTranslation('citizen')
  const el = useRef<HTMLDivElement>(null)
  const pin = useRef<Marker | null>(null)
  const map = useRef<MlMap | null>(null)
  const pick = useRef(onPick)
  useEffect(() => { pick.current = onPick })
  useEffect(() => {
    if (!el.current) return
    const m = new MlMap({
      container: el.current,
      style: { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap contributors' } },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }] },
      center: [center.lon, center.lat], zoom: 10, attributionControl: { compact: true },
    })
    m.on('click', (e) => pick.current(round1km({ lat: e.lngLat.lat, lon: e.lngLat.lng })))
    map.current = m
    return () => m.remove()
  }, [center.lat, center.lon])
  useEffect(() => {
    if (!map.current) return
    pin.current?.remove()
    pin.current = value ? new Marker({ color: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() }).setLngLat([value.lon, value.lat]).addTo(map.current) : null
  }, [value])
  return <div ref={el} className={s.mapBox} role="application" aria-label={t('loc.mapLabel')} />
}

/** GPS, area/district search, or a pin on the map. Always explains why we ask. */
export default function LocationPicker({ value, onChange, why = true }: { value: Spot; onChange: (v: Spot) => void; why?: boolean }) {
  const { t } = useTranslation('citizen')
  const [gps, setGps] = useState<'idle' | 'busy' | 'denied'>('idle')
  const [showMap, setShowMap] = useState(false)
  const d = districtOf(value.districtId)
  const locate = async () => {
    setGps('busy')
    const p = await getPosition()
    if (!p) return setGps('denied')
    const r = round1km(p)
    setGps('idle')
    onChange({ ...r, districtId: nearestDistrict(r).districtId, how: 'gps' })
  }
  const options = DISTRICTS.map((x) => {
    const st = STATES.find((y) => y.stateId === x.stateId)?.name ?? ''
    return { value: x.districtId, label: `${x.name}, ${st}`, keywords: [st, x.districtId] }
  })
  const pt = value.lat != null && value.lon != null ? { lat: value.lat, lon: value.lon } : undefined
  return (
    <div className={s.stack}>
      {why && <p className={s.small}>{t('loc.why')}</p>}
      <Button type="button" variant="secondary" size="lg" loading={gps === 'busy'} onClick={locate}>
        <LocateFixed {...icon} />{t('loc.gps')}
      </Button>
      {gps === 'denied' && <p role="status" className={s.small}>{t('loc.denied')}</p>}
      <Combobox label={t('loc.search')} description={t('loc.searchHelp')} placeholder={t('loc.searchPlaceholder')} emptyMessage={t('loc.noMatch')}
        options={options} value={value.districtId}
        onValueChange={(id) => { if (districtOf(id)) onChange({ districtId: id, how: 'district' }) }} />
      <div className={s.stackSm}>
        <Button type="button" variant="ghost" aria-expanded={showMap} onClick={() => setShowMap((x) => !x)}>
          <MapIcon {...icon} />{showMap ? t('loc.hideMap') : t('loc.pickOnMap')}
        </Button>
        {showMap && (
          <>
            <p className={s.small}>{t('loc.mapHelp')}</p>
            <MapPick center={pt ?? { lat: d?.lat ?? 26.45, lon: d?.lon ?? 80.33 }} value={pt}
              onPick={(p) => onChange({ ...p, districtId: nearestDistrict(p).districtId, how: 'map' })} />
          </>
        )}
      </div>
      {d && (
        <p role="status" className={s.row} style={{ margin: 0, color: 'var(--foreground)' }}>
          <MapPin {...icon} color="var(--accent)" />
          <span>
            {pt ? t('loc.chosenPoint', { district: d.name, lat: pt.lat.toFixed(2), lon: pt.lon.toFixed(2) }) : t('loc.chosenDistrict', { district: d.name })}
          </span>
        </p>
      )}
    </div>
  )
}
