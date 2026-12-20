import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { DISTRICTS, ago, btn, btnGhost, btnPrimary, focus, getPosition, input, type Household } from './data'
import { useCareAccess, type CareHospital, type CareStatus } from './CareAccess'
import HospitalMap, { StatusPill } from './HospitalMap'
import PageAbout from '../shared/PageAbout'

type Pos = { lat: number; lon: number }
const FILTERS = ['icu', 'kids', 'oxygen', 'emergency', 'fresh'] as const
type Filter = (typeof FILTERS)[number]
const SORTS = ['nearest', 'beds', 'status'] as const
type Sort = (typeof SORTS)[number]
const RANK: Record<CareStatus, number> = { ok: 0, filling: 1, nearFull: 2, stale: 3 }
// shortcut: "emergency" is inferred from hospital type; upgrade when the hospital CSV carries a 24x7 casualty flag.
const EMERGENCY_TYPES = new Set(['government', 'district_hospital', 'medical_college', 'chc'])
const PAGE = 6
const MAX_KM = 100  // nearest-20 can reach other states when a district has few hospitals

const TEST: Record<Filter, (h: CareHospital) => boolean> = {
  icu: (h) => (h.capacity?.icuFree ?? 0) > 0,
  kids: (h) => h.capacity?.paedsFree != null,
  oxygen: (h) => h.capacity?.oxygenStatus === 'ok',
  emergency: (h) => EMERGENCY_TYPES.has(h.type),
  fresh: (h) => h.status !== 'stale',
}
const SORT: Record<Sort, (a: CareHospital, b: CareHospital) => number> = {
  nearest: (a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0),
  beds: (a, b) => (b.capacity?.bedsFree ?? -1) - (a.capacity?.bedsFree ?? -1),
  status: (a, b) => RANK[a.status] - RANK[b.status] || (a.distanceKm ?? 0) - (b.distanceKm ?? 0),
}

/** Geolocation, else the household's saved spot, else null (server falls back to district HQ).
 * Starts with home right away: a pending permission prompt can stall geolocation forever. */
export function useCenter(household: Household) {
  const [pos, setPos] = useState<Pos | null | undefined>(undefined)
  useEffect(() => { getPosition().then(setPos) }, [])
  const home = useMemo(() => (household.lat != null && household.lon != null ? { lat: household.lat, lon: household.lon } : null),
    [household.lat, household.lon])
  return { geo: pos, center: pos ?? home }
}

