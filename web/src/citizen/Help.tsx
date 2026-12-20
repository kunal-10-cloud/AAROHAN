import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowRight, Baby, BedDouble, Building2, ChevronRight, CircleCheck, CircleHelp, Clock, Hospital as HospitalIcon, MapPin,
  RefreshCw, Search, Wind, type LucideIcon,
} from 'lucide-react'
import { DISTRICTS, ago, getPosition, kmBetween, type Household } from './data'
import { useCareAccess, type CareHospital } from './CareAccess'
import HospitalMap from './HospitalMap'
import PageAbout from '../shared/PageAbout'
import './help.css'

type Pos = { lat: number; lon: number }
type Filter = 'icu' | 'kids' | 'oxygen'
type Sort = 'nearest' | 'icu'
const PAGE = 6
const MAX_KM = 100  // nearest-20 can reach other states when a district has few hospitals

const FILTER: Record<Filter, { icon: LucideIcon; test: (h: CareHospital) => boolean }> = {
  icu: { icon: BedDouble, test: (h) => (h.capacity?.icuFree ?? 0) > 0 },
  kids: { icon: Baby, test: (h) => (h.capacity?.paedsFree ?? 0) > 0 },
  oxygen: { icon: Wind, test: (h) => h.capacity?.oxygenStatus === 'ok' },
}
const SORT: Record<Sort, (a: CareHospital, b: CareHospital) => number> = {
  nearest: (a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0),
  icu: (a, b) => (b.capacity?.icuFree ?? -1) - (a.capacity?.icuFree ?? -1) || (a.distanceKm ?? 0) - (b.distanceKm ?? 0),
}

