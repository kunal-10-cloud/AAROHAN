import { useEffect, useRef, useState } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import './i18n'
import { api } from '../shared/api'
import { getSession } from '../shared/auth'

type Oxygen = { status: 'ok' | 'low' | 'critical'; cylindersFull: number; cylindersEmpty: number; concentrators: number }
type BedCount = { occupied: number; free: number; reserved?: number }
type Snapshot = { hospitalId: string; beds: Record<string, BedCount>; icu: { free: number; ventilatorsFree: number }; oxygen: Oxygen; lastShiftUpdate: string }
type Hospital = {
  hospitalId: string; name: string; isDemoData: boolean
  capacity: { bedsFree: number; icuFree: number; oxygenStatus: Oxygen['status']; lastShiftUpdate: string } | null
}
type SosStatus = 'sent' | 'routed' | 'acknowledged' | 'escalated' | 'closed'
type Sos = { sosId: string; ageBand: string; type: string; geohash6: string; status: SosStatus; note?: string | null; createdAt: string }

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber-600'
const btn = `inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-semibold ${focus}`
const primary = `${btn} bg-amber-700 text-white hover:bg-amber-800 disabled:opacity-60`
const card = 'rounded-2xl border border-stone-200 bg-white p-4'
const STALE_MS = 8 * 3600_000
const isOpen = (s: Sos) => s.status === 'sent' || s.status === 'routed' || s.status === 'escalated'

const hospitalId = () => getSession()?.scopeId ?? ''
const useSos = () =>
  useQuery({ queryKey: ['sosInbox', hospitalId()], queryFn: () => api<{ items: Sos[] }>(`/hospitals/${hospitalId()}/sos`), refetchInterval: 10_000 })

function useFmt() {
  const { i18n } = useTranslation()
  const lng = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  return {
    time: (iso: string) => new Date(iso).toLocaleString(lng, { dateStyle: 'medium', timeStyle: 'short' }),
    ago: (iso: string) => {
      const m = Math.round((new Date(iso).getTime() - Date.now()) / 60000)
      const rtf = new Intl.RelativeTimeFormat(lng, { numeric: 'auto' })
      return Math.abs(m) < 60 ? rtf.format(m, 'minute') : Math.abs(m) < 1440 ? rtf.format(Math.round(m / 60), 'hour') : rtf.format(Math.round(m / 1440), 'day')
    },
  }
}

function Status({ q }: { q: { isLoading: boolean; isError: boolean; refetch: () => void } }) {
  const { t } = useTranslation('hospital')
  if (q.isLoading) return <p role="status">{t('loading')}</p>
  if (q.isError) return <p role="alert" className="text-red-800">{t('error')} <button className={`${btn} underline`} onClick={() => q.refetch()}>{t('retry')}</button></p>
  return null
}

const BackLink = () => {
  const { t } = useTranslation('hospital')
  return <Link to="/hospital" className={`${btn} -ml-4 text-amber-900 underline`}>← {t('back')}</Link>
}

type SurgeCat = 'resp' | 'cardiac' | 'paeds'
type ForecastPoint = { date: string; category: SurgeCat; expected: number; capacityRatio?: number | null; drivers: string[]; lowConfidence?: boolean }
type SurgeAlert = { date: string; category: SurgeCat; capacityRatio: number; drivers: string[]; createdAt: string }
const ALERT_AT = 0.85

