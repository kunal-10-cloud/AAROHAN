import { useEffect, useRef, useState } from 'react'
import { Link, Route, Routes, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import './i18n'
import { api } from '../shared/api'
import { getSession } from '../shared/auth'
import { Catchment } from './Catchment'
import { IllnessRising } from './Dashboard'
import Board from './Board'
import './wayfind.css'
import { csvTemplate, parseCsv, parseRows } from './csv'

type Oxygen = { status: 'ok' | 'low' | 'critical'; cylindersFull: number; cylindersEmpty: number; concentrators: number }
type BedCount = { occupied: number; free: number; reserved?: number }
type Snapshot = {
  hospitalId: string; beds: Record<string, BedCount>; icu: { free: number; ventilatorsFree: number; reserved?: number }; oxygen: Oxygen; lastShiftUpdate: string
  staffOnDuty?: Record<string, { doctors: number; nurses: number }>; blood?: Record<string, number>; supplies?: Record<string, number>
}
type SosStatus = 'sent' | 'routed' | 'acknowledged' | 'escalated' | 'closed'
type Sos = { sosId: string; ageBand: string; type: string; geohash6: string; status: SosStatus; note?: string | null; createdAt: string }

const focus = ''  // focus ring comes from .wf :focus-visible
const btn = 'wf-btn'
const primary = 'wf-btn wf-btn--primary'
const outline = 'wf-btn'
const card = 'wf-panel wf-pad'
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
  return <Link to="/hospital" className="wf-link inline-flex min-h-11 items-center">← {t('back')}</Link>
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
const DEPTS = ['emergency', 'medicine', 'paediatrics']
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
const SUPPLIES = ['nebulisers', 'inhalers', 'fluVaccines', 'antivirals', 'blankets', 'warmers']
const OX_KEYS = ['cylindersFull', 'cylindersEmpty', 'concentrators'] as const

// Flat form values (as strings) from a snapshot, keyed the same way as the form fields.
function formFrom(s: Snapshot): Record<string, string> {
  const f: Record<string, string> = { 'icu.free': String(s.icu.free), 'icu.ventilatorsFree': String(s.icu.ventilatorsFree) }
  for (const [c, b] of Object.entries(s.beds)) for (const [k, n] of Object.entries(b)) f[`${c}.${k}`] = String(n)
  for (const k of OX_KEYS) f[`ox.${k}`] = String(s.oxygen[k] ?? 0)
  for (const [d, x] of Object.entries(s.staffOnDuty ?? {})) { f[`staff.${d}.doctors`] = String(x.doctors); f[`staff.${d}.nurses`] = String(x.nurses) }
  for (const [g, n] of Object.entries(s.blood ?? {})) f[`blood.${g}`] = String(n)
  for (const [k, n] of Object.entries(s.supplies ?? {})) f[`sup.${k}`] = String(n)
  return f
}
const defaultShift = () => { const h = new Date().getHours(); return h >= 6 && h < 14 ? 'morning' : h >= 14 && h < 22 ? 'evening' : 'night' }

function ShiftUpdate() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const qc = useQueryClient()
  const [shift, setShift] = useState(defaultShift)
  const [oxStatus, setOxStatus] = useState<Oxygen['status']>('ok')
  const [f, setF] = useState<Record<string, string>>({})
  const [tried, setTried] = useState(false)
  // P11-FR9: pre-fill from the latest snapshot and ask before saving a >50% change.
  const last = useQuery({ queryKey: ['snapshot', hospitalId()], queryFn: () => api<Snapshot>(`/hospitals/${hospitalId()}/snapshot`), retry: false })
  const prev = last.data ? formFrom(last.data) : {}
  // Once: a later refetch (window focus, another staff save) must not wipe values typed or uploaded since.
  const prefilled = useRef(false)
  useEffect(() => {
    if (!last.data || prefilled.current) return
    prefilled.current = true
    setF((p) => ({ ...formFrom(last.data!), ...p }))
    setOxStatus(last.data.oxygen.status)
  }, [last.data])
  const v = (k: string) => f[k] ?? '0'
  const set = (k: string) => (x: string) => setF((p) => ({ ...p, [k]: x }))
  const num = (k: string) => Number(v(k))

  const errs: Record<string, string> = {}
  const keys = [...CATS.flatMap((c) => [`${c}.occupied`, `${c}.free`, `${c}.reserved`]), 'icu.free', 'icu.ventilatorsFree', ...OX_KEYS.map((k) => `ox.${k}`),
    ...DEPTS.flatMap((d) => [`staff.${d}.doctors`, `staff.${d}.nurses`]), ...BLOOD.map((g) => `blood.${g}`), ...SUPPLIES.map((k) => `sup.${k}`)]
  for (const k of keys) if (!/^\d+$/.test(v(k).trim())) errs[k] = t('errInt')
  for (const c of CATS) if (!errs[`${c}.reserved`] && num(`${c}.reserved`) > num(`${c}.free`)) errs[`${c}.reserved`] = t('errReserved')
  const err = (k: string) => (tried ? errs[k] : undefined)

  // Spreadsheet in/out: one row per field above, plus the oxygen status. Upload fills the form; nothing is saved until Submit.
  const csvKeys = keys.flatMap((k) => (k === 'ox.cylindersFull' ? ['ox.status', k] : [k]))
  const labelOf = (k: string) => {
    const [a, b, c] = k.split('.')
    if (CATS.includes(a)) return `${t(`cat_${a}`)} · ${t(b)}`
    if (a === 'icu') return b === 'free' ? `${t('icu')} · ${t('free')}` : t('ventilatorsFree')
    if (a === 'ox') return b === 'status' ? `${t('oxygen')} · ${t('status')} (ok / low / critical)` : `${t('oxygen')} · ${t(b)}`
    if (a === 'staff') return `${t(`dept_${b}`)} · ${t(c)}`
    if (a === 'blood') return t('bloodUnits', { group: b })
    return t(`sup_${b}`)
  }
  const [csv, setCsv] = useState<{ name: string; filled: number; errors: string[]; fileError?: string } | null>(null)
  function downloadTemplate() {
    const rows = csvKeys.map((k) => ({ key: k, label: labelOf(k), value: k === 'ox.status' ? oxStatus : v(k) }))
    const url = URL.createObjectURL(new Blob([csvTemplate(rows)], { type: 'text/csv' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `${hospitalId()}-shift-update.csv` })
    document.body.append(a)  // Safari drops downloads from detached links or URLs revoked straight away
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
  async function readCsv(file: File) {
    if (file.size > 1_000_000) return setCsv({ name: file.name, filled: 0, errors: [], fileError: t('csvTooBig') })
    const allowed = new Set(csvKeys)
    let parsed
    if (/\.xlsx$/i.test(file.name)) {
      try {
        const { readSheet } = await import('read-excel-file/browser') // loaded only when an Excel file is chosen
        const cell = (x: unknown) => (x == null ? '' : x instanceof Date ? x.toISOString() : String(x))
        parsed = parseRows((await readSheet(file)).map((row) => row.map(cell)), allowed)
      } catch {
        return setCsv({ name: file.name, filled: 0, errors: [], fileError: t('csvBadFile') })
      }
    } else {
      parsed = parseCsv(await file.text(), allowed)
    }
    const { values, errors } = parsed
    const { 'ox.status': ox, ...counts } = values
    if (ox !== undefined) {
      if (ox === 'ok' || ox === 'low' || ox === 'critical') setOxStatus(ox)
      else errors.push(`ox.status: "${ox}" must be ok, low or critical`)
    }
    setF((x) => ({ ...x, ...counts }))
    setTried(true) // show any non-number values from the file at once
    setCsv({ name: file.name, filled: Object.keys(values).length, errors })
  }

  const m = useMutation({
    mutationFn: () => api<Snapshot>(`/hospitals/${hospitalId()}/updates`, {
      method: 'POST',
      body: JSON.stringify({
        shift,
        beds: Object.fromEntries(CATS.map((c) => [c, { occupied: num(`${c}.occupied`), free: num(`${c}.free`), reserved: num(`${c}.reserved`) }])),
        icu: { free: num('icu.free'), ventilatorsFree: num('icu.ventilatorsFree') },
        oxygen: { status: oxStatus, cylindersFull: num('ox.cylindersFull'), cylindersEmpty: num('ox.cylindersEmpty'), concentrators: num('ox.concentrators') },
        staffOnDuty: Object.fromEntries(DEPTS.map((d) => [d, { doctors: num(`staff.${d}.doctors`), nurses: num(`staff.${d}.nurses`) }])),
        blood: Object.fromEntries(BLOOD.map((g) => [g, num(`blood.${g}`)])),
        supplies: Object.fromEntries(SUPPLIES.map((k) => [k, num(`sup.${k}`)])),
      }),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['hospitals'] }); qc.invalidateQueries({ queryKey: ['snapshot'] }); qc.invalidateQueries({ queryKey: ['updates'] }) },
  })
  const bigChanges = keys.filter((k) => { const o = Number(prev[k]); return o > 0 && Math.abs(num(k) - o) > o / 2 })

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
    <form className="space-y-5" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (Object.keys(errs).length) return
      if (bigChanges.length && !window.confirm(t('bigChange', { n: bigChanges.length }))) return
      m.mutate() }}>
      <BackLink />
      <h1 className="text-2xl font-bold">{t('shiftUpdate')}</h1>
      {last.data && <p className="text-sm">{t('prefilled', { time: fmt.time(last.data.lastShiftUpdate) })}</p>}
      <section className={`${card} space-y-3`} aria-labelledby="csv-h">
        <h2 id="csv-h" className="text-lg font-semibold">{t('csvTitle')}</h2>
        <p className="text-sm text-stone-700">{t('csvHelp')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={downloadTemplate} className={outline}>{t('csvTemplate')}</button>
          <label className={`${primary} cursor-pointer has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-amber-600`}>
            {t('csvUpload')}
            <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only"
              onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) readCsv(file) }} />
          </label>
        </div>
        {csv?.fileError && <p role="alert" className="font-semibold text-red-800">{csv.fileError}</p>}
        {csv && !csv.fileError && (
          <div role="status" className="space-y-1">
            <p className="font-semibold">{t('csvFilled', { n: csv.filled, name: csv.name })}</p>
            {csv.errors.length > 0 && (
              <>
                <p className="font-semibold text-red-800">{t('csvSkipped', { count: csv.errors.length })}</p>
                <ul className="list-disc pl-5 text-sm text-red-800">{csv.errors.slice(0, 20).map((x) => <li key={x}>{x}</li>)}</ul>
              </>
            )}
          </div>
        )}
      </section>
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
        {OX_KEYS.map((k) => (
          <Stepper key={k} label={t(k)} value={v(`ox.${k}`)} onChange={set(`ox.${k}`)} error={err(`ox.${k}`)} />
        ))}
      </fieldset>
      <fieldset className={`${card} space-y-3`}>
        <legend className="px-1 text-lg font-semibold">{t('staffOnDuty')}</legend>
        {DEPTS.flatMap((d) => (['doctors', 'nurses'] as const).map((k) => (
          <Stepper key={`${d}.${k}`} label={`${t(`dept_${d}`)} · ${t(k)}`} value={v(`staff.${d}.${k}`)} onChange={set(`staff.${d}.${k}`)} error={err(`staff.${d}.${k}`)} />
        )))}
      </fieldset>
      <fieldset className={`${card} grid grid-cols-2 gap-3`}>
        <legend className="px-1 text-lg font-semibold">{t('blood')}</legend>
        {BLOOD.map((g) => <Stepper key={g} label={t('bloodUnits', { group: g })} value={v(`blood.${g}`)} onChange={set(`blood.${g}`)} error={err(`blood.${g}`)} />)}
      </fieldset>
      <fieldset className={`${card} space-y-3`}>
        <legend className="px-1 text-lg font-semibold">{t('supplies')}</legend>
        {SUPPLIES.map((k) => <Stepper key={k} label={t(`sup_${k}`)} value={v(`sup.${k}`)} onChange={set(`sup.${k}`)} error={err(`sup.${k}`)} />)}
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
      <Link to={`/hospital/transfers/new?sos=${s.sosId}&age=${encodeURIComponent(s.ageBand)}`} className={`${btn} mt-2 w-full border-2 border-amber-700 text-amber-900`}>
        {t('transferFromSos')}
      </Link>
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

