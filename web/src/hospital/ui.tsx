import { useQuery } from '@tanstack/react-query'
import PageAbout from '../shared/PageAbout'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useEffect, useState, type ReactNode } from 'react'
import {
  AlertTriangle, ArrowLeft, Baby, BedDouble, Circle, CircleAlert, CircleCheck, CircleDot, Clock, Flame, HeartPulse, Minus, Plus, Snowflake, Truck, Wind, XCircle,
} from 'lucide-react'
import { api } from '../shared/api'
import { getSession } from '../shared/auth'

// ---------- Types (mirrors contracts/openapi.yaml) ----------
export type OxStatus = 'ok' | 'low' | 'critical'
export type Cat = 'resp' | 'cardiac' | 'paeds'
export type FPoint = { date: string; category: Cat; expected: number; capacityRatio?: number | null; drivers: string[] }
export type Hospital = { hospitalId: string; name: string; isDemoData: boolean
  capacity: { bedsFree: number; icuFree: number; oxygenStatus: OxStatus; lastShiftUpdate: string } | null }
export type SosStatus = 'sent' | 'routed' | 'acknowledged' | 'escalated' | 'closed'
export type Sos = { sosId: string; ageBand: string; type: string; geohash6: string; status: SosStatus; note?: string | null; createdAt: string }
export type Need = 'icu' | 'oxygen' | 'general'
export type TransferStatus = 'requested' | 'accepted' | 'rejected' | 'in_transit' | 'arrived' | 'cancelled'
export type Transfer = {
  transferId: string; fromHospitalId: string; fromName: string; toHospitalId: string; toName: string; ageBand: string; need: Need
  urgency: string; note?: string; sosId?: string; status: TransferStatus; reason?: string; bedReadyAt?: string; requestedAt: string
  history: { status: TransferStatus; ts: string }[]
}
export type ShiftRow = {
  ts: string; shift: string; beds: Record<string, { occupied: number; free: number }>; icu: { free: number; ventilatorsFree: number }
  oxygen: { status: OxStatus; cylindersFull: number }; supplies?: Record<string, number>; isSynthetic: boolean
}

// ---------- Data (query keys shared across pages so one fetch serves all) ----------
export const hid = () => getSession()?.scopeId ?? ''
export const districtOf = () => hid().slice(0, 6)
export const isOpenSos = (s: Sos) => s.status === 'sent' || s.status === 'routed' || s.status === 'escalated'
export const STALE_MS = 8 * 3600_000
export const ALERT_AT = 0.85

export const useHospital = () => {
  const q = useQuery({ queryKey: ['hospitals', districtOf()], queryFn: () => api<{ hospitals: Hospital[] }>(`/hospitals?districtId=${districtOf()}`) })
  return { ...q, hospital: q.data?.hospitals.find((h) => h.hospitalId === hid()) }
}
export const useSos = () => useQuery({ queryKey: ['sosInbox', hid()], refetchInterval: 10_000, queryFn: () => api<{ items: Sos[] }>(`/hospitals/${hid()}/sos`) })
export const useTransfers = (dir: 'incoming' | 'outgoing') => useQuery({
  queryKey: ['transfers', hid(), dir], refetchInterval: 10_000, queryFn: () => api<{ items: Transfer[] }>(`/hospitals/${hid()}/transfers?direction=${dir}`),
})
export const useForecast = () => useQuery({ queryKey: ['forecast', hid()], queryFn: () => api<{ series: FPoint[] }>(`/forecast/hospitals/${hid()}?days=7`) })
export const useUpdates = () => useQuery({ queryKey: ['updates', hid()], queryFn: () => api<{ items: ShiftRow[] }>(`/hospitals/${hid()}/updates?days=14`) })

