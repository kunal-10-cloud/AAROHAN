import { DISTRICTS } from '../citizen/data'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import './i18n'
import { api } from '../shared/api'
import { getSession } from '../shared/auth'
import TrendPanel from '../hospital/TrendPanel'
import PageAbout from '../shared/PageAbout'

type Hospital = {
  hospitalId: string; name: string; isDemoData: boolean
  capacity: { bedsFree: number; icuFree: number; oxygenStatus: 'ok' | 'low' | 'critical'; lastShiftUpdate: string } | null
}
type Overview = { openSos: number; escalatedSos: number; alerts: { hospitalId: string; hospitalName: string; kind: string; capacityRatio?: number; date?: string }[]
  recent?: { kind: 'sos' | 'transfer'; id: string; status: string; at: string; need: string; hospitalName: string }[] }
// STUB: phase-5 surge forecast is built on another branch. Shape assumed from its TECH_SPEC
// (GET /forecast/districts/{id}?days=7: "district series and hospital ranking"); replace with the contract type once merged.
type ForecastStub = { hospitals?: { hospitalId: string; peakRatio: number | null }[] }  // null: no capacity data yet

const card = 'rounded-2xl border border-stone-200 bg-white p-4'
const OX = { ok: 0, low: 1, critical: 2 }

export default function DistrictApp() {
  const { t, i18n } = useTranslation('district')
  const did = getSession()?.scopeId ?? ''
  const hq = useQuery({ queryKey: ['hospitals', did], queryFn: () => api<{ hospitals: Hospital[] }>(`/hospitals?districtId=${did}`) })
  const oq = useQuery({ queryKey: ['districtOverview', did], queryFn: () => api<Overview>(`/district/${did}/overview`), refetchInterval: 30_000 })
  const fq = useQuery({ queryKey: ['forecastStub', did], queryFn: () => api<ForecastStub>(`/forecast/districts/${did}?days=7`), retry: false })
  const ratio = new Map(fq.data?.hospitals?.map((x) => [x.hospitalId, x.peakRatio]))
  // Most strained first: no capacity data, worst oxygen, fewest ICU then beds free.
  const rows = [...(hq.data?.hospitals ?? [])].sort((a, b) => {
    const k = (h: Hospital) => (h.capacity ? [0, -OX[h.capacity.oxygenStatus], h.capacity.icuFree, h.capacity.bedsFree] : [-1, 0, 0, 0])
    const [x, y] = [k(a), k(b)]
    return x.map((v, j) => v - y[j]).find((v) => v !== 0) ?? 0
  })
  const time = (iso: string) => new Date(iso).toLocaleString(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'short', timeStyle: 'short' })
  const failed = hq.isError || oq.isError

  return (
    <div className="space-y-4">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 className="text-2xl font-bold">{t('title')} · {DISTRICTS.find((d) => d.districtId === did)?.name ?? did}</h1><PageAbout /></div>
      {(hq.isLoading || oq.isLoading) && <p role="status">{t('loading')}</p>}
      {failed && <p role="alert" className="text-red-800">{t('error')} <button className="underline" onClick={() => { hq.refetch(); oq.refetch() }}>{t('retry')}</button></p>}
      {oq.data && (
        <>
          <dl className="grid grid-cols-2 gap-3">
            <div className={card}><dt>{t('openSos')}</dt><dd className="text-3xl font-bold">{oq.data.openSos}</dd></div>
            <div className={card}><dt>{t('escalated')}</dt><dd className="text-3xl font-bold text-red-800">{oq.data.escalatedSos}</dd></div>
          </dl>
          <section className={card} aria-labelledby="al">
            <h2 id="al" className="mb-2 text-lg font-semibold">{t('alerts')}</h2>
            {oq.data.alerts.length === 0 ? <p>{t('noAlerts')}</p> : (
              <ul className="space-y-1">{oq.data.alerts.map((a) => <li key={a.hospitalId + a.kind}>⚠ <strong>{a.hospitalName}</strong>: {t(`k_${a.kind}`, { pct: Math.round((a.capacityRatio ?? 0) * 100), day: a.date && new Date(`${a.date}T00:00:00`).toLocaleDateString(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) })}</li>)}</ul>
            )}
          </section>
          <section className={card} aria-labelledby="ra">
            <h2 id="ra" className="mb-2 text-lg font-semibold">{t('recent')}</h2>
            {!oq.data.recent?.length ? <p>{t('noRecent')}</p> : (
              <ul className="divide-y divide-stone-200">
                {oq.data.recent.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                    <span><strong>{t(`r_${r.kind}`)}</strong> · {t(`need_${r.need}`, { defaultValue: r.need })} · {r.hospitalName}</span>
                    <span className="text-sm text-stone-700">{t(`st_${r.status}`, { defaultValue: r.status })} · {new Date(r.at).toLocaleTimeString(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      {hq.data && (
        <section className={`${card} overflow-x-auto`} aria-labelledby="hl">
          <h2 id="hl" className="mb-2 text-lg font-semibold">{t('hospitals')}</h2>
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-stone-300">
              <th scope="col" className="py-2">{t('hospital')}</th><th scope="col">{t('bedsFree')}</th><th scope="col">{t('icuFree')}</th>
              <th scope="col">{t('oxygen')}</th><th scope="col">{t('lastUpdate')}</th><th scope="col">{t('forecast')}</th>
            </tr></thead>
            <tbody>{rows.map((h) => (
              <tr key={h.hospitalId} className="border-b border-stone-100">
                <th scope="row" className="py-2 font-medium">{h.name}{h.isDemoData && <span className="ml-2 rounded-full border border-stone-400 px-1 text-xs">{t('demo')}</span>}</th>
                <td>{h.capacity?.bedsFree ?? '–'}</td><td>{h.capacity?.icuFree ?? '–'}</td>
                <td className={h.capacity && h.capacity.oxygenStatus !== 'ok' ? 'font-bold text-red-800' : ''}>{h.capacity ? t(h.capacity.oxygenStatus) : '–'}</td>
                <td>{h.capacity ? time(h.capacity.lastShiftUpdate) : t('never')}</td>
                <td>{ratio.get(h.hospitalId) != null ? `${Math.round(ratio.get(h.hospitalId)! * 100)}%` : '–'}</td>
              </tr>
            ))}</tbody>
          </table>
          {!fq.data?.hospitals && <p className="mt-2 text-sm text-stone-600">{t('noForecast')}</p>}
        </section>
      )}
      <TrendPanel districtId={did} />
      <Link to="/timemachine" className="inline-flex min-h-11 items-center font-semibold text-amber-900 underline">{t('timeMachine')}</Link>
    </div>
  )
}
