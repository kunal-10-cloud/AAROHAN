import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../shared/api'
import { getSession } from '../shared/auth'

type Count = number | '<5'
type Counts = { members: Count; highNow: Count; dangerNow: Count; dangerTonight: Count }
type Group = 'elderly' | 'children' | 'asthmaCopd' | 'cardiacHypertension' | 'pregnant'
type Catchment = { radiusKm: number; groups: Record<Group, Counts>; total: Counts; surgeWeight: number }
const GROUPS: Group[] = ['elderly', 'children', 'asthmaCopd', 'cardiacHypertension', 'pregnant']

export function Catchment() {
  const { t } = useTranslation('hospital')
  const id = getSession()?.scopeId ?? ''
  const q = useQuery({ queryKey: ['catchment', id], queryFn: () => api<Catchment>(`/hospitals/${id}/catchment`) })
  const c = q.data
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4" aria-labelledby="ca">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="ca" className="text-lg font-semibold">{t('ca_title')}</h2>
        <span className="rounded-full border border-stone-400 px-2 text-sm text-stone-700">{t('estimated')}</span>
      </div>
      {q.isLoading && <p role="status">{t('loading')}</p>}
      {q.isError && <p role="alert" className="text-red-800">{t('error')}</p>}
      {c && (
        <>
          <p className="text-sm text-stone-700">{t('ca_help', { km: c.radiusKm, n: c.total.members })}</p>
          <p className="mt-2 text-lg">{t('ca_danger')}: <strong className="text-3xl text-red-800">{c.total.dangerTonight}</strong></p>
          <table className="mt-2 w-full text-left text-sm">
            <thead><tr><th scope="col">{t('ca_group')}</th><th scope="col" className="text-right">{t('ca_people')}</th><th scope="col" className="text-right">{t('ca_dangerCol')}</th></tr></thead>
            <tbody>
              {GROUPS.map((g) => (
                <tr key={g} className="border-t border-stone-200">
                  <th scope="row" className="py-2 font-normal">{t(`ca_${g}`)}</th>
                  <td className="text-right">{c.groups[g].members}</td>
                  <td className="text-right font-semibold">{c.groups[g].dangerTonight}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-sm">{t('ca_weight', { w: c.surgeWeight.toFixed(2) })}</p>
          <p className="mt-1 text-sm text-stone-700">{t('ca_privacy')}</p>
        </>
      )}
    </section>
  )
}