// ---------- Formatting ----------
export function useFmt() {
  const { i18n } = useTranslation()
  const lng = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  const rtf = new Intl.RelativeTimeFormat(lng, { numeric: 'auto' })
  return {
    time: (iso: string) => new Date(iso).toLocaleString(lng, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }),
    clock: (ms: number | string) => new Date(ms).toLocaleTimeString(lng, { hour: 'numeric', minute: '2-digit' }),
    day: (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(lng, { weekday: 'short' }),
    date: (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(lng, { day: 'numeric', month: 'short' }),
    ago: (iso: string) => {
      const m = Math.round((new Date(iso).getTime() - Date.now()) / 60000)
      return Math.abs(m) < 60 ? rtf.format(m, 'minute') : Math.abs(m) < 1440 ? rtf.format(Math.round(m / 60), 'hour') : rtf.format(Math.round(m / 1440), 'day')
    },
  }
}

/** Minutes since a time, re-rendered every 30 s so waiting timers move without a refetch. */
export function useMinutesSince(iso: string) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t) }, [])
  return Math.max(0, Math.round((now - Date.parse(iso)) / 60000))
}

// ---------- Status vocabulary: tone + icon + word, the same on every screen ----------
export type Tone = 'crit' | 'warn' | 'active' | 'ok' | 'neutral'
const ICON: Record<Tone, typeof CircleDot> = { crit: AlertTriangle, warn: CircleAlert, active: CircleDot, ok: CircleCheck, neutral: Circle }

export function Chip({ tone, children, icon }: { tone: Tone; children: ReactNode; icon?: typeof CircleDot | null }) {
  const I = icon === undefined ? ICON[tone] : icon
  return <span className="hx-chip" data-tone={tone}>{I && <I size={14} strokeWidth={2.25} aria-hidden />}{children}</span>
}

export const sosTone = (s: SosStatus): Tone => (s === 'sent' || s === 'routed' || s === 'escalated' ? 'crit' : s === 'acknowledged' ? 'active' : 'neutral')
export const transferTone = (s: TransferStatus, incoming: boolean): Tone =>
  s === 'requested' ? (incoming ? 'warn' : 'active') : s === 'accepted' || s === 'in_transit' ? 'active' : s === 'arrived' ? 'ok' : 'neutral'
export const oxTone = (s: OxStatus): Tone => (s === 'critical' ? 'crit' : s === 'low' ? 'warn' : 'ok')
/** Waiting time: amber after 5 min, red after 15 for anything that needs a person. */
export const waitTone = (min: number): Tone | undefined => (min >= 15 ? 'crit' : min >= 5 ? 'warn' : undefined)

const SOS_ICON: Record<string, typeof Wind> = { breathing: Wind, chestPain: HeartPulse, cold: Snowflake, co: Flame, childUnwell: Baby, unconscious: CircleAlert }
export const sosIcon = (type: string) => SOS_ICON[type] ?? CircleAlert
export function SosIcon({ type }: { type: string }) {
  const I = SOS_ICON[type] ?? CircleAlert
  return <I size={20} aria-hidden />
}
export const NEED_ICON: Record<string, typeof Wind> = { icu: HeartPulse, oxygen: Wind, general: BedDouble }
export { Truck, XCircle, Clock }

export function Wait({ iso }: { iso: string }) {
  const { t } = useTranslation('hospital')
  const m = useMinutesSince(iso)
  const label = m < 60 ? t('x.waitMin', { n: m }) : m < 1440 ? t('x.waitHr', { n: Math.floor(m / 60), m: m % 60 }) : t('x.waitDay', { n: Math.floor(m / 1440) })
  return <span className="hx-wait" data-tone={waitTone(m)}>{label}</span>
}

// ---------- Layout pieces ----------
export function Head({ title, sub, back, actions, about }: { title: ReactNode; sub?: ReactNode; back?: { to: string; label: string }; actions?: ReactNode; about?: ReactNode }) {
  return (
    <header className="hx-head">
      <div>
        {back && <Link to={back.to} className="hx-crumb"><ArrowLeft size={16} aria-hidden />{back.label}</Link>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1>{title}</h1>{about ?? <PageAbout />}</div>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="hx-actions">{actions}</div>}
    </header>
  )
}

export function Panel({ title, meta, id, children, flush = true, icon }: { title: ReactNode; meta?: ReactNode; id: string; children: ReactNode; flush?: boolean; icon?: ReactNode }) {
  return (
    <section className="hx-panel" aria-labelledby={id}>
      <header><h2 id={id}>{icon}{title}</h2>{meta && <span className="hx-meta">{meta}</span>}</header>
      {flush ? children : <div className="hx-pad">{children}</div>}
    </section>
  )
}

