import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { api } from '../shared/api'
import { getSession } from '../shared/auth'

// Same query keys/URLs as Forecast, TrendPanel and Catchment so react-query shares one fetch.
type Cat = 'resp' | 'cardiac' | 'paeds'
type FPoint = { date: string; category: Cat; expected: number; capacityRatio?: number | null; drivers: string[] }
type TPoint = { date: string; kind: 'observed' | 'forecast'; aqiIn: number | null }
type Count = number | '<5'
type Bed = { occupied: number; free: number }
export type ShiftRow = {
  ts: string; shift: string; beds: Record<string, Bed>; icu: { free: number; ventilatorsFree: number }
  oxygen: { status: 'ok' | 'low' | 'critical'; cylindersFull: number }; supplies?: Record<string, number>; isSynthetic: boolean
}

const id = () => getSession()?.scopeId ?? ''
export const card = 'rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5'
const useForecast = () => useQuery({ queryKey: ['forecast', id()], queryFn: () => api<{ series: FPoint[] }>(`/forecast/hospitals/${id()}?days=7`) })
const useTrend = () => useQuery({ queryKey: ['trend', id().slice(0, 6), 30], queryFn: () => api<{ points: TPoint[] }>(`/districts/${id().slice(0, 6)}/trend?days=30`) })
const useCatchment = () => useQuery({ queryKey: ['catchment', id()], queryFn: () => api<{ total: { dangerTonight: Count } }>(`/hospitals/${id()}/catchment`) })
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

function Tile({ label, value, delta, meaning, badge, loading }: { label: string; value: React.ReactNode; delta?: React.ReactNode; meaning: string; badge: Badge; loading?: boolean }) {
  return (
    <li className={`${card} flex flex-col gap-1`}>
      <div className="flex items-start justify-between gap-2"><h3 className="text-sm font-medium text-stone-700">{label}</h3><DataBadge kind={badge} /></div>
      {loading ? <Skeleton h="h-10" /> : <p className="text-3xl font-bold tabular-nums text-stone-900">{value}</p>}
      {!loading && delta}
      <p className="mt-auto text-sm text-stone-700">{meaning}</p>
    </li>
  )
}

const DRIVERS = [['air', /air|aqi|pollution/i], ['cold', /cold/i], ['flu', /flu/i]] as const
const driverKeys = (ds: string[]) => DRIVERS.filter(([, re]) => ds.some((d) => re.test(d))).map(([k]) => k)

/** Per category: first vs last day of the 7-day forecast, total expected, drivers. */
function illness(series: FPoint[]) {
  // No ratio for a category while others have one = the hospital has no beds of that kind: hide it, don't show "0 expected".
  const has = (c: Cat) => series.some((p) => p.category === c && p.capacityRatio != null)
  return (['resp', 'cardiac', 'paeds'] as Cat[]).filter((c) => has(c) || !series.some((p) => p.capacityRatio != null)).map((c) => {
    const xs = series.filter((p) => p.category === c).sort((a, b) => a.date.localeCompare(b.date))
    const first = xs[0]?.expected ?? 0, last = xs.at(-1)?.expected ?? 0
    return { c, total: Math.round(xs.reduce((s, p) => s + p.expected, 0)), pct: first ? Math.round(((last - first) / first) * 100) : null, daily: xs.map((p) => p.expected), drivers: driverKeys(xs.flatMap((p) => p.drivers)) }
  })
}