type Need = 'icu' | 'oxygen' | 'general'
type TransferStatus = 'requested' | 'accepted' | 'rejected' | 'in_transit' | 'arrived' | 'cancelled'
type Transfer = {
  transferId: string; fromHospitalId: string; fromName: string; toHospitalId: string; toName: string; ageBand: string; need: Need
  urgency: string; note?: string; sosId?: string; status: TransferStatus; reason?: string; bedReadyAt?: string; requestedAt: string
  history: { status: TransferStatus; ts: string }[]
}
type Candidate = { hospitalId: string; name: string; distanceKm: number; freeOfNeed: number; lastShiftUpdate: string; score: number }
type Ambulance = { ambulanceId: string; regNo: string; type: 'BLS' | 'ALS' | 'PTV'; status: 'available' | 'onTrip' | 'out'; updatedAt: string }

const input = 'min-h-11 w-full border-2 border-[var(--wf-ink)] bg-[var(--wf-paper-3)] px-3'

function Select({ label, value, options, onChange, prefix = '' }: { label: string; value: string; options: string[]; onChange: (v: string) => void; prefix?: string }) {
  const { t } = useTranslation('hospital')
  const id = `s-${label.replace(/\W+/g, '-')}`
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={input}>
        {options.map((o) => <option key={o} value={o}>{t(prefix + o, { defaultValue: o })}</option>)}
      </select>
    </div>
  )
}

