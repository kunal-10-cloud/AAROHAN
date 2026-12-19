import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import './i18n'
import { api } from '../shared/api'

type Point = { date: string; kind: 'observed' | 'forecast'; pm25: number | null; pm10: number | null; aqiIn: number | null; minTempC: number | null; minVisibilityM: number | null }
type Trend = { districtId: string; source: string; dataKind: 'modelled'; points: Point[] }

// CPCB AQI bands: upper bound, i18n key, bar colour. Text label always shown next to colour.
const CATS = [
  [50, 'good', 'bg-green-600'], [100, 'satisfactory', 'bg-lime-500'], [200, 'moderate', 'bg-yellow-400'],
  [300, 'poor', 'bg-orange-500'], [400, 'veryPoor', 'bg-red-600'], [Infinity, 'severe', 'bg-rose-900'],
] as const
const cat = (aqi: number) => CATS.find(([hi]) => aqi <= hi)!

export default function TrendPanel({ districtId, days = 30 }: { districtId: string; days?: number }) {
  const { t, i18n } = useTranslation('hospital')
  const q = useQuery({ queryKey: ['trend', districtId, days], queryFn: () => api<Trend>(`/districts/${districtId}/trend?days=${days}`), enabled: !!districtId })
  const lng = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(lng, { day: 'numeric', month: 'short' })
  const pts = q.data?.points ?? []
  const today = pts.filter((p) => p.kind === 'observed').at(-1)
  const next = pts.filter((p) => p.kind === 'forecast')
  const top = Math.max(300, ...pts.map((p) => p.aqiIn ?? 0))
  const label = (p: Point) => (p.aqiIn == null ? t('trend.noData') : `${p.aqiIn} · ${t(`trend.c_${cat(p.aqiIn)[1]}`)}`)
  const lowest = (k: 'minTempC' | 'minVisibilityM', fmt: (v: number) => string) => {
    const xs = pts.filter((p) => p[k] != null)
    if (!xs.length) return t('trend.noData')
    const lo = xs.reduce((a, b) => (b[k]! < a[k]! ? b : a))
    return `${today?.[k] != null ? fmt(today[k]!) : '–'} · ${t('trend.lowest', { v: fmt(lo[k]!), day: day(lo.date) })}`
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4" aria-labelledby="trend-h">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="trend-h" className="text-lg font-semibold">{t('trend.title')}</h2>
        <span className="rounded-full border border-stone-400 px-2 text-sm text-stone-700">{t('trend.modelled')}</span>
      </div>
      <p className="text-sm text-stone-700">{t('trend.lag')}</p>
      {q.isLoading && <p role="status">{t('loading')}</p>}
      {q.isError && <p role="alert" className="text-red-800">{t('error')} <button className="inline-flex min-h-11 items-center underline" onClick={() => q.refetch()}>{t('retry')}</button></p>}
      {today && (
        <p className="mt-2">
          {t('trend.today')}: <strong className="text-2xl">{label(today)}</strong>
          {today.aqiIn != null && <span aria-hidden className={`ml-2 inline-block h-3 w-3 rounded-full ${cat(today.aqiIn)[2]}`} />}
        </p>
      )}
      {pts.length > 0 && (
        <>
          <ul className="mt-3 flex h-32 items-end gap-px" aria-label={t('trend.aqiChart', { days })}>
            {pts.map((p) => (
              <li key={p.date} className={`flex h-full flex-1 flex-col justify-end ${p.kind === 'forecast' ? 'border-l border-dashed border-stone-400 pl-px' : ''}`}>
                <span className="sr-only">{t(p.kind === 'forecast' ? 'trend.barForecast' : 'trend.bar', { day: day(p.date), aqi: p.aqiIn ?? '–', cat: p.aqiIn == null ? t('trend.noData') : t(`trend.c_${cat(p.aqiIn)[1]}`) })}</span>
                {p.aqiIn != null && (
                  <span aria-hidden title={`${day(p.date)}: ${label(p)}`}
                    className={`w-full rounded-t ${cat(p.aqiIn)[2]} ${p.kind === 'forecast' ? 'opacity-60' : ''}`} style={{ height: `${(p.aqiIn / top) * 100}%` }} />
                )}
              </li>
            ))}
          </ul>
          <div aria-hidden className="mt-1 flex justify-between text-xs text-stone-700">
            <span>{day(pts[0].date)}</span><span>{t('trend.past')} | {t('trend.forecast')}</span><span>{day(pts.at(-1)!.date)}</span>
          </div>
          {next.length > 0 && (
            <>
              <h3 className="mt-3 text-sm font-semibold">{t('trend.next')}</h3>
              <ul className="mt-1 grid grid-cols-3 gap-2 text-sm">
                {next.map((p) => (
                  <li key={p.date} className="rounded-lg border border-stone-200 p-2">
                    <span className="block text-stone-700">{day(p.date)}</span>
                    {p.aqiIn != null && <span aria-hidden className={`mr-1 inline-block h-3 w-3 rounded-full ${cat(p.aqiIn)[2]}`} />}
                    <strong>{label(p)}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex flex-wrap gap-x-2"><dt className="font-medium">{t('trend.minTemp')}:</dt><dd>{lowest('minTempC', (v) => `${v.toFixed(1)} °C`)}</dd></div>
            <div className="flex flex-wrap gap-x-2"><dt className="font-medium">{t('trend.minVis')}:</dt><dd>{lowest('minVisibilityM', (v) => `${(v / 1000).toFixed(1)} km`)}</dd></div>
          </dl>
          <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs" aria-label="AQI">
            {CATS.map(([, k, bg]) => <li key={k} className="flex items-center gap-1"><span aria-hidden className={`inline-block h-3 w-3 rounded-sm ${bg}`} />{t(`trend.c_${k}`)}</li>)}
          </ul>
          <p className="mt-2 text-xs text-stone-700">{t('trend.source', { src: q.data!.source })}</p>
        </>
      )}
    </section>
  )
}
