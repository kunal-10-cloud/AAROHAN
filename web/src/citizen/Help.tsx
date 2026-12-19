import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../shared/api'
import { btnGhost, btnPrimary, getPosition, hhmm, type Hospital, type Household } from './data'
import { Status } from './forms'
import HospitalMap from './HospitalMap'

export default function Help({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const [pos, setPos] = useState<{ lat: number; lon: number } | null | undefined>(undefined)
  useEffect(() => { getPosition().then(setPos) }, [])
  const qs = pos ? `lat=${pos.lat}&lon=${pos.lon}` : `districtId=${household.districtId}`
  const q = useQuery({
    queryKey: ['hospitals', qs],
    queryFn: () => api<{ hospitals: Hospital[] }>(`/hospitals?${qs}`),
    enabled: pos !== undefined,
  })
  if (pos === undefined) return <p role="status">{t('help.locating')}</p>
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">{t('help.title')}</h1>
      <p className="text-sm text-stone-700">{t(pos ? 'help.byLocation' : 'help.byDistrict')}</p>
      <HospitalMap household={household} pos={pos} />
      {!q.data ? <Status q={q} /> : q.data.hospitals.length === 0 ? <p>{t('help.none')}</p> : (
        <ul className="space-y-3">
          {[...q.data.hospitals].sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0)).slice(0, 5).map((h) => (
            <li key={h.hospitalId} className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
              <h2 className="text-lg font-bold">{h.name}</h2>
              <p className="text-sm text-stone-600">{h.address}{h.distanceKm != null && <> · <strong>{t('help.km', { km: h.distanceKm.toFixed(1) })}</strong></>}</p>
              {h.capacity ? (
                <div className="mt-2">
                  <dl className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-amber-50 p-2"><dt className="text-xs">{t('help.beds')}</dt><dd className="text-lg font-bold">{h.capacity.bedsFree}</dd></div>
                    <div className="rounded-lg bg-amber-50 p-2"><dt className="text-xs">{t('help.icu')}</dt><dd className="text-lg font-bold">{h.capacity.icuFree}</dd></div>
                    <div className="rounded-lg bg-amber-50 p-2"><dt className="text-xs">{t('help.oxygen')}</dt>
                      <dd className={`text-lg font-bold ${h.capacity.oxygenStatus === 'ok' ? '' : 'text-red-800'}`}>{t(`help.oxygenStatus.${h.capacity.oxygenStatus}`)}</dd></div>
                  </dl>
                  <p className="mt-1 text-xs text-stone-600">
                    {t('help.lastUpdate', { time: hhmm(h.capacity.lastShiftUpdate) })}
                    {h.isDemoData && <span title={t('help.demoHint')} className="ml-2 rounded border border-stone-400 bg-stone-100 px-1.5 py-0.5 font-semibold text-stone-700">{t('help.demo')}<span className="sr-only">: {t('help.demoHint')}</span></span>}
                  </p>
                </div>
              ) : <p className="mt-2 text-sm text-stone-600">{t('help.noCapacity')}</p>}
              <div className="mt-3 flex gap-2">
                <a href={`tel:${h.phone ?? h.emergencyPhone}`} className={`${btnPrimary} flex-1`}>{t('help.call')}</a>
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lon}`} target="_blank" rel="noreferrer" className={`${btnGhost} flex-1`}>{t('help.directions')}</a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