/** Badge from the server's capacity status; "ICU free" only when the hospital reports a free ICU bed. */
type Badge = 'icu' | 'beds' | 'filling' | 'nearFull' | 'stale'
const BADGE: Record<Badge, { tone: string; icon: LucideIcon }> = {
  icu: { tone: 'ok', icon: CircleCheck }, beds: { tone: 'ok', icon: CircleCheck }, filling: { tone: 'warn', icon: Clock },
  nearFull: { tone: 'crit', icon: AlertTriangle }, stale: { tone: 'neutral', icon: CircleHelp },
}
const badgeOf = (h: CareHospital): Badge =>
  h.status === 'ok' ? ((h.capacity?.icuFree ?? 0) > 0 ? 'icu' : 'beds') : h.status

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
  const { t, i18n } = useTranslation('citizen')
  const { geo } = useCenter(household)
  // Draft fields apply on Search; chips and sort apply at once.
  const [near, setNear] = useState('')      // 'gps', 'home' or a district id; '' = gps when available, else home
  const [draftNear, setDraftNear] = useState('')
  const [text, setText] = useState('')
  const [draftText, setDraftText] = useState('')
  const [filters, setFilters] = useState<Set<Filter>>(new Set())
  const [sort, setSort] = useState<Sort>('nearest')
  const [shown, setShown] = useState(PAGE)
  const [selected, setSelected] = useState<string | null>(null)

  const place = near || (geo ? 'gps' : 'home')
  const homeDistrict = DISTRICTS.find((d) => d.districtId === household.districtId)
  const district = place === 'home' || place === 'gps' ? undefined : DISTRICTS.find((d) => d.districtId === place)
  const where = useMemo(() => (place === 'gps' && geo ? geo
    : district ? { lat: district.lat, lon: district.lon }
    : household.lat != null && household.lon != null ? { lat: household.lat, lon: household.lon }
    : homeDistrict ? { lat: homeDistrict.lat, lon: homeDistrict.lon } : null), [place, geo, district, household.lat, household.lon, homeDistrict])
  const q = useCareAccess(household.householdId, where)
  const words = text.trim().toLowerCase()
  // Distance from the chosen point by haversine, so list, sort and map agree.
  const all = useMemo(() => (q.data?.hospitals ?? []).map((h) => (where ? { ...h, distanceKm: kmBetween(where, h) } : h))
    .filter((h) => (h.distanceKm ?? 0) <= MAX_KM), [q.data, where])
  const chips = (Object.keys(FILTER) as Filter[]).filter((f) => f !== 'kids' || all.some((h) => h.capacity?.paedsFree != null))
  const list = useMemo(() => all
    .filter((h) => [...filters].every((f) => FILTER[f].test(h)))
    .filter((h) => !words || `${h.name} ${h.address ?? ''}`.toLowerCase().includes(words))
    .sort(SORT[sort]), [all, filters, words, sort])
  const visible = useMemo(() => list.slice(0, shown), [list, shown])
  const toggle = (f: Filter) => { setShown(PAGE); setFilters((s) => { const n = new Set(s); if (!n.delete(f)) n.add(f); return n }) }
  const km = (h: CareHospital) => t('uc.find.km', { km: (h.distanceKm ?? 0).toFixed(1) })
  const popup = useCallback((h: CareHospital) =>
    `${t('uc.find.km', { km: (h.distanceKm ?? 0).toFixed(1) })} · ${t(`uc.find.badge.${badgeOf(h)}`)}`, [t])
  const search = (e: React.FormEvent) => {
    e.preventDefault()
    setNear(draftNear); setText(draftText); setShown(PAGE); setSelected(null)
  }

  return (
    <div className="hx-page uc-find">
      <header className="uc-findhead">
        <span className="uc-findicon" aria-hidden><HospitalIcon size={34} /></span>
        <div>
          <h1>{t('find.title')}<PageAbout /></h1>
          <p className="hx-muted">{t('uc.find.sub')}</p>
        </div>
      </header>

      <section className="hx-panel uc-search" aria-label={t('uc.find.searchLabel')}>
        <form onSubmit={search} className="uc-searchrow">
          <div className="hx-field">
            <label htmlFor="uc-near"><MapPin size={16} aria-hidden />{t('uc.find.location')}</label>
            <select id="uc-near" className="hx-select" value={draftNear || place} onChange={(e) => setDraftNear(e.target.value)}>
              {geo && <option value="gps">{t('uc.find.myLocation')}</option>}
              <option value="home">{t('uc.find.home', { name: household.placeName ?? homeDistrict?.name ?? household.districtId })}</option>
              <optgroup label={t('find.otherDistrict')}>
                {[...DISTRICTS].sort((a, b) => a.name.localeCompare(b.name)).filter((d) => d.districtId !== household.districtId)
                  .map((d) => <option key={d.districtId} value={d.districtId}>{d.name}</option>)}
              </optgroup>
            </select>
          </div>
          <div className="hx-field">
            <label htmlFor="uc-name"><Search size={16} aria-hidden />{t('uc.find.name')}</label>
            <input id="uc-name" type="search" className="hx-input" value={draftText} placeholder={t('uc.find.namePh')} onChange={(e) => setDraftText(e.target.value)} />
          </div>
          <button type="submit" className="hx-btn hx-btn--primary hx-btn--lg"><Search size={18} aria-hidden />{t('uc.find.search')}</button>
        </form>
        <div className="uc-chiprow">
          <div role="group" aria-label={t('find.filters')} className="uc-chips">
            {chips.map((f) => {
              const I = FILTER[f].icon
              return (
                <button key={f} type="button" aria-pressed={filters.has(f)} onClick={() => toggle(f)} className="uc-fchip">
                  <I size={18} aria-hidden />{t(`find.filter.${f}`)}
                </button>
              )
            })}
          </div>
          <label className="uc-sort"><span>{t('uc.find.sortBy')}</span>
            <select className="hx-select" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="nearest">{t('uc.find.sort.nearest')}</option>
              <option value="icu">{t('uc.find.sort.icu')}</option>
            </select>
          </label>
        </div>
      </section>

      <div className="uc-findgrid">
        <section className="hx-panel" aria-labelledby="uc-list-t">
          <header>
            <h2 id="uc-list-t"><Building2 size={20} aria-hidden className="uc-acc" />
              {district ? t('find.inDistrict', { name: district.name }) : t('uc.find.near')}
              {q.data && <span className="hx-muted num" aria-live="polite">({list.length})</span>}
            </h2>
            {q.data && (
              <button type="button" className="hx-btn hx-btn--ghost uc-upd" onClick={() => q.refetch()} disabled={q.isFetching}>
                <RefreshCw size={16} aria-hidden />{t('uc.find.updated', { ago: ago(new Date(q.dataUpdatedAt).toISOString(), i18n.language) })}
              </button>
            )}
          </header>
          {q.isError ? (
            <div role="alert" className="hx-pad">
              <p>{t('find.error')}</p>
              <button type="button" className="hx-btn" onClick={() => q.refetch()}>{t('find.retry')}</button>
            </div>
          ) : !q.data ? (
            <p className="hx-pad hx-muted" aria-busy="true">{t('find.loading')}</p>
          ) : list.length === 0 ? (
            <div className="hx-pad">
              <p><b>{t('find.empty')}</b></p>
              <p className="hx-small hx-muted">{t('find.emptyHint')}</p>
              <button type="button" className="hx-btn" onClick={() => { setFilters(new Set()); setText(''); setDraftText('') }}>{t('find.clear')}</button>
            </div>
          ) : (
            <>
              <ul className="uc-hlist">
                {visible.map((h) => {
                  const b = badgeOf(h), B = BADGE[b]
                  return (
                    <li key={h.hospitalId} id={`uc-h-${h.hospitalId}`}>
                      <Link to={`/citizen/hospitals/${h.hospitalId}`} className="uc-hrow" aria-current={selected === h.hospitalId ? 'true' : undefined}
                        onMouseEnter={() => setSelected(h.hospitalId)} onFocus={() => setSelected(h.hospitalId)}>
                        <span className="uc-hicon" aria-hidden><Building2 size={22} /></span>
                        <span className="uc-hmain">
                          <b>{h.name}</b>
                          <span className="hx-small hx-muted"><MapPin size={14} aria-hidden />{km(h)}
                            {h.isDemoData && <span className="hx-badge" title={t('help.demoHint')}>{t('help.demo')}</span>}</span>
                        </span>
                        <span className="hx-chip" data-tone={B.tone}><B.icon size={15} aria-hidden />{t(`uc.find.badge.${b}`)}</span>
                        <ChevronRight size={20} aria-hidden className="hx-muted" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
              {shown < list.length && (
                <p className="hx-pad uc-more">
                  <button type="button" className="hx-btn hx-btn--ghost uc-viewall" onClick={() => setShown(list.length)}>
                    {t('uc.find.viewAll', { count: list.length })}<ArrowRight size={16} aria-hidden />
                  </button>
                </p>
              )}
            </>
          )}
        </section>
        <div className="hx-panel uc-mapwrap">
          <HospitalMap hospitals={visible} pos={place === 'gps' ? geo ?? null : null} selected={selected} popup={popup} className="uc-map"
            onSelect={(id) => { setSelected(id); document.getElementById(`uc-h-${id}`)?.scrollIntoView({ block: 'nearest' }) }} />
        </div>
      </div>
    </div>
  )
}