export function DataBadge({ kind }: { kind: 'real' | 'modelled' | 'estimated' | 'demo' }) {
  const { t } = useTranslation('hospital')
  return <span className="hx-badge">{t(`badge_${kind}`)}</span>
}

export const Skel = ({ h = 20, w = '100%' }: { h?: number; w?: number | string }) => <div className="hx-skel" style={{ blockSize: h, inlineSize: w }} aria-hidden />
export function SkelRows({ n = 3 }: { n?: number }) {
  const { t } = useTranslation('hospital')
  return (
    <div className="hx-pad" role="status" aria-busy="true" style={{ display: 'grid', gap: 14 }}>
      <span className="hx-sr">{t('loading')}</span>
      {Array.from({ length: n }, (_, i) => <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Skel h={40} w={40} /><div style={{ flex: 1, display: 'grid', gap: 6 }}><Skel h={14} w="55%" /><Skel h={12} w="35%" /></div></div>)}
    </div>
  )
}

/** Loading → skeleton, error → plain words + retry. Renders nothing once data is there. */
export function QueryState({ q, rows = 3 }: { q: { isLoading: boolean; isError: boolean; refetch: () => unknown }; rows?: number }) {
  const { t } = useTranslation('hospital')
  if (q.isLoading) return <SkelRows n={rows} />
  if (q.isError) return (
    <div className="hx-pad" role="alert" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
      <span className="hx-err"><AlertTriangle size={16} aria-hidden />{t('x.loadFailed')}</span>
      <button type="button" className="hx-btn" onClick={() => q.refetch()}>{t('retry')}</button>
    </div>
  )
  return null
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="hx-empty">
      <CircleCheck size={22} aria-hidden />
      <b>{title}</b>
      {body && <p>{body}</p>}
      {action}
    </div>
  )
}

/** Number field with −/+ that a nurse can use one-handed: 48 px targets, keyboard-editable, shows last shift's value. */
/** `full` names the field without its group heading, for buttons a screen reader reads out of context. */
export function Stepper({ id, label, full = label, value, was, onChange, error }: { id: string; label: string; full?: string; value: string; was?: string; onChange: (v: string) => void; error?: string }) {
  const { t } = useTranslation('hospital')
  const n = Number(value) || 0
  const changed = was != null && value.trim() !== was
  return (
    <li className="hx-steprow" data-changed={changed || undefined}>
      <div style={{ display: 'grid', gap: 2, minInlineSize: 0 }}>
        <label htmlFor={id} className="hx-label"><span aria-hidden>{label}</span><span className="hx-sr">{full}</span></label>
        {was != null && <span className="hx-was">{changed ? t('x.wasChanged', { n: was }) : t('x.wasSame')}</span>}
      </div>
      <div className="hx-stepper" data-invalid={error ? '' : undefined}>
        <button type="button" aria-label={t('dec', { label: full })} onClick={() => onChange(String(Math.max(0, n - 1)))}><Minus size={18} aria-hidden /></button>
        <input id={id} inputMode="numeric" pattern="[0-9]*" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error}
          aria-describedby={error ? `${id}-e` : undefined} onFocus={(e) => e.target.select()} />
        <button type="button" aria-label={t('inc', { label: full })} onClick={() => onChange(String(n + 1))}><Plus size={18} aria-hidden /></button>
      </div>
      {error && <p id={`${id}-e`} className="hx-err"><AlertTriangle size={14} aria-hidden />{error}</p>}
    </li>
  )
}

/** Radio group drawn as a segmented control. */
export function Seg<T extends string>({ name, legend, value, options, onChange, label, tone }: {
  name: string; legend: string; value: T; options: readonly T[]; onChange: (v: T) => void; label: (v: T) => string; tone?: (v: T) => Tone | undefined
}) {
  return (
    <fieldset className="hx-field" style={{ border: 0, padding: 0, margin: 0, minInlineSize: 0 }}>
      <legend className="hx-label" style={{ marginBlockEnd: 6 }}>{legend}</legend>
      <div className="hx-seg">
        {options.map((o) => (
          <label key={o} data-tone={tone?.(o)}>
            <input type="radio" name={name} value={o} checked={value === o} onChange={() => onChange(o)} className="hx-sr" />
            {label(o)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
