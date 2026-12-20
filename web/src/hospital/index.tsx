import { useState } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Ambulance as AmbIcon, ArrowRight, ClipboardList, Plus, Users } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'
import './i18n'
import './hx.css'
import { api } from '../shared/api'
import Shell from './Shell'
import Today, { illness } from './Today'
import ShiftUpdate from './ShiftUpdate'
import { NewTransfer, SosPage, TransfersPage } from './Queues'
import { DataBadge, Empty, Head, Panel, QueryState, Seg, hid, useFmt, useForecast, type Tone } from './ui'

type AmbStatus = 'available' | 'onTrip' | 'out'
type Ambulance = { ambulanceId: string; regNo: string; type: 'BLS' | 'ALS' | 'PTV'; status: AmbStatus; updatedAt: string }
const AMB_TONE: Record<AmbStatus, Tone> = { available: 'ok', onTrip: 'active', out: 'neutral' }

function Fleet({ crew = false }: { crew?: boolean }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const qc = useQueryClient()
  const key = ['ambulances', hid()]
  const q = useQuery({ queryKey: key, queryFn: () => api<{ items: Ambulance[] }>(`/hospitals/${hid()}/ambulances`) })
  const [adding, setAdding] = useState(false)
  const [regNo, setRegNo] = useState('')
  const [type, setType] = useState<Ambulance['type']>('BLS')
  const m = useMutation({
    mutationFn: (a: Omit<Ambulance, 'updatedAt'>) => api<Ambulance>(`/hospitals/${hid()}/ambulances/${a.ambulanceId}`, {
      method: 'PUT', body: JSON.stringify({ regNo: a.regNo, type: a.type, status: a.status }),
    }),
    onMutate: async (a) => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<{ items: Ambulance[] }>(key)
      qc.setQueryData<{ items: Ambulance[] }>(key, (d) => d && { items: d.items.map((x) => (x.ambulanceId === a.ambulanceId ? { ...x, status: a.status } : x)) })
      return { prev }
    },
    onError: (_e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev) },
    onSuccess: () => { setRegNo(''); setAdding(false) },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })
  const items = q.data?.items ?? []
  const count = (s: AmbStatus) => items.filter((a) => a.status === s).length
  return (
    <div className="hx-page">
      <Head title={t('ambulances')} sub={crew ? t('crewHelp') : t('x.fleetSub')}
        actions={!crew && <button type="button" className="hx-btn hx-btn--primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />{t('ambAdd')}</button>} />
      {q.isSuccess && (
        <dl className="hx-kpis" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          {(['available', 'onTrip', 'out'] as const).map((s) => (
            <div key={s} className="hx-kpi"><dt>{t(`amb_${s}`)}</dt><dd><span className="hx-fig">{count(s)}</span></dd></div>
          ))}
        </dl>
      )}
      <section className="hx-panel" aria-label={t('ambulances')}>
        <QueryState q={q} />
        {q.isSuccess && !items.length && <Empty title={t('x.noFleet')} body={t('setupAmbulancesHelp')} />}
        <ul className="hx-queue">
          {items.map((a) => (
            <li key={a.ambulanceId} className="hx-qrow" style={{ gridTemplateColumns: 'auto minmax(0, 1fr) auto' }}>
              <span className="hx-qicon"><AmbIcon size={20} aria-hidden /></span>
              <span className="hx-qmain"><b className="num">{a.regNo}</b><span>{t(`x.amb_${a.type}`)} · {t('x.updatedShort', { ago: fmt.ago(a.updatedAt) })}</span></span>
              <div className="hx-qside" style={{ minInlineSize: 0 }}>
                <div className="hx-filter" role="radiogroup" aria-label={t('x.statusOf', { reg: a.regNo })}>
                  {(['available', 'onTrip', 'out'] as const).map((s) => (
                    <button key={s} type="button" role="radio" aria-checked={a.status === s} aria-selected={a.status === s} onClick={() => a.status !== s && m.mutate({ ...a, status: s })}>
                      {a.status === s && <span aria-hidden className="hx-dot" data-tone={AMB_TONE[s]} />}{t(`amb_${s}`)}
                    </button>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
        {m.isError && <p role="alert" className="hx-err hx-pad"><AlertTriangle size={14} aria-hidden />{t('x.actionFailed')}</p>}
      </section>
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent title={t('ambAdd')} description={t('setupAmbulancesHelp')}>
          <form className="hx" style={{ background: 'transparent', display: 'grid', gap: 16 }} onSubmit={(e) => {
            e.preventDefault()
            if (regNo.trim()) m.mutate({ ambulanceId: regNo.replace(/[^A-Za-z0-9]/g, '').slice(-20), regNo: regNo.trim(), type, status: 'available' })
          }}>
            <div className="hx-field">
              <label htmlFor="amb-reg">{t('regNo')}</label>
              <input id="amb-reg" className="hx-input" value={regNo} maxLength={20} placeholder="UP78 AB 1234" onChange={(e) => setRegNo(e.target.value)} autoFocus />
            </div>
            <Seg name="amb-type" legend={t('ambType')} value={type} options={['BLS', 'ALS', 'PTV'] as const} onChange={setType} label={(x) => t(`x.amb_${x}`)} />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="hx-btn" onClick={() => setAdding(false)}>{t('x.keep')}</button>
              <button type="submit" className="hx-btn hx-btn--primary" disabled={!regNo.trim() || m.isPending}>{t('ambAdd')}</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

type Count = number | '<5'
type Group = 'elderly' | 'children' | 'asthmaCopd' | 'cardiacHypertension' | 'pregnant'
type Catchment = { radiusKm: number; groups: Record<Group, { members: Count; dangerTonight: Count }>; total: { members: Count; dangerTonight: Count }; surgeWeight: number }
const GROUPS: Group[] = ['elderly', 'children', 'asthmaCopd', 'cardiacHypertension', 'pregnant']

const num = (c: Count) => (typeof c === 'number' ? c : null)

/** Seven daily expected values as a tiny line; the shape matters, not the axis. */
function Spark({ xs }: { xs: number[] }) {
  if (xs.length < 2) return <span />
  const lo = Math.min(...xs), hi = Math.max(...xs), span = hi - lo || 1
  const pts = xs.map((v, i) => `${(i / (xs.length - 1)) * 96},${26 - ((v - lo) / span) * 24}`).join(' ')
  const end = pts.split(' ').at(-1)!.split(',')
  return (
    <svg className="spark" viewBox="0 0 96 28" aria-hidden>
      <polyline points={pts} fill="none" stroke="var(--hx-accent)" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={end[0]} cy={end[1]} r="2.5" fill="var(--hx-accent)" />
    </svg>
  )
}

/** Who around the hospital is at risk tonight, and which illnesses are expected to rise (both modelled). */
function Area() {
  const { t } = useTranslation('hospital')
  const q = useQuery({ queryKey: ['catchment', hid()], queryFn: () => api<Catchment>(`/hospitals/${hid()}/catchment`) })
  const fq = useForecast()
  const series = fq.data?.series ?? []
  const rows = illness(series)
  const c = q.data
  const groups = c ? [...GROUPS].sort((a, b) => (num(c.groups[b].dangerTonight) ?? 0) - (num(c.groups[a].dangerTonight) ?? 0)) : []
  const most = c ? Math.max(1, ...GROUPS.map((g) => num(c.groups[g].members) ?? 0)) : 1
  const danger = c ? num(c.total.dangerTonight) : null
  const effect = c ? Math.round((c.surgeWeight - 1) * 100) : 0
  return (
    <div className="hx-page">
      <Head title={t('nearbyTitle')} sub={t('nearbyHelp')} />
      <QueryState q={q} />
      {c && (
        <dl className="hx-kpis">
          <div className="hx-kpi" data-tone={danger ? 'crit' : undefined}><dt>{t('ca_danger')}</dt><dd><span className="hx-fig">{c.total.dangerTonight}</span></dd></div>
          <div className="hx-kpi"><dt>{t('x.registered', { km: c.radiusKm })}</dt><dd><span className="hx-fig">{c.total.members}</span></dd></div>
          <div className="hx-kpi"><dt>{t('x.surgeEffect')}</dt><dd><span className="hx-fig">{effect > 0 ? '+' : ''}{effect}%</span><span className="hx-delta">{t('x.surgeHelp', { w: c.surgeWeight.toFixed(2) })}</span></dd></div>
        </dl>
      )}
      <div className="hx-grid hx-grid--main">
        <Panel id="ca-h" title={t('x.riskTonight')} meta={<DataBadge kind="estimated" />}>
          {c && (
            <>
              <ul className="hx-risk">
                {groups.map((g) => {
                  const m = num(c.groups[g].members), d = num(c.groups[g].dangerTonight)
                  return (
                    <li key={g} className="hx-riskrow">
                      <b>{t(`ca_${g}`)}</b>
                      <span className="hx-meter2" data-hidden={m == null || undefined} title={m == null ? t('x.hiddenFew') : undefined}>
                        {m != null && <i style={{ inlineSize: `${(m / most) * 100}%` }} />}
                        {d != null && d > 0 && <i style={{ inlineSize: `${(d / most) * 100}%` }} />}
                      </span>
                      <span className="hx-num">{t('x.inDanger', { d: c.groups[g].dangerTonight, m: c.groups[g].members })}</span>
                    </li>
                  )
                })}
              </ul>
              <p className="hx-legend hx-pad" style={{ marginBlockStart: 0, paddingBlockStart: 0 }}>
                <span><i style={{ background: 'var(--hx-crit)' }} />{t('ca_dangerCol')}</span>
                <span><i style={{ background: 'color-mix(in oklab, var(--hx-accent) 35%, var(--hx-surface))' }} />{t('x.registered', { km: c.radiusKm })}</span>
              </p>
              <p className="hx-foot">{t('ca_privacy')}</p>
            </>
          )}
        </Panel>
        <Panel id="il-h" title={t('ill_title')} meta={<DataBadge kind="estimated" />}>
          <QueryState q={fq} />
          <ul>
            {rows.map((r) => (
              <li key={r.c} className="hx-ill">
                <span>
                  <b>{t(`sc_${r.c}`)}</b>
                  <span className="hx-tags">{(r.drivers.length ? r.drivers : ['none']).map((d) => <span key={d} className="hx-tag">{t(`drv_${d}`)}</span>)}</span>
                </span>
                <Spark xs={series.filter((p) => p.category === r.c).sort((a, b) => a.date.localeCompare(b.date)).map((p) => p.expected)} />
                <span className="hx-num">
                  <b>{r.total}</b>
                  <span className="hx-small hx-muted">{r.pct == null || r.pct === 0 ? t('b_riseSame') : t(r.pct > 0 ? 'b_riseUp' : 'b_riseDown', { n: Math.abs(r.pct) })}</span>
                </span>
              </li>
            ))}
          </ul>
          {rows.length > 0 && <p className="hx-foot">{t('x.expected7')}</p>}
        </Panel>
      </div>
    </div>
  )
}

/** First-time setup: a hospital with no capacity data yet adds it here. */
function Setup() {
  const { t } = useTranslation('hospital')
  const steps = [['/hospital/update', 'setupManual', 'setupManualHelp', ClipboardList], ['/hospital/ambulances', 'setupAmbulances', 'setupAmbulancesHelp', AmbIcon]] as const
  return (
    <div className="hx-page" style={{ maxInlineSize: '44rem' }}>
      <Head title={t('setupTitle')} sub={t('setupNeededHelp')} back={{ to: '/hospital', label: t('x.nav.today') }} />
      <ol className="hx-panel hx-tasks">
        {steps.map(([to, title, help, I], i) => (
          <li key={to}>
            <Link to={to} className="hx-task" style={{ gridTemplateColumns: 'auto minmax(0, 1fr) auto' }}>
              <span className="hx-qicon"><I size={20} aria-hidden /></span>
              <span style={{ display: 'grid', gap: 2 }}><b>{i + 1}. {t(title)}</b><span className="hx-small hx-muted">{t(help)}</span></span>
              <ArrowRight size={18} aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  )
}

function NotFound() {
  const { t } = useTranslation('hospital')
  return <Empty title={t('x.notFound')} action={<Link to="/hospital" className="hx-btn"><Users size={16} aria-hidden />{t('x.nav.today')}</Link>} />
}

/** Ambulance crew: their hospital's fleet, status buttons only (the API refuses anything else). */
export function CrewApp() {
  return <div className="hx" style={{ padding: '20px 16px 96px' }}><Fleet crew /></div>
}

export default function App() {
  return (
    <Shell>
      <Routes>
        <Route index element={<Today />} />
        <Route path="setup" element={<Setup />} />
        <Route path="update/*" element={<ShiftUpdate />} />
        <Route path="sos" element={<SosPage />} />
        <Route path="transfers" element={<TransfersPage />} />
        <Route path="transfers/new" element={<NewTransfer />} />
        <Route path="ambulances" element={<Fleet />} />
        <Route path="nearby" element={<Area />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Shell>
  )
}
