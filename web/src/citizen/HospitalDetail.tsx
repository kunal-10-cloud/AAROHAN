import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { ago, btnGhost, btnPrimary, memberNeeds, type Household, type Member } from './data'
import { useCareAccess, type CareAccess, type CareHospital } from './CareAccess'
import { useCenter } from './Help'
import HospitalMap, { StatusPill } from './HospitalMap'
import PageAbout from '../shared/PageAbout'

function fits(h: CareHospital, need: 'icu' | 'oxygen' | 'paeds' | 'general') {
  const c = h.capacity
  if (!c) return null  // unknown
  return need === 'icu' ? c.icuFree > 0 : need === 'paeds' ? c.paedsFree != null && c.paedsFree > 0
    : need === 'oxygen' ? c.oxygenStatus === 'ok' : c.bedsFree > 0
}

export default function HospitalDetail({ household }: { household: Household }) {
  const { t, i18n } = useTranslation('citizen')
  const { hospitalId } = useParams()
  const qc = useQueryClient()
  const { geo, center } = useCenter(household)
  const q = useCareAccess(household.householdId, center)
  // A hospital found via a district search lives in another cached care-access result.
  const cached = qc.getQueriesData<CareAccess>({ queryKey: ['careAccess'] }).flatMap(([, d]) => d?.hospitals ?? [])
  const h = q.data?.hospitals.find((x) => x.hospitalId === hospitalId) ?? cached.find((x) => x.hospitalId === hospitalId)
  const back = <Link to="/citizen/help" className={btnGhost}>← {t('find.back')}</Link>

  if (!h) {
    if (q.isError) return <section className="space-y-3">{back}<p role="alert" className="text-red-800">{t('find.error')}</p></section>
    if (!q.data) return <section className="space-y-3" aria-busy="true">{back}<div className="h-40 animate-pulse rounded-2xl bg-stone-200" /></section>
    return <section className="space-y-3">{back}<p>{t('find.notFound')}</p></section>
  }
  const c = h.capacity
  const warnings = (q.data?.warnings ?? []).filter((w) => w.hospitalId === h.hospitalId)
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  const day = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString(locale, { weekday: 'short', day: 'numeric' })

  return (
    <section className="space-y-4">
      {back}
      <header className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 className="text-2xl font-bold leading-tight">{h.name}</h1><PageAbout /></div>
          <StatusPill status={h.status} />
        </div>
        <p className="mt-1 text-stone-700">
          {t(`find.type.${h.type}`, { defaultValue: h.type.replace(/_/g, ' ') })}
          {h.address && <> · {h.address}</>}
          {h.distanceKm != null && <> · <strong>{t('help.km', { km: h.distanceKm.toFixed(1) })}</strong></>}
        </p>
        <p className="mt-1 text-sm text-stone-700">{t(`find.statusHelp.${h.status}`)}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a href={`tel:${h.phone ?? h.emergencyPhone}`} className={btnPrimary}><span aria-hidden="true">📞&nbsp;</span>{t('help.call')}</a>
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lon}`} target="_blank" rel="noreferrer" className={btnGhost}>{t('help.directions')}</a>
        </div>
      </header>

      <article className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm" aria-labelledby="hd-now">
        <h2 id="hd-now" className="text-lg font-bold">{t('find.capacityNow')}</h2>
        {c ? (
          <>
            <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[[t('help.beds'), c.bedsFree], [t('help.icu'), c.icuFree], [t('find.kidsBeds'), c.paedsFree ?? '—'],
                [t('help.oxygen'), t(`help.oxygenStatus.${c.oxygenStatus}`)]].map(([k, v]) => (
                <div key={k as string} className="rounded-lg bg-stone-50 p-2 text-center"><dt className="text-xs text-stone-700">{k}</dt><dd className="text-xl font-bold">{v}</dd></div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-stone-700">
              {t('find.updated', { ago: ago(c.lastShiftUpdate, i18n.language) })}
              {h.isDemoData && <span className="ml-2 rounded border border-stone-500 bg-stone-100 px-1.5 py-0.5 font-semibold text-stone-800">{t('help.demo')}</span>}
              {h.isDemoData && <span className="ml-1">{t('help.demoHint')}</span>}
            </p>
          </>
        ) : <p className="mt-2 text-stone-700">{t('help.noCapacity')}</p>}
      </article>

      <article className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm" aria-labelledby="hd-out">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="hd-out" className="text-lg font-bold">{t('find.outlookTitle')}</h2>
          <span className="rounded border border-stone-500 px-1.5 text-xs font-semibold text-stone-800">{t('find.modelled')}</span>
        </div>
        {h.outlook?.length ? (
          <>
            <ol className="mt-3 flex h-40 items-end gap-1.5">
              {h.outlook.map((o) => {
                const pct = Math.round(o.ratio * 100)
                const hot = o.ratio >= 0.85
                return (
                  <li key={o.date} className="flex h-full flex-1 flex-col items-center justify-end">
                    <span className={`text-xs font-bold ${hot ? 'text-red-800' : 'text-stone-800'}`}>{hot && <span aria-hidden="true">⚠</span>}{pct}%</span>
                    <div className={`w-full rounded-t ${hot ? 'bg-red-700' : o.ratio >= 0.7 ? 'bg-amber-500' : 'bg-green-700'}`} style={{ height: `${Math.min(100, pct)}%` }} aria-hidden="true" />
                    <span className="mt-1 text-xs text-stone-700">{day(o.date)}</span>
                  </li>
                )
              })}
            </ol>
            <p className="mt-2 text-xs text-stone-700">{t('find.outlookHelp')}</p>
          </>
        ) : <p className="mt-2 text-stone-700">{t('find.noOutlook')}</p>}
      </article>

      <article className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm" aria-labelledby="hd-fit">
        <h2 id="hd-fit" className="text-lg font-bold">{t('find.fitTitle')}</h2>
        <ul className="mt-2 divide-y divide-stone-200">
          {household.members.map((m) => <FitRow key={m.memberId} m={m} h={h} />)}
        </ul>
        {warnings.map((w) => (
          <p key={w.need} role="alert" className="mt-2 rounded-lg border-2 border-red-700 bg-red-50 p-2 text-sm text-red-950">
            <span aria-hidden="true">⚠ </span>{t(`care.reason.${w.reason}`, { hospital: w.hospitalName, pct: Math.round((w.peakRatio ?? 0) * 100), date: w.peakDate })}{' '}
            {w.alternative ? t('care.alt', { name: w.alternative.name, km: w.alternative.distanceKm.toFixed(1) }) : t('care.noAlt')}
          </p>
        ))}
      </article>

      <HospitalMap hospitals={[h]} pos={geo ?? null} selected={h.hospitalId} className="h-56" />

      <article className="rounded-2xl border-2 border-red-700 bg-red-50 p-4" aria-labelledby="hd-sos">
        <h2 id="hd-sos" className="text-lg font-bold text-red-900">{t('find.sosTitle')}</h2>
        <p className="mt-1 text-sm text-red-950">{t('find.sosHelp')}</p>
        <Link to={`/citizen/sos?hospital=${h.hospitalId}`} className={`${btnPrimary} mt-3 w-full !bg-red-700 hover:!bg-red-800`}>{t('find.sosCta')}</Link>
      </article>
    </section>
  )
}

function FitRow({ m, h }: { m: Member; h: CareHospital }) {
  const { t } = useTranslation('citizen')
  const needs = memberNeeds(m)
  const checks = (needs.length ? needs : ['general' as const]).map((n) => [n, fits(h, n)] as const)
  const all = checks.every(([, ok]) => ok)
  const unknown = checks.some(([, ok]) => ok === null)
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <div>
        <p className="font-semibold">{m.nickname}</p>
        <p className="text-sm text-stone-700">{checks.map(([n]) => t(`find.need.${n}`)).join(', ')}</p>
      </div>
      <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${unknown ? 'bg-stone-600 text-white' : all ? 'bg-green-700 text-white' : 'bg-red-700 text-white'}`}>
        <span aria-hidden="true">{unknown ? '? ' : all ? '✓ ' : '✗ '}</span>{t(unknown ? 'find.fitUnknown' : all ? 'find.fitYes' : 'find.fitNo')}
      </span>
    </li>
  )
}