function Forecast() {
  const { t, i18n } = useTranslation('hospital')
  const id = hospitalId()
  const q = useQuery({ queryKey: ['forecast', id], queryFn: () => api<{ series: ForecastPoint[]; alerts: SurgeAlert[] }>(`/forecast/hospitals/${id}?days=7`) })
  const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', day: 'numeric' })
  const pct = (r: number) => Math.round(r * 100)
  const peaks = new Map<string, ForecastPoint>()
  for (const p of q.data?.series ?? []) {
    const cur = peaks.get(p.date)
    if (p.capacityRatio != null && (!cur || p.capacityRatio > (cur.capacityRatio ?? 0))) peaks.set(p.date, p)
  }
  const days = [...peaks.values()].sort((a, b) => a.date.localeCompare(b.date))
  const top = Math.max(1.2, ...days.map((p) => p.capacityRatio ?? 0))
  const lowConf = q.data?.series.some((p) => p.lowConfidence)
  return (
    <>
      <section className={card} aria-labelledby="fc">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="fc" className="text-lg font-semibold">{t('forecast')}</h2>
          <span className="rounded-full border border-stone-400 px-2 text-sm text-stone-700">{t('estimated')}</span>
        </div>
        <p className="text-sm text-stone-700">{t('forecastHelp')}</p>
        <Status q={q} />
        {q.isSuccess && !days.length && <p>{t('noForecast')}</p>}
        {days.length > 0 && (
          <ul className="relative mt-3 flex h-40 items-end gap-1" aria-label={t('forecast')}>
            <li aria-hidden className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-red-700" style={{ bottom: `${(ALERT_AT / top) * 100}%` }} />
            {days.map((p) => {
              const r = p.capacityRatio ?? 0
              const over = r >= ALERT_AT
              return (
                <li key={p.date} className="flex h-full flex-1 flex-col items-center justify-end">
                  <span className="sr-only">{t('peak', { day: day(p.date), pct: pct(r), cat: t(`sc_${p.category}`) })}</span>
                  <span aria-hidden className={`text-xs font-semibold ${over ? 'text-red-800' : ''}`}>{pct(r)}%</span>
                  <span aria-hidden className={`w-full rounded-t ${over ? 'bg-red-700' : 'bg-amber-600'}`} style={{ height: `${(r / top) * 100}%` }} />
                  <span aria-hidden className="mt-1 text-xs">{day(p.date)}</span>
                </li>
              )
            })}
          </ul>
        )}
        {days.length > 0 && <p className="mt-2 text-sm">{days.reduce((a, b) => ((b.capacityRatio ?? 0) > (a.capacityRatio ?? 0) ? b : a)).drivers.join(' · ')}</p>}
        {lowConf && <p className="mt-1 font-semibold text-amber-900">⚠ {t('lowConf')}</p>}
      </section>
      <section className={card} aria-labelledby="al">
        <h2 id="al" className="mb-2 text-lg font-semibold">{t('alerts')}</h2>
        {q.isSuccess && !q.data.alerts.length && <p>{t('noAlerts')}</p>}
        <ul className="space-y-2">
          {q.data?.alerts.map((a) => (
            <li key={`${a.date}-${a.category}-${a.createdAt}`} className="border-l-4 border-l-red-700 pl-3">
              <p className="font-semibold">{t('alertLine', { day: day(a.date), cat: t(`sc_${a.category}`), pct: pct(a.capacityRatio) })}</p>
              <p className="text-sm">{a.drivers.join(' · ')}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function Home() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const id = hospitalId()
  const district = id.slice(0, 6)
  const hq = useQuery({ queryKey: ['hospitals', district], queryFn: () => api<{ hospitals: Hospital[] }>(`/hospitals?districtId=${district}`) })
  const sq = useSos()
  const h = hq.data?.hospitals.find((x) => x.hospitalId === id)
  const c = h?.capacity
  const stale = !c || Date.now() - new Date(c.lastShiftUpdate).getTime() > STALE_MS
  const open = sq.data?.items.filter(isOpen).length

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{h?.name ?? t('home')}</h1>
      {h?.isDemoData && <span className="inline-block rounded-full border border-stone-400 px-2 text-sm text-stone-700">{t('demo')}</span>}
      <Status q={hq} />
      {hq.isSuccess && (
        <section className={`${card} ${stale ? 'border-stone-400 bg-stone-100 text-stone-600' : ''}`} aria-labelledby="cap">
          <h2 id="cap" className="mb-2 text-lg font-semibold">{t('capacity')}</h2>
          {c && (
            <dl className="grid grid-cols-3 gap-2 text-center">
              <div><dt className="text-sm">{t('bedsFree')}</dt><dd className="text-3xl font-bold">{c.bedsFree}</dd></div>
              <div><dt className="text-sm">{t('icuFree')}</dt><dd className="text-3xl font-bold">{c.icuFree}</dd></div>
              <div><dt className="text-sm">{t('oxygen')}</dt><dd className={`text-xl font-bold ${c.oxygenStatus === 'ok' ? '' : 'text-red-800'}`}>{t(c.oxygenStatus)}</dd></div>
            </dl>
          )}
          <p className="mt-2 text-sm">{c ? t('lastUpdate', { time: fmt.time(c.lastShiftUpdate) }) : t('never')}</p>
          {stale && <p className="mt-1 font-semibold text-amber-900">⚠ {t('stale')}</p>}
        </section>
      )}
      <section className={card}>
        <p className="text-lg">{t('openSos')}: <strong className="text-3xl">{open ?? '…'}</strong></p>
      </section>
      <Forecast />
      <div className="grid gap-3">
        <Link to="update" className={`${primary} min-h-14 text-lg`}>{t('shiftUpdate')}</Link>
        <Link to="sos" className={`${btn} min-h-14 border-2 border-amber-700 text-lg text-amber-900`}>{t('sosInbox')}{open ? ` (${open})` : ''}</Link>
      </div>
    </div>
  )
}

function Stepper({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  const { t } = useTranslation('hospital')
  const id = `f-${label.replace(/\W+/g, '-')}`
  const n = Number(value) || 0
  const step = `${btn} h-14 w-14 shrink-0 border-2 border-amber-700 bg-amber-100 text-2xl text-amber-900`
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <div className="mt-1 flex items-center gap-2">
        <button type="button" className={step} aria-label={t('dec', { label })} onClick={() => onChange(String(Math.max(0, n - 1)))}>−</button>
        <input id={id} inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined}
          className={`h-14 w-full min-w-0 rounded-xl border-2 text-center text-2xl font-bold ${error ? 'border-red-700' : 'border-stone-300'} ${focus}`} />
        <button type="button" className={step} aria-label={t('inc', { label })} onClick={() => onChange(String(n + 1))}>+</button>
      </div>
      {error && <p id={`${id}-e`} className="mt-1 text-sm font-semibold text-red-800">⚠ {error}</p>}
    </div>
  )
}

const CATS = ['general', 'paeds']
const defaultShift = () => { const h = new Date().getHours(); return h >= 6 && h < 14 ? 'morning' : h >= 14 && h < 22 ? 'evening' : 'night' }

function ShiftUpdate() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const qc = useQueryClient()
  const [shift, setShift] = useState(defaultShift)
  const [oxStatus, setOxStatus] = useState<Oxygen['status']>('ok')
  const [f, setF] = useState<Record<string, string>>({})
  const [tried, setTried] = useState(false)
  const v = (k: string) => f[k] ?? '0'
  const set = (k: string) => (x: string) => setF((p) => ({ ...p, [k]: x }))
  const num = (k: string) => Number(v(k))

  const errs: Record<string, string> = {}
  const keys = [...CATS.flatMap((c) => [`${c}.occupied`, `${c}.free`, `${c}.reserved`]), 'icu.free', 'icu.ventilatorsFree', 'ox.cylindersFull', 'ox.cylindersEmpty', 'ox.concentrators']
  for (const k of keys) if (!/^\d+$/.test(v(k).trim())) errs[k] = t('errInt')
  for (const c of CATS) if (!errs[`${c}.reserved`] && num(`${c}.reserved`) > num(`${c}.free`)) errs[`${c}.reserved`] = t('errReserved')
  const err = (k: string) => (tried ? errs[k] : undefined)

  const m = useMutation({
    mutationFn: () => api<Snapshot>(`/hospitals/${hospitalId()}/updates`, {
      method: 'POST',
      body: JSON.stringify({
        shift,
        beds: Object.fromEntries(CATS.map((c) => [c, { occupied: num(`${c}.occupied`), free: num(`${c}.free`), reserved: num(`${c}.reserved`) }])),
        icu: { free: num('icu.free'), ventilatorsFree: num('icu.ventilatorsFree') },
        oxygen: { status: oxStatus, cylindersFull: num('ox.cylindersFull'), cylindersEmpty: num('ox.cylindersEmpty'), concentrators: num('ox.concentrators') },
      }),
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['hospitals'] }),
  })

  if (m.data) {
    const s = m.data
    return (
      <div className="space-y-4">
        <BackLink />
        <h1 role="status" className="text-2xl font-bold text-green-900">✓ {t('saved')}</h1>
        <p>{t('savedAt', { time: fmt.time(s.lastShiftUpdate) })}</p>
        <section className={card}>
          <h2 className="font-semibold">{t('beds')}</h2>
          <ul>{Object.entries(s.beds).map(([c, b]) => <li key={c}>{t(`cat_${c}`, { defaultValue: c })}: {t('occupied')} {b.occupied}, {t('free')} {b.free}{b.reserved != null ? `, ${t('reserved')} ${b.reserved}` : ''}</li>)}</ul>
          <h2 className="mt-2 font-semibold">{t('icu')}</h2>
          <p>{t('free')} {s.icu.free}, {t('ventilatorsFree')} {s.icu.ventilatorsFree}</p>
          <h2 className="mt-2 font-semibold">{t('oxygen')}</h2>
          <p>{t(s.oxygen.status)} · {t('cylindersFull')} {s.oxygen.cylindersFull}, {t('cylindersEmpty')} {s.oxygen.cylindersEmpty}, {t('concentrators')} {s.oxygen.concentrators}</p>
        </section>
      </div>
    )
  }

  const choice = (name: string, opts: string[], val: string, onPick: (x: string) => void, legend: string, prefix = '') => (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="mt-1 grid grid-cols-3 gap-2">
        {opts.map((o) => (
          <label key={o} className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-stone-300 font-semibold has-[:checked]:border-amber-700 has-[:checked]:bg-amber-100 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-amber-600">
            <input type="radio" name={name} value={o} checked={val === o} onChange={() => onPick(o)} className="sr-only" />
            {val === o ? '● ' : '○ '}{t(prefix + o)}
          </label>
        ))}
      </div>
    </fieldset>
  )

  return (
    <form className="space-y-5" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (!Object.keys(errs).length) m.mutate() }}>
      <BackLink />
      <h1 className="text-2xl font-bold">{t('shiftUpdate')}</h1>
      {choice('shift', ['morning', 'evening', 'night'], shift, setShift, t('shift'), 'shift_')}
      <fieldset className={`${card} space-y-4`}>
        <legend className="px-1 text-lg font-semibold">{t('beds')}</legend>
        {CATS.map((c) => (
          <div key={c} className="space-y-3">
            <h3 className="font-semibold text-amber-900">{t(`cat_${c}`)}</h3>
            {(['occupied', 'free', 'reserved'] as const).map((k) => (
              <Stepper key={k} label={`${t(`cat_${c}`)} · ${t(k)}`} value={v(`${c}.${k}`)} onChange={set(`${c}.${k}`)} error={err(`${c}.${k}`)} />
            ))}
          </div>
        ))}
      </fieldset>
      <fieldset className={`${card} space-y-3`}>
        <legend className="px-1 text-lg font-semibold">{t('icu')}</legend>
        <Stepper label={`${t('icu')} · ${t('free')}`} value={v('icu.free')} onChange={set('icu.free')} error={err('icu.free')} />
        <Stepper label={t('ventilatorsFree')} value={v('icu.ventilatorsFree')} onChange={set('icu.ventilatorsFree')} error={err('icu.ventilatorsFree')} />
      </fieldset>
      <fieldset className={`${card} space-y-3`}>
        <legend className="px-1 text-lg font-semibold">{t('oxygen')}</legend>
        {choice('oxygen', ['ok', 'low', 'critical'], oxStatus, (x) => setOxStatus(x as Oxygen['status']), t('status'))}
        {(['cylindersFull', 'cylindersEmpty', 'concentrators'] as const).map((k) => (
          <Stepper key={k} label={t(k)} value={v(`ox.${k}`)} onChange={set(`ox.${k}`)} error={err(`ox.${k}`)} />
        ))}
      </fieldset>
      {tried && Object.keys(errs).length > 0 && <p role="alert" className="font-semibold text-red-800">⚠ {t('fixErrors')}</p>}
      {m.isError && <p role="alert" className="font-semibold text-red-800">⚠ {m.error.message}</p>}
      <button type="submit" disabled={m.isPending} className={`${primary} sticky bottom-20 min-h-14 w-full text-lg md:bottom-4`}>{m.isPending ? t('submitting') : t('submit')}</button>
    </form>
  )
}

