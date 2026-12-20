import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { api } from '../shared/api'
import { DISTRICTS, btnGhost, useRisk, type Household, type Member } from './data'
import { LevelBadge } from './Home'
import { Status } from './forms'

type Reading = { aqiIn?: number | null; tempC?: number | null; visibilityM?: number | null }
// CPCB National AQI bands
const AQI_BANDS: [number, string][] = [[50, 'good'], [100, 'satisfactory'], [200, 'moderate'], [300, 'poor'], [400, 'veryPoor'], [Infinity, 'severe']]
const nums = (rs: Reading[], k: keyof Reading) => rs.map((r) => r[k]).filter((v): v is number => typeof v === 'number')

/** The facts Saathi's advice rests on: this district's worst AQI, coldest temperature and lowest visibility in the next 24 h. */
export function AreaToday({ districtId }: { districtId: string }) {
  const { t } = useTranslation('citizen')
  const q = useQuery({
    queryKey: ['readings24', districtId],
    queryFn: () => api<Reading[]>(`/districts/${districtId}/readings?to=${encodeURIComponent(new Date(Date.now() + 24 * 3600_000).toISOString())}`),
    staleTime: 5 * 60_000,
  })
  const name = DISTRICTS.find((d) => d.districtId === districtId)?.name ?? districtId
  const rs = q.data ?? []
  const aqiNow = nums(rs, 'aqiIn')[0]
  const aqi = aqiNow == null ? undefined : Math.max(...nums(rs, 'aqiIn'))
  const cold = nums(rs, 'tempC').length ? Math.round(Math.min(...nums(rs, 'tempC'))) : null
  const vis = nums(rs, 'visibilityM').length ? Math.min(...nums(rs, 'visibilityM')) : null
  return (
    <section aria-labelledby="area-h" className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
      <h2 id="area-h" className="text-lg font-bold">{t('saathiAdvice.area', { name })}</h2>
      {q.isPending || q.isError ? <Status q={q} /> : aqi == null ? <p className="text-stone-700">{t('saathiAdvice.noReadings')}</p> : (
        <ul className="mt-2 grid grid-cols-3 gap-2 text-center">
          <li className="rounded-xl bg-stone-50 p-2"><span className="block text-2xl font-bold">{Math.round(aqi)}</span>
            <span className="text-sm">{t('saathiAdvice.aqi')} · {t(`saathiAdvice.band.${AQI_BANDS.find(([max]) => aqi <= max)![1]}`)}</span>
            <span className="block text-xs text-stone-600">{t('saathiAdvice.aqiNow', { n: Math.round(aqiNow!) })}</span></li>
          <li className="rounded-xl bg-stone-50 p-2"><span className="block text-2xl font-bold">{cold ?? '–'}°C</span><span className="text-sm">{t('saathiAdvice.coldest')}</span></li>
          <li className="rounded-xl bg-stone-50 p-2"><span className="block text-2xl font-bold">{vis == null ? '–' : vis >= 1000 ? `${Math.round(vis / 100) / 10} km` : `${vis} m`}</span>
            <span className="text-sm">{t('saathiAdvice.visibility')}</span></li>
        </ul>
      )}
    </section>
  )
}

/** Which health details the advice used; without any, the advice is general. */
export function HistoryLine({ member }: { member?: Member }) {
  const { t } = useTranslation('citizen')
  if (!member) return null
  return (
    <p className="mt-1 text-sm text-stone-700">
      {member.conditions.length
        ? t('saathiAdvice.basedOn', { list: member.conditions.map((c) => t(`condition.${c}`)).join(', ') })
        : t('saathiAdvice.general')}
    </p>
  )
}

/** Saathi's recommendations: the area's readings plus, per person, advice from the forecast and their health history only. */
export default function SaathiAdvice({ household }: { household: Household }) {
  const { t, i18n } = useTranslation('citizen')
  const risk = useRisk(household.householdId)
  const advice = useQuery({
    queryKey: ['advice', household.householdId, i18n.language],
    queryFn: () => api<{ members: { memberId: string; advice: string[] }[] }>(`/households/${household.householdId}/advice?lang=${i18n.language}`),
  })
  return (
    <div className="space-y-3">
      <AreaToday districtId={household.districtId} />
      {!risk.data ? <Status q={risk} /> : risk.data.members.map((m) => (
        <article key={m.memberId} className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2"><h3 className="text-lg font-bold">{m.nickname}</h3><LevelBadge level={m.now.level} /></div>
          <HistoryLine member={household.members.find((x) => x.memberId === m.memberId)} />
          {advice.data?.members.find((a) => a.memberId === m.memberId)?.advice.map((a) => <p key={a} className="mt-2">{a}</p>)}
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {[...m.actions].sort((a, b) => a.priority - b.priority).slice(0, 2).map((a) => <li key={a.id}>{a.text}</li>)}
          </ul>
        </article>
      ))}
      <p className="text-sm text-stone-700">{t('saathiAdvice.disclaimer')}</p>
      <Link to="/citizen/household" className={`${btnGhost} w-full`}>{t('saathiAdvice.updateHistory')}</Link>
    </div>
  )
}