export default function Help({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const { geo } = useCenter(household)
  // Where to look: 'gps' (current position), 'home' (saved home, else its district centre) or another district id.
  const [near, setNear] = useState<string>('')
  const [text, setText] = useState('')
  const [filters, setFilters] = useState<Set<Filter>>(new Set())
  const [sort, setSort] = useState<Sort>('nearest')
  const [shown, setShown] = useState(PAGE)
  const [selected, setSelected] = useState<string | null>(null)
  const [showMap, setShowMap] = useState(false)

  const place = near || (geo ? 'gps' : 'home')
  const homeDistrict = DISTRICTS.find((d) => d.districtId === household.districtId)
  const district = place === 'home' || place === 'gps' ? undefined : DISTRICTS.find((d) => d.districtId === place)
  const where = place === 'gps' && geo ? geo
    : district ? { lat: district.lat, lon: district.lon }
    : household.lat != null && household.lon != null ? { lat: household.lat, lon: household.lon }
    : homeDistrict ? { lat: homeDistrict.lat, lon: homeDistrict.lon } : null
  const q = useCareAccess(household.householdId, where)
  const words = text.trim().toLowerCase()
  const list = useMemo(() => (q.data?.hospitals ?? [])
    .filter((h) => (h.distanceKm ?? 0) <= MAX_KM)
    .filter((h) => [...filters].every((f) => TEST[f](h)))
    .filter((h) => !words || `${h.name} ${h.address ?? ''}`.toLowerCase().includes(words))
    .sort(SORT[sort]), [q.data, filters, words, sort])

  const visible = useMemo(() => list.slice(0, shown), [list, shown])
  const toggle = (f: Filter) => setFilters((s) => {
    const n = new Set(s)
    if (!n.delete(f)) n.add(f)
    return n
  })
  const chip = (on: boolean) =>
    `inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-full border-2 px-4 text-sm font-semibold ${on ? 'border-amber-800 bg-amber-800 text-white' : 'border-stone-300 bg-white text-stone-800 hover:border-amber-700'} ${focus}`
  const mapPos = place === 'gps' ? geo ?? null : null

  return (
    <section className="space-y-4">
      <header>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 className="text-2xl font-bold">{t('find.title')}</h1><PageAbout /></div>
        <p className="text-sm text-stone-700" role="status">
          {district ? t('find.inDistrict', { name: district.name }) : place === 'gps' && geo ? t('help.byLocation') : t('find.byHomeIn', { name: homeDistrict?.name ?? household.districtId })}
        </p>
      </header>

      <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-3 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-semibold text-stone-800">{t('find.near')}
            <select className={input} value={place} onChange={(e) => { setNear(e.target.value); setShown(PAGE); setSelected(null) }}>
              {geo && <option value="gps">{t('find.nearGps')}</option>}
              <option value="home">{t('find.nearHome', { name: homeDistrict?.name ?? household.districtId })}</option>
              <optgroup label={t('find.otherDistrict')}>
                {[...DISTRICTS].sort((a, b) => a.name.localeCompare(b.name)).filter((d) => d.districtId !== household.districtId)
                  .map((d) => <option key={d.districtId} value={d.districtId}>{d.name}</option>)}
              </optgroup>
            </select>
          </label>
          <label className="block text-sm font-semibold text-stone-800">{t('find.search')}
            <input type="search" className={input} value={text} placeholder={t('find.searchHint')}
              onChange={(e) => { setText(e.target.value); setShown(PAGE) }} />
          </label>
        </div>
        <div role="group" aria-label={t('find.filters')} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={filters.has(f)} onClick={() => { toggle(f); setShown(PAGE) }} className={chip(filters.has(f))}>
              {filters.has(f) && <span aria-hidden="true">✓</span>}{t(`find.filter.${f}`)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm font-semibold text-stone-800"><span>{t('find.sortBy')}</span>
            <select className={`${input} mt-0 w-auto`} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              {SORTS.map((s) => <option key={s} value={s}>{t(`find.sort.${s}`)}</option>)}
            </select>
          </label>
          {q.data && <p className="text-sm text-stone-700" aria-live="polite">{t('find.count', { count: list.length })}</p>}
        </div>
      </div>

      <button type="button" onClick={() => setShowMap((v) => !v)} aria-pressed={showMap}
        className={`${btn} sticky top-2 z-10 w-full bg-stone-900 text-white shadow-lg lg:hidden`}>
        <span aria-hidden="true">{showMap ? '☰' : '🗺'}</span>&nbsp;{t(showMap ? 'find.showList' : 'find.showMap')}
      </button>

      {q.isError ? (
        <div role="alert" className="rounded-2xl border-2 border-red-700 bg-red-50 p-4 text-red-950">
          <p className="font-semibold">{t('find.error')}</p>
          <button className={`${btnGhost} mt-2`} onClick={() => q.refetch()}>{t('find.retry')}</button>
        </div>
      ) : !q.data ? <Skeletons /> : (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <div className={showMap ? 'hidden lg:block' : ''}>
            {list.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-400 bg-white p-6 text-center">
                <p className="font-semibold">{t('find.empty')}</p>
                <p className="mt-1 text-sm text-stone-700">{t('find.emptyHint')}</p>
                <button className={`${btnGhost} mt-3`} onClick={() => { setFilters(new Set()); setText('') }}>{t('find.clear')}</button>
              </div>
            ) : (
              <>
                <ul className="space-y-3">
                  {visible.map((h) => (
                    <HospitalCard key={h.hospitalId} h={h} selected={selected === h.hospitalId} onFocus={() => setSelected(h.hospitalId)} />
                  ))}
                </ul>
                {shown < list.length && (
                  <button className={`${btnGhost} mt-3 w-full`} onClick={() => setShown((n) => n + PAGE)}>
                    {t('find.more', { count: Math.min(PAGE, list.length - shown) })}
                  </button>
                )}
              </>
            )}
          </div>
          <div className={`${showMap ? '' : 'hidden'} lg:block`}>
            <div className="lg:sticky lg:top-4">
              <HospitalMap hospitals={visible} pos={mapPos} selected={selected} className="h-[70vh] lg:h-[min(560px,calc(100vh-6rem))]"
                onSelect={(id) => { setSelected(id); setShowMap(false); document.getElementById(`hc-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }} />
              <Legend />
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function Legend() {
  const { t } = useTranslation('citizen')
  return (
    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-stone-700">
      {(['ok', 'filling', 'nearFull', 'stale'] as CareStatus[]).map((s) => <StatusPill key={s} status={s} />)}
      <span>{t('find.legendBeds')}</span>
    </p>
  )
}

function Skeletons() {
  const { t } = useTranslation('citizen')
  return (
    <ul className="space-y-3" aria-busy="true" aria-label={t('find.loading')}>
      {[0, 1, 2].map((i) => (
        <li key={i} className="animate-pulse rounded-2xl border border-stone-200 bg-white p-4">
          <div className="h-5 w-2/3 rounded bg-stone-200" />
          <div className="mt-2 h-4 w-1/3 rounded bg-stone-200" />
          <div className="mt-4 grid grid-cols-3 gap-2"><div className="h-10 rounded bg-stone-200" /><div className="h-10 rounded bg-stone-200" /><div className="h-10 rounded bg-stone-200" /></div>
        </li>
      ))}
    </ul>
  )
}

function Meter({ label, value, max, warn }: { label: string; value: string | number; max?: number; warn?: boolean }) {
  const n = typeof value === 'number' ? value : null
  return (
    <div className="rounded-lg bg-stone-50 p-2">
      <dt className="text-xs text-stone-700">{label}</dt>
      <dd className={`text-lg font-bold ${warn ? 'text-red-800' : 'text-stone-900'}`}>{warn && <span aria-hidden="true">⚠ </span>}{value}</dd>
      {n != null && max ? <div className="mt-1 h-1.5 rounded bg-stone-200" aria-hidden="true"><div className="h-1.5 rounded bg-amber-700" style={{ width: `${Math.min(100, (n / max) * 100)}%` }} /></div> : null}
    </div>
  )
}

export function Sparkline({ outlook, className = 'h-8 w-24' }: { outlook: { date: string; ratio: number }[]; className?: string }) {
  const { t } = useTranslation('citizen')
  if (outlook.length < 2) return null
  const lo = 0.4
  const max = Math.max(1, ...outlook.map((o) => o.ratio))
  const y = (r: number) => 30 - (Math.max(0, r - lo) / (max - lo)) * 28
  const pts = outlook.map((o, i) => `${(i / (outlook.length - 1)) * 100},${y(o.ratio)}`).join(' ')
  const peak = outlook.reduce((a, b) => (b.ratio > a.ratio ? b : a))
  const y85 = y(0.85)
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className={className} role="img"
      aria-label={t('find.outlookLabel', { pct: Math.round(peak.ratio * 100), date: peak.date })}>
      <line x1="0" x2="100" y1={y85} y2={y85} stroke="#b91c1c" strokeDasharray="3 3" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <polyline points={pts} fill="none" stroke="#92400e" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function HospitalCard({ h, selected, onFocus }: { h: CareHospital; selected: boolean; onFocus: () => void }) {
  const { t, i18n } = useTranslation('citizen')
  const c = h.capacity
  const peak = h.outlook?.length ? Math.max(...h.outlook.map((o) => o.ratio)) : null
  return (
    <li id={`hc-${h.hospitalId}`} onMouseEnter={onFocus} onFocusCapture={onFocus}
      className={`rounded-2xl border-2 bg-white p-4 shadow-sm transition-shadow hover:shadow-md ${selected ? 'border-blue-700' : 'border-stone-200'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-snug">{h.name}</h2>
          <p className="text-sm text-stone-700">
            {t(`find.type.${h.type}`, { defaultValue: h.type.replace(/_/g, ' ') })}
            {h.distanceKm != null && <> · <strong>{t('help.km', { km: h.distanceKm.toFixed(1) })}</strong></>}
          </p>
        </div>
        <StatusPill status={h.status} />
      </div>
      {c ? (
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Meter label={t('help.beds')} value={c.bedsFree} max={Math.max(c.bedsFree, 50)} />
          <Meter label={t('help.icu')} value={c.icuFree} max={Math.max(c.icuFree, 10)} warn={c.icuFree === 0} />
          <Meter label={t('help.oxygen')} value={t(`help.oxygenStatus.${c.oxygenStatus}`)} warn={c.oxygenStatus !== 'ok'} />
        </dl>
      ) : <p className="mt-3 text-sm text-stone-700">{t('help.noCapacity')}</p>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-700">
        <span className="flex flex-wrap items-center gap-2">
          {c && <span>{t('find.updated', { ago: ago(c.lastShiftUpdate, i18n.language) })}</span>}
          {h.isDemoData && <span className="rounded border border-stone-500 bg-stone-100 px-1.5 py-0.5 font-semibold text-stone-800">{t('help.demo')}<span className="sr-only">: {t('help.demoHint')}</span></span>}
        </span>
        {h.outlook && peak != null && (
          <span className="flex items-center gap-1">
            <span>{t('find.outlook')}</span><Sparkline outlook={h.outlook} />
            <strong className={peak >= 0.85 ? 'text-red-800' : ''}>{t('find.peak', { pct: Math.round(peak * 100) })}</strong>
          </span>
        )}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <a href={`tel:${h.phone ?? h.emergencyPhone}`} className={btnPrimary} aria-label={`${t('help.call')} ${h.name}`}>
          <span aria-hidden="true">📞&nbsp;</span>{t('help.call')}</a>
        <a href={`https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lon}`} target="_blank" rel="noreferrer" className={btnGhost}
          aria-label={`${t('help.directions')}: ${h.name}`}>{t('help.directions')}</a>
        <Link to={`/citizen/hospitals/${h.hospitalId}`} className={btnGhost} aria-label={`${t('find.view')}: ${h.name}`}>{t('find.view')}</Link>
      </div>
    </li>
  )
}