function NewTransfer() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const qc = useQueryClient()
  const [params] = useSearchParams()  // opened from an SOS card: linked and age pre-filled
  const [ageBand, setAgeBand] = useState(params.get('age') ?? '60-74')
  const [need, setNeed] = useState<Need>('icu')
  const [urgency, setUrgency] = useState(params.get('sos') ? 'critical' : 'urgent')
  const [note, setNote] = useState('')
  const [sosId, setSosId] = useState(params.get('sos') ?? '')
  const cq = useQuery({
    queryKey: ['candidates', hospitalId(), need],
    queryFn: () => api<{ candidates: Candidate[] }>(`/hospitals/${hospitalId()}/transfer-candidates?need=${need}`),
  })
  const m = useMutation({
    mutationFn: (toHospitalId: string) => api<Transfer>('/transfers', {
      method: 'POST',
      body: JSON.stringify({ toHospitalId, ageBand, need, urgency, ...(note.trim() && { note: note.trim() }), ...(sosId.trim() && { sosId: sosId.trim() }) }),
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['transfers'] }),
  })
  if (m.data) return (
    <div className="space-y-4">
      <BackLink />
      <h1 role="status" className="text-2xl font-bold text-green-900">✓ {t('trSent', { name: m.data.toName })}</h1>
      <Link to="/hospital/transfers" className={primary}>{t('transfers')}</Link>
    </div>
  )
  return (
    <div className="space-y-4">
      <BackLink />
      <h1 className="text-2xl font-bold">{t('trNew')}</h1>
      <section className={`${card} space-y-3`}>
        <Select label={t('ageBand')} value={ageBand} options={['0-4', '5-17', '18-59', '60-74', '75+']} onChange={setAgeBand} />
        <Select label={t('need')} value={need} options={['icu', 'oxygen', 'general']} onChange={(x) => setNeed(x as Need)} prefix="need_" />
        <Select label={t('urgency')} value={urgency} options={['critical', 'urgent', 'routine']} onChange={setUrgency} prefix="urg_" />
        <div>
          <label htmlFor="tr-note" className="block text-sm font-medium">{t('trNote')}</label>
          <input id="tr-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} className={input} />
        </div>
        <div>
          <label htmlFor="tr-sos" className="block text-sm font-medium">{t('trSos')}</label>
          <input id="tr-sos" value={sosId} maxLength={200} onChange={(e) => setSosId(e.target.value)} className={input} />
        </div>
      </section>
      <h2 className="text-lg font-semibold">{t('candidates')}</h2>
      <Status q={cq} />
      {cq.isSuccess && !cq.data.candidates.length && <p>{t('noCandidates')}</p>}
      <ol className="space-y-3">
        {cq.data?.candidates.map((c, i) => (
          <li key={c.hospitalId} className={card}>
            <h3 className="font-bold">{i + 1}. {c.name}</h3>
            <p>{t('candLine', { km: c.distanceKm, free: c.freeOfNeed })} · {t('lastUpdate', { time: fmt.ago(c.lastShiftUpdate) })}</p>
            <button className={`${primary} mt-2 w-full`} disabled={m.isPending} onClick={() => m.mutate(c.hospitalId)}>{t('trSend')}</button>
          </li>
        ))}
      </ol>
      {m.isError && <p role="alert" className="font-semibold text-red-800">⚠ {m.error.message}</p>}
    </div>
  )
}

