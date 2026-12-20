import './i18n'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { api } from '../shared/api'
import districtsFile from '../../../contracts/districts.json'

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand'
const cta = `inline-flex min-h-12 items-center justify-center rounded-xl px-5 font-semibold ${focus}`
const card = 'rounded-card border border-line bg-white p-5 shadow-card'

// Fallback when the API is unreachable: a labelled snapshot from the local API on 19 Nov 2026.
const EXAMPLE = [
  { id: 'UP-KNP', name: 'Kanpur', aqi: 250, minTempC: 14.6, visM: 5100 },
  { id: 'DL-NDL', name: 'New Delhi', aqi: 221, minTempC: 14.4, visM: 6300 },
  { id: 'UP-LKO', name: 'Lucknow', aqi: 294, minTempC: 14.9, visM: 4920 },
]
// From GET /replay?eventId=north-india-coldwave-jan-2024, UP-KNP leadHours (documented-day definition).
const KANPUR_LEAD_HOURS = 43

const DISTRICTS = [...districtsFile.districts].sort((a, b) => a.name.localeCompare(b.name))
type Reading = { ts: string; aqiIn?: number | null; tempC?: number | null; visibilityM?: number | null }

/** Next 24 h of public district readings: AQI now, coldest temperature and lowest visibility. */
function useToday(id: string) {
  return useQuery({
    queryKey: ['landing-readings', id],
    queryFn: async () => {
      const to = new Date(Date.now() + 24 * 3600_000).toISOString()
      const rs = (await api<Reading[]>(`/districts/${id}/readings?to=${encodeURIComponent(to)}`)).slice(0, 24)
      const nums = (k: keyof Reading) => rs.map((r) => r[k]).filter((v): v is number => typeof v === 'number')
      if (!rs.length || !nums('aqiIn').length) throw new Error('no readings')
      const min = (k: keyof Reading) => { const v = nums(k); return v.length ? Math.min(...v) : null }
      return { aqi: Math.round(nums('aqiIn')[0]), minTempC: min('tempC'), visM: min('visibilityM'), ts: rs[0].ts }
    },
    retry: 1,
    staleTime: 5 * 60_000,
  })
}

function List({ items }: { items: string[] }) {
  return <ul className="mt-3 space-y-2">{items.map((x) => <li key={x} className="flex gap-2"><span aria-hidden="true" className="text-brand">✓</span>{x}</li>)}</ul>
}

export default function Landing() {
  const { t } = useTranslation('landing')
  const [id, setId] = useState('UP-KNP')
  const live = useToday(id)
  const d: { aqi: number; minTempC: number | null; visM: number | null } | undefined = live.data ?? EXAMPLE.find((x) => x.id === id)
  const dash = live.isPending ? '…' : '—'
  const { hash } = useLocation()
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView() }, [hash])
  const arr = (k: string) => t(k, { returnObjects: true }) as string[]

  return (
    <div className="space-y-12">
      <section className="pt-4 md:pt-10">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand-dark">{t('eyebrow')}</p>
        <h1 className="mt-2 max-w-3xl text-2xl font-extrabold sm:text-3xl leading-tight md:text-display">{t('hero')}</h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">{t('heroSub')}</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link to="/login?for=family" className={`${cta} bg-brand text-white hover:bg-brand-dark`}>{t('ctaFamily')}</Link>
          <Link to="/login?for=hospital" className={`${cta} border-2 border-brand text-brand-dark hover:bg-brand-soft`}>{t('ctaHospital')}</Link>
        </div>
      </section>

      <section aria-labelledby="today" className={card}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="today" className="text-xl font-bold">{t('todayTitle')}</h2>
          <label className="text-sm font-medium">{t('district')}{' '}
            <select value={id} onChange={(e) => setId(e.target.value)} className={`ml-1 min-h-11 rounded-lg border border-stone-300 bg-white px-2 ${focus}`}>
              {DISTRICTS.map((x) => <option key={x.districtId} value={x.districtId}>{x.name}</option>)}
            </select>
          </label>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-red-50 p-3"><dt className="text-sm text-muted">{t('aqi')}</dt><dd className="text-2xl font-extrabold sm:text-3xl text-red-800">{d?.aqi ?? dash}</dd></div>
          <div className="rounded-xl bg-sky-50 p-3"><dt className="text-sm text-muted">{t('minTemp')}</dt><dd className="text-2xl font-extrabold sm:text-3xl text-sky-900">{d?.minTempC != null ? `${d.minTempC.toFixed(1)}°C` : dash}</dd></div>
          <div className="rounded-xl bg-stone-100 p-3"><dt className="text-sm text-muted">{t('visibility')}</dt><dd className="text-2xl font-extrabold sm:text-3xl">{d?.visM != null ? `${(d.visM / 1000).toFixed(1)} km` : dash}</dd></div>
        </dl>
        <p className="mt-3 text-sm text-muted"><span className="mr-2 rounded bg-stone-200 px-2 py-0.5 font-semibold text-ink">{t('badgeModelled').split(':')[0]}</span>{live.data ? t('todayLive') : d ? t('todayExample') : live.isPending ? t('todayLoading') : t('todayUnavailable')}</p>
      </section>

      <section aria-labelledby="how">
        <h2 id="how" className="text-2xl font-bold">{t('howTitle')}</h2>
        <ol className="mt-4 grid gap-4 md:grid-cols-3">
          {['how1', 'how2', 'how3'].map((k, i) => (
            <li key={k} className={card}>
              <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-full bg-brand text-lg font-bold text-white">{i + 1}</span>
              <p className="mt-3">{t(k)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className={card}><h2 className="text-xl font-bold">{t('familiesTitle')}</h2><List items={arr('families')} />
          <Link to="/login?for=family" className={`${cta} mt-4 bg-brand text-white hover:bg-brand-dark`}>{t('ctaFamily')}</Link></div>
        <div className={card}><h2 className="text-xl font-bold">{t('hospitalsTitle')}</h2><List items={arr('hospitals')} />
          <Link to="/login?for=hospital" className={`${cta} mt-4 border-2 border-brand text-brand-dark hover:bg-brand-soft`}>{t('ctaHospital')}</Link></div>
      </section>

      <section aria-labelledby="tm" className="rounded-card bg-ink p-6 text-white shadow-card">
        <h2 id="tm" className="text-xl font-bold">{t('tmTitle')}</h2>
        <p className="mt-2 text-lg">{t('tmBody', { hours: KANPUR_LEAD_HOURS })}</p>
        <Link to="/timemachine" className={`${cta} mt-4 bg-white text-ink hover:bg-brand-soft`}>{t('tmCta')}</Link>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div id="data" className={card}><h2 className="text-xl font-bold">{t('honestTitle')}</h2><List items={arr('honest')} />
          <h3 className="mt-4 font-semibold">{t('badgesTitle')}</h3>
          <p className="mt-1 text-sm">{t('badgeModelled')}</p><p className="mt-1 text-sm">{t('badgeDemo')}</p></div>
        <div id="privacy" className={card}><h2 className="text-xl font-bold">{t('privacyTitle')}</h2><List items={arr('privacy')} /></div>
      </section>

      <section className="text-center">
        <h2 className="text-2xl font-bold">{t('finalTitle')}</h2>
        <p className="mt-1 text-muted">{t('finalBody')}</p>
        <Link to="/login?for=family" className={`${cta} mt-4 bg-brand text-white hover:bg-brand-dark`}>{t('ctaFamily')}</Link>
      </section>
    </div>
  )
}
