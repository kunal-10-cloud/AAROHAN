import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { api } from '../shared/api'
import { btnGhost, type Hospital, type Household } from './data'

export type CareStatus = 'ok' | 'filling' | 'nearFull' | 'stale'
export type CareWarning = {
  need: 'icu' | 'paeds' | 'oxygen'; memberIds: string[]; hospitalId: string; hospitalName: string
  reason: 'forecastFull' | 'stale' | 'oxygenLow'; peakRatio?: number; peakDate?: string
  alternative: { hospitalId: string; name: string; distanceKm: number } | null
}
export type CareHospital = Hospital & { status: CareStatus; outlook?: { date: string; ratio: number }[] }
export type CareAccess = { hospitals: CareHospital[]; warnings: CareWarning[] }

export function useCareAccess(householdId: string, pos?: { lat: number; lon: number } | null) {
  const qs = pos ? `?lat=${pos.lat}&lon=${pos.lon}` : ''
  return useQuery({
    queryKey: ['careAccess', householdId, qs],
    queryFn: () => api<CareAccess>(`/households/${householdId}/care-access${qs}`),
  })
}

export default function CareBanner({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const q = useCareAccess(household.householdId)
  const ws = q.data?.warnings ?? []
  if (ws.length === 0) return null
  const names = (ids: string[]) => ids.map((id) => household.members.find((m) => m.memberId === id)?.nickname ?? id).join(', ')
  return (
    <div role="alert" className="rounded-2xl border-2 border-red-700 bg-red-50 p-4 text-red-950">
      <h2 className="flex items-center gap-2 text-lg font-bold"><span aria-hidden="true">⚠️</span>{t('care.title')}</h2>
      <ul className="mt-2 space-y-2">
        {ws.map((w) => (
          <li key={w.need}>
            <strong>{t(`care.need.${w.need}`, { members: names(w.memberIds) })}</strong>{' '}
            {t(`care.reason.${w.reason}`, { hospital: w.hospitalName, pct: Math.round((w.peakRatio ?? 0) * 100), date: w.peakDate })}{' '}
            {w.alternative ? t('care.alt', { name: w.alternative.name, km: w.alternative.distanceKm.toFixed(1) }) : t('care.noAlt')}
          </li>
        ))}
      </ul>
      <Link to="help" className={`${btnGhost} mt-3 w-full`}>{t('care.seeMap')}</Link>
    </div>
  )
}