function TransferCard({ x, incoming }: { x: Transfer; incoming: boolean }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const qc = useQueryClient()
  const [bedReadyAt, setBedReadyAt] = useState('')
  const [reason, setReason] = useState('noBed')
  const m = useMutation({
    mutationFn: ([path, body]: [string, object]) => api<Transfer>(`/transfers/${x.transferId}/${path}`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['transfers'] }),
  })
  const s = m.data?.status ?? x.status
  const act = (label: string, path: string, body: object, cls = outline) =>
    <button className={cls} disabled={m.isPending} onClick={() => m.mutate([path, body])}>{label}</button>
  return (
    <li className={`${card} ${s === 'requested' ? 'border-l-8 border-l-amber-700' : ''}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{incoming ? t('trFrom', { name: x.fromName }) : t('trTo', { name: x.toName })}</h2>
        <span className="rounded bg-stone-200 px-2 text-sm font-semibold">{t(`ts_${s}`)}</span>
      </div>
      <p>{t(`need_${x.need}`)} · {t(`urg_${x.urgency}`)} · {t('age', { band: x.ageBand })}</p>
      {x.note && <p className="text-sm italic">“{x.note}”</p>}
      {(m.data?.bedReadyAt ?? x.bedReadyAt) && <p className="text-sm">{t('bedReadyAt')}: {m.data?.bedReadyAt ?? x.bedReadyAt}</p>}
      {x.reason && <p className="text-sm">{t('reason')}: {t(`rs_${x.reason}`)}</p>}
      <ol className="mt-2 text-sm text-stone-700">
        {(m.data?.history ?? x.history).map((h) => <li key={h.status + h.ts}>{t(`ts_${h.status}`)} · {fmt.time(h.ts)}</li>)}
      </ol>
      <div className="mt-3 flex flex-wrap gap-2">
        {incoming && s === 'requested' && (
          <>
            <div className="w-full">
              <label htmlFor={`b-${x.transferId}`} className="block text-sm font-medium">{t('bedReadyAt')}</label>
              <input id={`b-${x.transferId}`} value={bedReadyAt} placeholder="15:30" onChange={(e) => setBedReadyAt(e.target.value)} className={input} />
            </div>
            {act(t('accept'), 'accept', bedReadyAt.trim() ? { bedReadyAt: bedReadyAt.trim() } : {}, primary)}
            <div className="w-full"><Select label={t('reason')} value={reason} options={['noBed', 'noSpecialist', 'other']} onChange={setReason} prefix="rs_" /></div>
            {act(t('reject'), 'reject', { reason })}
          </>
        )}
        {!incoming && s === 'accepted' && act(t('markInTransit'), 'status', { status: 'in_transit' }, primary)}
        {!incoming && (s === 'requested' || s === 'accepted') && act(t('cancel'), 'status', { status: 'cancelled' })}
        {incoming && s === 'in_transit' && act(t('markArrived'), 'status', { status: 'arrived' }, primary)}
        {!incoming && s === 'rejected' && <Link to="/hospital/transfers/new" className={primary}>{t('pickNext')}</Link>}
      </div>
      {m.isError && <p role="alert" className="mt-2 font-semibold text-red-800">⚠ {m.error.message}</p>}
    </li>
  )
}

function Transfers() {
  const { t } = useTranslation('hospital')
  const [dir, setDir] = useState<'incoming' | 'outgoing'>('incoming')
  const q = useQuery({
    queryKey: ['transfers', hospitalId(), dir],
    queryFn: () => api<{ items: Transfer[] }>(`/hospitals/${hospitalId()}/transfers?direction=${dir}`),
    refetchInterval: 10_000,
  })
  return (
    <div className="space-y-4">
      <BackLink />
      <h1 className="text-2xl font-bold">{t('transfers')}</h1>
      <Link to="new" className={`${primary} w-full`}>{t('trNew')}</Link>
      <div role="group" aria-label={t('transfers')} className="grid grid-cols-2 gap-2">
        {(['incoming', 'outgoing'] as const).map((d) => (
          <button key={d} aria-pressed={dir === d} onClick={() => setDir(d)} className={dir === d ? primary : outline}>{t(d)}</button>
        ))}
      </div>
      <Status q={q} />
      {q.isSuccess && !q.data.items.length && <p>{t('noTransfers')}</p>}
      <ul className="space-y-3">{q.data?.items.map((x) => <TransferCard key={x.transferId} x={x} incoming={dir === 'incoming'} />)}</ul>
    </div>
  )
}

function Ambulances({ crew = false }: { crew?: boolean }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const qc = useQueryClient()
  const key = ['ambulances', hospitalId()]
  const q = useQuery({ queryKey: key, queryFn: () => api<{ items: Ambulance[] }>(`/hospitals/${hospitalId()}/ambulances`) })
  const [regNo, setRegNo] = useState('')
  const [type, setType] = useState<Ambulance['type']>('BLS')
  const m = useMutation({
    mutationFn: (a: Omit<Ambulance, 'updatedAt'>) => api<Ambulance>(`/hospitals/${hospitalId()}/ambulances/${a.ambulanceId}`, {
      method: 'PUT', body: JSON.stringify({ regNo: a.regNo, type: a.type, status: a.status }),
    }),
    onSuccess: () => { setRegNo(''); qc.invalidateQueries({ queryKey: key }) },
  })
  const items = q.data?.items ?? []
  const counts = Object.fromEntries((['available', 'onTrip', 'out'] as const).map((s) => [s, items.filter((a) => a.status === s).length]))
  return (
    <div className="space-y-4">
      {!crew && <BackLink />}
      <h1 className="text-2xl font-bold">{t('ambulances')}</h1>
      {crew && <p className="text-stone-700">{t('crewHelp')}</p>}
      <Status q={q} />
      {q.isSuccess && (
        <dl className={`${card} grid grid-cols-3 gap-2 text-center`}>
          {Object.entries(counts).map(([s, n]) => <div key={s}><dt className="text-sm">{t(`amb_${s}`)}</dt><dd className="text-3xl font-bold">{n}</dd></div>)}
        </dl>
      )}
      <ul className="space-y-3">
        {items.map((a) => (
          <li key={a.ambulanceId} className={card}>
            <h2 className="font-bold">{a.regNo} · {a.type}</h2>
            <p className="text-sm">{t(`amb_${a.status}`)} · {fmt.ago(a.updatedAt)}</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(['available', 'onTrip', 'out'] as const).map((s) => (
                <button key={s} aria-pressed={a.status === s} disabled={m.isPending} onClick={() => m.mutate({ ...a, status: s })}
                  className={a.status === s ? primary : outline}>{t(`amb_${s}`)}</button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {!crew && <form className={`${card} space-y-3`} onSubmit={(e) => {
        e.preventDefault()
        if (regNo.trim()) m.mutate({ ambulanceId: regNo.replace(/[^A-Za-z0-9]/g, '').slice(-20), regNo: regNo.trim(), type, status: 'available' })
      }}>
        <h2 className="text-lg font-semibold">{t('ambAdd')}</h2>
        <div>
          <label htmlFor="amb-reg" className="block text-sm font-medium">{t('regNo')}</label>
          <input id="amb-reg" value={regNo} maxLength={20} onChange={(e) => setRegNo(e.target.value)} className={input} />
        </div>
        <Select label={t('ambType')} value={type} options={['BLS', 'ALS', 'PTV']} onChange={(x) => setType(x as Ambulance['type'])} />
        <button type="submit" className={`${primary} w-full`} disabled={m.isPending}>{t('ambAdd')}</button>
      </form>}
      {m.isError && <p role="alert" className="font-semibold text-red-800">⚠ {m.error.message}</p>}
    </div>
  )
}

/** Which illnesses are expected to rise and who around the hospital is at risk (both modelled estimates). */
function Nearby() {
  const { t } = useTranslation('hospital')
  return (
    <div className="space-y-4">
      <BackLink />
      <h1 className="text-2xl font-bold">{t('nearbyTitle')}</h1>
      <p className="text-stone-700">{t('nearbyHelp')}</p>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <IllnessRising />
        <Catchment />
      </div>
    </div>
  )
}

/** Ambulance crew: the fleet of their hospital, status buttons only (the API refuses anything else). */
export function CrewApp() {
  return <div className="wf"><Ambulances crew /></div>
}

/** First-time setup: a hospital with no capacity data yet adds it here (by hand now; CSV upload next). */
function Setup() {
  const { t } = useTranslation('hospital')
  const steps = [['update', 'setupManual', 'setupManualHelp'], ['ambulances', 'setupAmbulances', 'setupAmbulancesHelp']] as const
  return (
    <div className="space-y-4">
      <BackLink />
      <h1 className="text-2xl font-bold">{t('setupTitle')}</h1>
      <p className="text-stone-700">{t('setupNeededHelp')}</p>
      <ol className="space-y-3">
        {steps.map(([to, title, help], i) => (
          <li key={to}>
            <Link to={`../${to}`} className={`${card} block hover:border-amber-700 ${focus}`}>
              <p className="text-lg font-semibold text-amber-900">{i + 1}. {t(title)} →</p>
              <p className="text-sm text-stone-700">{t(help)}</p>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function App() {
  return (
    <div className="wf">
    <Routes>
      <Route index element={<Board />} />
      <Route path="setup" element={<Setup />} />
      <Route path="update" element={<ShiftUpdate />} />
      <Route path="sos" element={<SosInbox />} />
      <Route path="transfers" element={<Transfers />} />
      <Route path="transfers/new" element={<NewTransfer />} />
      <Route path="ambulances" element={<Ambulances />} />
      <Route path="nearby" element={<Nearby />} />
    </Routes>
    </div>
  )
}