export function SummaryStrip({ demo }: { demo: boolean }) {
  const { t, i18n } = useTranslation('hospital')
  const fq = useForecast(), tq = useTrend(), uq = useUpdates(), cq = useCatchment()
  const obs = (tq.data?.points ?? []).filter((p) => p.kind === 'observed' && p.aqiIn != null)
  const aqiNow = obs.at(-1)?.aqiIn ?? null, aqiWeek = obs.at(-8)?.aqiIn ?? null
  const peak = (fq.data?.series ?? []).filter((p) => p.capacityRatio != null).reduce<FPoint | null>((a, b) => (!a || b.capacityRatio! > a.capacityRatio! ? b : a), null)
  const rising = illness(fq.data?.series ?? []).filter((x) => x.pct != null).sort((a, b) => b.pct! - a.pct!)[0]
  const [prev, now] = (uq.data?.items ?? []).slice(-2).length === 2 ? uq.data!.items.slice(-2) : [null, uq.data?.items.at(-1) ?? null]
  const gen = (r: ShiftRow | null) => (r ? Object.values(r.beds).reduce((s, b) => s + b.free, 0) : null)
  const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
  const infraBadge: Badge = demo || now?.isSynthetic ? 'demo' : 'real'
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:[&>li:nth-child(-n+3)]:col-span-2 lg:[&>li:nth-child(n+4)]:col-span-3" aria-label={t('summary')}>
      <Tile label={t('kpi_aqi')} badge="modelled" loading={tq.isLoading} value={aqiNow ?? '–'}
        delta={<Delta diff={aqiNow != null && aqiWeek != null ? aqiNow - aqiWeek : null} goodUp={false} />} meaning={t('kpi_aqiMeaning')} />
      <Tile label={t('kpi_peak')} badge="estimated" loading={fq.isLoading} value={peak ? `${Math.round(peak.capacityRatio! * 100)}%` : '–'}
        delta={peak && <span className="text-sm font-semibold text-stone-800">{day(peak.date)} · {t(`sc_${peak.category}`)}</span>}
        meaning={peak && peak.capacityRatio! >= 0.85 ? t('kpi_peakOver') : t('kpi_peakOk')} />
      <Tile label={t('kpi_rising')} badge="estimated" loading={fq.isLoading} value={rising ? t(`sc_${rising.c}`) : '–'}
        delta={rising && <Delta diff={rising.pct} goodUp={false} unit="%" />} meaning={t('kpi_risingMeaning')} />
      <Tile label={t('kpi_beds')} badge={infraBadge} loading={uq.isLoading}
        value={now ? <>{gen(now)} <span className="text-base font-medium text-stone-700">· {t('icu')} {now.icu.free} · O₂ {t(now.oxygen.status)}</span></> : '–'}
        delta={<Delta diff={prev && now ? gen(now)! - gen(prev)! : null} goodUp />} meaning={t('kpi_bedsMeaning')} />
      <Tile label={t('kpi_danger')} badge="estimated" loading={cq.isLoading} value={cq.data?.total.dangerTonight ?? '–'} meaning={t('kpi_dangerMeaning')} />
    </ul>
  )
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

/** Small SVG line chart with a hidden data table for screen readers. */
function LineChart({ title, rows, value, label, help }: { title: string; rows: ShiftRow[]; value: (r: ShiftRow) => number; label: (r: ShiftRow) => string; help?: string }) {
  const { t } = useTranslation('hospital')
  const W = 320, H = 120, P = 24
  const vs = rows.map(value), top = Math.max(1, ...vs)
  const x = (i: number) => P + (rows.length < 2 ? 0 : (i * (W - 2 * P)) / (rows.length - 1)), y = (v: number) => H - P - (v / top) * (H - 2 * P)
  const last = vs.at(-1), first = vs[0]
  return (
    <figure className={card}>
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span>
        {last != null && <span className="text-2xl font-bold tabular-nums">{last}</span>}
      </figcaption>
      {help && <p className="text-sm text-stone-700">{help}</p>}
      <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="mt-2 h-32 w-full text-amber-700">
        {[0, 0.5, 1].map((f) => <g key={f}><line x1={P} x2={W - P} y1={y(top * f)} y2={y(top * f)} className="stroke-stone-200" /><text x={2} y={y(top * f) + 4} className="fill-stone-600 text-[10px]">{Math.round(top * f)}</text></g>)}
        <polyline fill="none" stroke="currentColor" strokeWidth="2.5" points={vs.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
        {vs.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="3" fill="currentColor"><title>{label(rows[i])}: {v}</title></circle>)}
      </svg>
      <div aria-hidden className="flex justify-between text-xs text-stone-700"><span>{label(rows[0])}</span><span>{label(rows.at(-1)!)}</span></div>
      {first != null && last != null && <p className="mt-1"><Delta diff={last - first} goodUp /> <span className="text-sm text-stone-700">{t('inf_since', { n: rows.length })}</span></p>}
      <table className="sr-only"><caption>{title}</caption><tbody>{rows.map((r, i) => <tr key={r.ts}><th scope="row">{label(r)}</th><td>{vs[i]}</td></tr>)}</tbody></table>
    </figure>
  )
}

