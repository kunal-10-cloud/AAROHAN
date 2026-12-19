import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { api } from '../shared/api'
import { btnGhost, btnPrimary, type Household, type Member } from './data'

type Point = { date: string; kind: 'observed' | 'forecast'; aqiIn: number | null; minTempC: number | null; minVisibilityM: number | null }
type Trend = { districtId: string; source: string; points: Point[] }
type Rise = { hazard: 'air' | 'cold' | 'fog'; from: number; to: number; date: string }

const AT_RISK: Record<Rise['hazard'], (m: Member) => boolean> = {
  air: (m) => m.conditions.some((c) => ['asthma', 'copd', 'cardiac'].includes(c)) || ['0-4', '75+'].includes(m.ageBand),
  cold: (m) => m.conditions.some((c) => ['cardiac', 'hypertension', 'copd'].includes(c)) || ['0-4', '60-74', '75+'].includes(m.ageBand),
  fog: (m) => m.conditions.some((c) => ['asthma', 'copd'].includes(c)),
}

/** The worst sharp change between today and the forecast days, or null when nothing is getting worse. */
function rising(points: Point[]): Rise | null {
  const today = points.filter((p) => p.kind === 'observed').at(-1)
  const next = points.filter((p) => p.kind === 'forecast')
  if (!today) return null
  const by = <K extends keyof Point>(k: K, worse: (a: number, b: number) => boolean) =>
    next.reduce<Point | null>((w, p) => (p[k] != null && (w == null || worse(p[k] as number, w[k] as number)) ? p : w), null)
  const air = by('aqiIn', (a, b) => a > b)
  if (air && today.aqiIn != null && air.aqiIn! >= 200 && air.aqiIn! >= today.aqiIn * 1.25)
    return { hazard: 'air', from: today.aqiIn, to: air.aqiIn!, date: air.date }
  const cold = by('minTempC', (a, b) => a < b)
  if (cold && today.minTempC != null && cold.minTempC! <= 10 && cold.minTempC! <= today.minTempC - 2)
    return { hazard: 'cold', from: today.minTempC, to: cold.minTempC!, date: cold.date }
  const fog = by('minVisibilityM', (a, b) => a < b)
  if (fog && today.minVisibilityM != null && fog.minVisibilityM! < 500 && fog.minVisibilityM! < today.minVisibilityM)
    return { hazard: 'fog', from: today.minVisibilityM, to: fog.minVisibilityM!, date: fog.date }
  return null
}

export function RisingCard({ household }: { household: Household }) {
  const { t, i18n } = useTranslation('citizen')
  const q = useQuery({
    queryKey: ['trend', household.districtId],
    queryFn: () => api<Trend>(`/districts/${household.districtId}/trend?days=3`),
  })
  if (q.isPending) return <div className="h-32 animate-pulse rounded-2xl bg-stone-200" aria-busy="true" aria-label={t('find.loading')} />
  if (q.isError) return null  // the rest of Home still works; trend is a bonus
  const r = rising(q.data.points)
  const today = q.data.points.filter((p) => p.kind === 'observed').at(-1)
  if (!r) {
    return (
      <article className="rounded-2xl border border-green-700 bg-green-50 p-4 text-green-950" aria-labelledby="rise-h">
        <h2 id="rise-h" className="text-lg font-bold"><span aria-hidden="true">✓ </span>{t('rise.calmTitle')}</h2>
        <p className="mt-1">{t('rise.calm', { aqi: today?.aqiIn ?? '—' })}</p>
      </article>
    )
  }
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  const day = new Date(r.date + 'T00:00:00').toLocaleDateString(locale, { weekday: 'long' })
  const who = household.members.filter(AT_RISK[r.hazard]).map((m) => {
    const why = m.conditions.length ? m.conditions.map((c) => t(`condition.${c}`, { defaultValue: c })).join(', ') : t(`age.${m.ageBand}`, { defaultValue: m.ageBand })
    return `${m.nickname} (${why})`
  })
  const fmt = (v: number) => (r.hazard === 'cold' ? `${Math.round(v)}°C` : r.hazard === 'fog' ? `${Math.round(v)} m` : Math.round(v))
  return (
    <article className="rounded-2xl border-2 border-orange-700 bg-orange-50 p-4 text-orange-950" aria-labelledby="rise-h">
      <p className="text-xs font-bold uppercase tracking-wide">{t('rise.kicker')}</p>
      <h2 id="rise-h" className="mt-1 text-lg font-bold"><span aria-hidden="true">↗ </span>{t(`rise.title.${r.hazard}`)}</h2>
      <p className="mt-1 text-lg font-semibold">{t(`rise.change.${r.hazard}`, { from: fmt(r.from), to: fmt(r.to), day })}</p>
      <p className="mt-1">{t(`rise.illness.${r.hazard}`)}</p>
      {who.length > 0 && <p className="mt-1 font-semibold">{t('rise.who', { names: who.join(', ') })}</p>}
      <h3 className="mt-3 font-semibold">{t('rise.do')}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {(t(`rise.actions.${r.hazard}`, { returnObjects: true }) as string[]).map((a) => <li key={a}>{a}</li>)}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link to="/citizen/help" className={btnPrimary}>{t('rise.hospitals')}</Link>
        <Link to="/citizen/saathi" className={btnGhost}>{t('rise.ask')}</Link>
      </div>
      <p className="mt-2 text-xs">{t('rise.source')}</p>
    </article>
  )
}

export function TimeMachineTeaser() {
  const { t } = useTranslation('citizen')
  return (
    <Link to="/timemachine" className="block rounded-2xl border border-stone-300 bg-stone-900 p-4 text-white shadow-sm hover:bg-stone-800 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber-600">
      <p className="text-xs font-bold uppercase tracking-wide text-amber-300">{t('tm.kicker')}</p>
      <p className="mt-1 text-lg font-bold">{t('tm.title')}</p>
      <p className="mt-1 text-sm text-stone-200">{t('tm.body')}</p>
      <p className="mt-2 font-semibold text-amber-300">{t('tm.cta')} <span aria-hidden="true">→</span></p>
    </Link>
  )
}