function SosCard({ s }: { s: Sos }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const qc = useQueryClient()
  const [note, setNote] = useState('')
  const key = ['sosInbox', hospitalId()]
  const m = useMutation({
    mutationFn: () => api<Sos>(`/sos/${s.sosId}/ack`, { method: 'POST', body: JSON.stringify(note.trim() ? { note: note.trim() } : {}) }),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<{ items: Sos[] }>(key)
      qc.setQueryData<{ items: Sos[] }>(key, (d) => d && { items: d.items.map((x) => (x.sosId === s.sosId ? { ...x, status: 'acknowledged' as const, note: note.trim() || null } : x)) })
      return { prev }
    },
    onError: (_e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev) },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })
  const open = isOpen(s)
  return (
    <li className={`${card} ${open ? 'border-l-8 border-l-red-700 bg-amber-50' : 'text-stone-600'}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{open && <span className="mr-2 rounded bg-red-700 px-2 text-sm text-white">{t('open')}</span>}{t(`type_${s.type}`, { defaultValue: s.type })}</h2>
        <span className="text-sm">{fmt.ago(s.createdAt)}</span>
      </div>
      <p>{t('age', { band: s.ageBand })} · {t(`st_${s.status}`)}</p>
      {s.note && <p className="text-sm italic">“{s.note}”</p>}
      {open && (
        <div className="mt-3 space-y-2">
          <label htmlFor={`n-${s.sosId}`} className="block text-sm font-medium">{t('note')}</label>
          <input id={`n-${s.sosId}`} value={note} maxLength={500} placeholder={t('notePh')} onChange={(e) => setNote(e.target.value)}
            className={`min-h-11 w-full rounded-xl border-2 border-stone-300 px-3 ${focus}`} />
          <button className={`${primary} w-full`} disabled={m.isPending} onClick={() => m.mutate()}>{m.isPending ? t('acking') : t('ack')}</button>
        </div>
      )}
      {m.isError && <p role="alert" className="mt-2 font-semibold text-red-800">⚠ {t('ackFailed')}</p>}
    </li>
  )
}

function SosInbox() {
  const { t } = useTranslation('hospital')
  const q = useSos()
  const items = [...(q.data?.items ?? [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const seen = useRef<Set<string> | null>(null)
  const [announce, setAnnounce] = useState('')
  useEffect(() => {
    if (!q.data) return
    const prev = seen.current
    if (prev) {
      const fresh = q.data.items.filter((s) => !prev.has(s.sosId))
      if (fresh.length) setAnnounce(t('newSos', { type: fresh.map((s) => t(`type_${s.type}`, { defaultValue: s.type })).join(', ') }))
    }
    seen.current = new Set(q.data.items.map((s) => s.sosId))
  }, [q.data, t])
  return (
    <div className="space-y-4">
      <BackLink />
      <h1 className="text-2xl font-bold">{t('sosInbox')}</h1>
      <p aria-live="assertive" className="sr-only">{announce}</p>
      <Status q={q} />
      {q.isSuccess && !items.length && <p>{t('noSos')}</p>}
      <ul className="space-y-3">{items.map((s) => <SosCard key={s.sosId} s={s} />)}</ul>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route index element={<Home />} />
      <Route path="update" element={<ShiftUpdate />} />
      <Route path="sos" element={<SosInbox />} />
    </Routes>
  )
}