const O2 = { ok: 'bg-green-700', low: 'bg-amber-500', critical: 'bg-red-700' } as const

export function Infrastructure({ demo }: { demo: boolean }) {
  const { t, i18n } = useTranslation('hospital')
  const q = useUpdates()
  const rows = q.data?.items ?? []
  const lng = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  const label = (r: ShiftRow) => `${new Date(r.ts).toLocaleDateString(lng, { day: 'numeric', month: 'short' })} ${t(`shift_${r.shift}`)}`
  const supplies = Object.keys(rows.at(-1)?.supplies ?? {})
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-stone-700">{t('inf_help')}</p>
        <DataBadge kind={demo || rows.some((r) => r.isSynthetic) ? 'demo' : 'real'} />
      </div>
      {q.isLoading && <div className="grid gap-3 lg:grid-cols-2"><Skeleton h="h-48" /><Skeleton h="h-48" /></div>}
      {q.isError && <p role="alert" className="text-red-800">{t('error')} <button className="inline-flex min-h-11 items-center underline" onClick={() => q.refetch()}>{t('retry')}</button></p>}
      {q.isSuccess && !rows.length && (
        <div className={`${card} text-center`}><p>{t('inf_empty')}</p><Link to="update" className="mt-2 inline-flex min-h-11 items-center font-semibold text-amber-900 underline">{t('shiftUpdate')}</Link></div>
      )}
      {rows.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          <LineChart title={t('inf_general')} rows={rows} value={(r) => r.beds.general?.free ?? 0} label={label} />
          <LineChart title={t('inf_icu')} rows={rows} value={(r) => r.icu.free} label={label} />
          <LineChart title={t('inf_o2')} rows={rows} value={(r) => r.oxygen.cylindersFull} label={label} />
          <figure className={card}>
            <figcaption className="font-semibold">{t('inf_o2status')}</figcaption>
            <ol className="mt-3 flex gap-0.5" aria-label={t('inf_o2status')}>
              {rows.map((r) => <li key={r.ts} className={`h-10 flex-1 rounded-sm ${O2[r.oxygen.status]}`} title={`${label(r)}: ${t(r.oxygen.status)}`}><span className="sr-only">{label(r)}: {t(r.oxygen.status)}</span></li>)}
            </ol>
            <ul className="mt-2 flex flex-wrap gap-3 text-xs" aria-hidden>
              {(['ok', 'low', 'critical'] as const).map((s) => <li key={s} className="flex items-center gap-1"><span className={`inline-block h-3 w-3 rounded-sm ${O2[s]}`} />{t(s)} ({rows.filter((r) => r.oxygen.status === s).length})</li>)}
            </ul>
            {supplies.length > 0 && (
              <table className="mt-4 w-full text-sm">
                <caption className="text-left font-semibold">{t('inf_supplies')}</caption>
                <thead><tr className="text-stone-700"><th scope="col" className="text-left font-normal">{t('inf_item')}</th><th scope="col" className="text-right font-normal">{label(rows[0])}</th><th scope="col" className="text-right font-normal">{t('inf_now')}</th></tr></thead>
                <tbody>{supplies.map((k) => <tr key={k} className="border-t border-stone-200"><th scope="row" className="py-1.5 text-left font-normal">{t(`sup_${k}`, { defaultValue: k })}</th><td className="text-right tabular-nums">{rows[0].supplies?.[k] ?? '–'}</td><td className="text-right font-semibold tabular-nums">{rows.at(-1)!.supplies![k]}</td></tr>)}</tbody>
              </table>
            )}
          </figure>
        </div>
      )}
    </div>
  )
}
