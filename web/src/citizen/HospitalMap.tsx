import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { LngLatBounds, Map as MlMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useCareAccess, type CareStatus } from './CareAccess'
import type { Household } from './data'

const STYLE: Record<CareStatus, { cls: string; icon: string }> = {
  ok: { cls: 'bg-green-700 text-white', icon: '✓' },
  filling: { cls: 'bg-amber-400 text-stone-950', icon: '!' },
  nearFull: { cls: 'bg-red-700 text-white', icon: '⚠' },
  stale: { cls: 'bg-stone-500 text-white', icon: '?' },
}

export default function HospitalMap({ household, pos }: { household: Household; pos: { lat: number; lon: number } | null }) {
  const { t } = useTranslation('citizen')
  const q = useCareAccess(household.householdId, pos)
  const el = useRef<HTMLDivElement>(null)
  const hs = q.data?.hospitals

  useEffect(() => {
    if (!el.current || !hs?.length) return
    const map = new MlMap({
      container: el.current,
      style: {
        version: 8,
        sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256,
          attribution: '© OpenStreetMap contributors' } },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
      },
      center: pos ? [pos.lon, pos.lat] : [hs[0].lon, hs[0].lat],
      zoom: 11,
      attributionControl: { compact: false },
    })
    const bounds = new LngLatBounds()
    for (const h of hs) {
      const m = document.createElement('div')
      m.className = `rounded-full border-2 border-white px-2 py-0.5 text-xs font-bold shadow ${STYLE[h.status].cls}`
      m.textContent = `${STYLE[h.status].icon} ${t(`care.status.${h.status}`)}`
      m.title = h.name
      new Marker({ element: m }).setLngLat([h.lon, h.lat]).addTo(map)
      bounds.extend([h.lon, h.lat])
    }
    if (pos) bounds.extend([pos.lon, pos.lat])
    map.fitBounds(bounds, { padding: 50, maxZoom: 14, duration: 0 })
    return () => map.remove()
  }, [hs, pos, t])

  if (!hs?.length) return null
  const summary = hs.map((h) => `${h.name}: ${t(`care.status.${h.status}`)}`).join('; ')
  return (
    <figure>
      {/* The list below is the accessible view; the map gets a one-line text alternative. */}
      <div ref={el} role="img" aria-label={t('care.mapLabel', { summary })} className="h-72 w-full overflow-hidden rounded-2xl border border-amber-200" />
      <figcaption className="mt-2 flex flex-wrap gap-2 text-xs">
        {(Object.keys(STYLE) as CareStatus[]).map((s) => (
          <span key={s} className={`rounded-full px-2 py-0.5 font-bold ${STYLE[s].cls}`}><span aria-hidden="true">{STYLE[s].icon} </span>{t(`care.status.${s}`)}</span>
        ))}
      </figcaption>
    </figure>
  )
}
