import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { LngLatBounds, Map as MlMap, Marker, Popup, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { CareHospital, CareStatus } from './CareAccess'

// maplibre finds its worker next to its own module, which Vite's pre-bundle and build both move; point at it explicitly.
setWorkerUrl(workerUrl)

const STATUS_STYLE: Record<CareStatus, { cls: string; icon: string }> = {
  ok: { cls: 'bg-green-700 text-white', icon: '✓' },
  filling: { cls: 'bg-amber-400 text-stone-950', icon: '!' },
  nearFull: { cls: 'bg-red-700 text-white', icon: '⚠' },
  stale: { cls: 'bg-stone-600 text-white', icon: '?' },
}

type Props = {
  hospitals: CareHospital[]
  pos: { lat: number; lon: number } | null
  selected?: string | null
  onSelect?: (hospitalId: string) => void
  className?: string
  /** Text for a popup over the selected hospital; no popup when absent. */
  popup?: (h: CareHospital) => string
}

export default function HospitalMap({ hospitals: hs, pos, selected, onSelect, className = 'h-72', popup }: Props) {
  const { t } = useTranslation('citizen')
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<MlMap | null>(null)
  const markers = useRef(new Map<string, HTMLElement>())
  const pick = useRef(onSelect)
  useEffect(() => { pick.current = onSelect })

  useEffect(() => {
    if (!el.current || !hs.length) return
    const m = new MlMap({
      container: el.current,
      style: {
        version: 8,
        sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256,
          attribution: '© OpenStreetMap contributors' } },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
      },
      center: pos ? [pos.lon, pos.lat] : [hs[0].lon, hs[0].lat],
      zoom: 11,
      attributionControl: { compact: true },
    })
    const bounds = new LngLatBounds()
    const ms = markers.current
    ms.clear()
    for (const h of hs) {
      // Markers are mouse shortcuts; the list is the keyboard and screen-reader path, so they stay out of tab order.
      const d = document.createElement('div')
      d.className = `cursor-pointer rounded-full border-2 border-white px-2 py-0.5 text-xs font-bold shadow ${STATUS_STYLE[h.status].cls}`
      d.textContent = `${STATUS_STYLE[h.status].icon} ${h.capacity ? h.capacity.bedsFree : '–'}`
      d.title = `${h.name}: ${t(`care.status.${h.status}`)}`
      d.addEventListener('click', () => pick.current?.(h.hospitalId))
      ms.set(h.hospitalId, d)
      new Marker({ element: d }).setLngLat([h.lon, h.lat]).addTo(m)
      bounds.extend([h.lon, h.lat])
    }
    if (pos) {
      const me = document.createElement('div')
      me.className = 'size-4 rounded-full border-2 border-white bg-blue-700 shadow'
      me.title = t('find.you')
      new Marker({ element: me }).setLngLat([pos.lon, pos.lat]).addTo(m)
      bounds.extend([pos.lon, pos.lat])
    }
    m.fitBounds(bounds, { padding: 50, maxZoom: 14, duration: 0 })
    // The map may mount hidden (mobile list view) or before layout settles: refit whenever it gets a real size.
    const ro = new ResizeObserver(([e]) => {
      if (!e.contentRect.width) return
      m.resize()
      m.fitBounds(bounds, { padding: 50, maxZoom: 14, duration: 0 })
    })
    ro.observe(el.current)
    map.current = m
    return () => { ro.disconnect(); m.remove(); map.current = null }
  }, [hs, pos, t])

  useEffect(() => {
    for (const [id, d] of markers.current) {
      const on = id === selected
      d.style.outline = on ? '4px solid #1d4ed8' : ''
      d.style.zIndex = on ? '10' : ''
      d.style.fontSize = on ? '0.875rem' : ''
    }
    const h = hs.find((x) => x.hospitalId === selected)
    if (!h || !map.current) return
    map.current.easeTo({ center: [h.lon, h.lat], duration: 400 })
    if (!popup) return
    const box = document.createElement('div')
    const b = document.createElement('strong')
    b.textContent = h.name
    box.append(b, document.createElement('br'), popup(h))
    const p = new Popup({ closeButton: false, offset: 18, maxWidth: '260px' }).setLngLat([h.lon, h.lat]).setDOMContent(box).addTo(map.current)
    return () => { p.remove() }
  }, [selected, hs, popup])

  if (!hs.length) return null
  const summary = hs.map((h) => `${h.name}: ${t(`care.status.${h.status}`)}`).join('; ')
  return (
    // The list is the accessible view; the map gets a one-line text alternative.
    <div ref={el} role="img" aria-label={t('care.mapLabel', { summary })}
      className={`w-full overflow-hidden rounded-2xl border border-stone-200 ${className}`} />
  )
}

export function StatusPill({ status }: { status: CareStatus }) {
  const { t } = useTranslation('citizen')
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-bold ${STATUS_STYLE[status].cls}`}>
      <span aria-hidden="true">{STATUS_STYLE[status].icon}</span>{t(`care.status.${status}`)}
    </span>
  )
}
