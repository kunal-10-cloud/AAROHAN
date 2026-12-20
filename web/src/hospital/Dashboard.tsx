import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../shared/api'
import { getSession } from '../shared/auth'

// Same query keys/URLs as Board and Catchment so react-query shares one fetch.
type Cat = 'resp' | 'cardiac' | 'paeds'
type FPoint = { date: string; category: Cat; expected: number; capacityRatio?: number | null; drivers: string[] }
type Bed = { occupied: number; free: number }
export type ShiftRow = {
  ts: string; shift: string; beds: Record<string, Bed>; icu: { free: number; ventilatorsFree: number }
  oxygen: { status: 'ok' | 'low' | 'critical'; cylindersFull: number }; supplies?: Record<string, number>; isSynthetic: boolean
}

const id = () => getSession()?.scopeId ?? ''
export const card = 'wf-panel wf-pad'
const useForecast = () => useQuery({ queryKey: ['forecast', id()], queryFn: () => api<{ series: FPoint[] }>(`/forecast/hospitals/${id()}?days=7`) })
export const useUpdates = () => useQuery({ queryKey: ['updates', id()], queryFn: () => api<{ items: ShiftRow[] }>(`/hospitals/${id()}/updates?days=14`) })

export type Badge = 'real' | 'modelled' | 'estimated' | 'demo'
export function DataBadge({ kind }: { kind: Badge }) {
  const { t } = useTranslation('hospital')
  return <span className="shrink-0 rounded-full border border-stone-400 bg-stone-50 px-2 py-0.5 text-xs font-medium text-stone-800">{t(`badge_${kind}`)}</span>
}

const Skeleton = ({ h = 'h-24' }: { h?: string }) => <div role="status" aria-label="…" className={`${h} animate-pulse rounded-xl bg-stone-200 motion-reduce:animate-none`} />

/** Arrow plus a word, so direction never relies on colour alone. `goodUp` says whether up is good news. */
function Delta({ diff, goodUp, unit = '' }: { diff: number | null; goodUp: boolean; unit?: string }) {
  const { t } = useTranslation('hospital')
  if (diff == null) return <span className="text-sm text-stone-700">{t('kpi_noCompare')}</span>
  const r = Math.round(diff * 10) / 10
  const good = r === 0 ? null : (r > 0) === goodUp
  const cls = good == null ? 'text-stone-700' : good ? 'text-green-800' : 'text-red-800'
  return <span className={`text-sm font-semibold ${cls}`}>{r > 0 ? '▲' : r < 0 ? '▼' : '■'} {t(r > 0 ? 'up' : r < 0 ? 'down' : 'same')} {Math.abs(r)}{unit}</span>
}


const DRIVERS = [['air', /air|aqi|pollution/i], ['cold', /cold/i], ['flu', /flu/i]] as const
const driverKeys = (ds: string[]) => DRIVERS.filter(([, re]) => ds.some((d) => re.test(d))).map(([k]) => k)

/** Per category: first vs last day of the 7-day forecast, total expected, drivers. */
export function illness(series: FPoint[]) {
  // No ratio for a category while others have one = the hospital has no beds of that kind: hide it, don't show "0 expected".
  const has = (c: Cat) => series.some((p) => p.category === c && p.capacityRatio != null)
  return (['resp', 'cardiac', 'paeds'] as Cat[]).filter((c) => has(c) || !series.some((p) => p.capacityRatio != null)).map((c) => {
    const xs = series.filter((p) => p.category === c).sort((a, b) => a.date.localeCompare(b.date))
    const first = xs[0]?.expected ?? 0, last = xs.at(-1)?.expected ?? 0
    return { c, total: Math.round(xs.reduce((s, p) => s + p.expected, 0)), pct: first ? Math.round(((last - first) / first) * 100) : null, daily: xs.map((p) => p.expected), drivers: driverKeys(xs.flatMap((p) => p.drivers)) }
  })
}

export function IllnessRising() {
  const { t } = useTranslation('hospital')
  const q = useForecast()
  const rows = illness(q.data?.series ?? [])
  return (
    <section className={card} aria-labelledby="ill-h">
      <div className="flex items-start justify-between gap-2"><h3 id="ill-h" className="text-lg font-semibold">{t('ill_title')}</h3><DataBadge kind="estimated" /></div>
      <p className="text-sm text-stone-700">{t('ill_help')}</p>
      {q.isLoading && <div className="mt-3 space-y-2"><Skeleton h="h-14" /><Skeleton h="h-14" /><Skeleton h="h-14" /></div>}
      {q.isError && <p role="alert" className="mt-2 text-red-800">{t('error')} <button className="inline-flex min-h-11 items-center underline" onClick={() => q.refetch()}>{t('retry')}</button></p>}
      {q.isSuccess && !q.data.series.length && <p className="mt-2">{t('noForecast')}</p>}
      {q.isSuccess && q.data.series.length > 0 && (
        <ul className="mt-3 divide-y divide-stone-200">
          {rows.map((r) => {
            const top = Math.max(1, ...r.daily)
            return (
              <li key={r.c} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[1fr_6rem_auto_7rem]">
                <div>
                  <p className="font-semibold">{t(`sc_${r.c}`)}</p>
                  <p className="text-sm text-stone-700">{r.drivers.length ? r.drivers.map((d) => t(`drv_${d}`)).join(' · ') : t('drv_none')}</p>
                </div>
                <svg aria-hidden viewBox={`0 0 ${r.daily.length * 10} 24`} className="hidden h-8 w-24 text-amber-700 sm:block" preserveAspectRatio="none">
                  {r.daily.map((v, i) => <rect key={i} x={i * 10 + 1} width="8" y={24 - (v / top) * 24} height={(v / top) * 24} rx="1" fill="currentColor" />)}
                </svg>
                <div className="text-right">
                  <p className="text-xl font-bold tabular-nums">{r.total}</p>
                  <p className="text-xs text-stone-700">{t('ill_7d')}</p>
                </div>
                <div className="col-span-2 sm:col-span-1 sm:text-right"><Delta diff={r.pct} goodUp={false} unit="%" /></div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
