import { useEffect, useRef } from 'react'
import { AttributionControl, LngLatBounds, Map as MlMap, Marker, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { OxStatus } from './ui'

setWorkerUrl(workerUrl)

type Pos = { lat: number; lon: number }
export type MapHosp = Pos & { id: string; name: string; status?: OxStatus | 'none'; me?: boolean }

const ring = (p: Pos, km: number) => Array.from({ length: 65 }, (_, i) => {
  const a = (i / 64) * 2 * Math.PI
  return [p.lon + (km / (111.32 * Math.cos((p.lat * Math.PI) / 180))) * Math.cos(a), p.lat + (km / 110.57) * Math.sin(a)] as [number, number]
})

/** OSM map of hospitals; optional ring of `km` around `center`. Decorative: the same facts are listed in text next to it. */
export default function HospMap({ center, hospitals, km, label }: { center: Pos; hospitals: MapHosp[]; km?: number; label: string }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!el.current) return
    const accent = getComputedStyle(el.current).getPropertyValue('--hx-accent').trim() || '#2b7bb9'
    const m = new MlMap({
      container: el.current,
      style: {
        version: 8,
        sources: {
          base: { type: 'raster', tileSize: 256, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], attribution: '© OpenStreetMap contributors' },
          ...(km ? { ring: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring(center, km)] } } } } : {}),
        },
        layers: [
          { id: 'base', type: 'raster', source: 'base', paint: { 'raster-saturation': -0.6, 'raster-contrast': -0.1 } },
          ...(km ? [
            { id: 'ring-fill', type: 'fill' as const, source: 'ring', paint: { 'fill-color': accent, 'fill-opacity': 0.12 } },
            { id: 'ring-line', type: 'line' as const, source: 'ring', paint: { 'line-color': accent, 'line-width': 1.5, 'line-dasharray': [3, 2] } },
          ] : []),
        ],
      },
      center: [center.lon, center.lat], zoom: 10, dragRotate: false, attributionControl: false, cooperativeGestures: true,
    })
    m.addControl(new AttributionControl({ compact: true }), 'bottom-right')
    const b = new LngLatBounds()
    if (km) ring(center, km).forEach((c) => b.extend(c))
    for (const h of hospitals) {
      const d = document.createElement('div')
      d.className = 'hx-mpin'
      d.dataset.status = h.status ?? 'none'
      if (h.me) d.dataset.me = 'true'
      d.title = h.name
      new Marker({ element: d }).setLngLat([h.lon, h.lat]).addTo(m)
      b.extend([h.lon, h.lat])
    }
    const fit = () => { if (!b.isEmpty()) m.fitBounds(b, { padding: 28, duration: 0, maxZoom: 13 }) }
    fit()
    const ro = new ResizeObserver(() => { m.resize(); fit() })
    ro.observe(el.current)
    return () => { ro.disconnect(); m.remove() }
  }, [center.lat, center.lon, hospitals, km])
  return <div ref={el} className="hx-map" role="img" aria-label={label} />
}
