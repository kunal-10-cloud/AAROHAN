import { useEffect, useRef, useState, type ReactNode } from 'react'
import './queues.css'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, ArrowLeft, ArrowLeftRight, Building2, CircleCheck, Clock, Info, List, MapPin, Phone, Plus, Send, Siren, type LucideIcon } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { api } from '../shared/api'
import {
  Chip, Empty, Head, NEED_ICON, Panel, QueryState, Seg, Wait, hid, isOpenSos, sosIcon, sosTone, transferTone, useFmt, useSos, useTransfers,
  type Need, type Sos, type Transfer, type TransferStatus,
} from './ui'

// ---------------- SOS ----------------

/** Acknowledge an SOS: the row updates at once and rolls back if the server refuses. */
export function useAckSos() {
  const qc = useQueryClient()
  const key = ['sosInbox', hid()]
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) => api<Sos>(`/sos/${id}/ack`, { method: 'POST', body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}) }),
    onMutate: async ({ id, note }) => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<{ items: Sos[] }>(key)
      qc.setQueryData<{ items: Sos[] }>(key, (d) => d && { items: d.items.map((x) => (x.sosId === id ? { ...x, status: 'acknowledged' as const, note: note?.trim() || null } : x)) })
      return { prev }
    },
    onError: (_e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev) },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })
}

/** KPI card: icon, figure, label. */
function Kpi({ icon: I, label, value, tone, extra }: { icon: LucideIcon; label: string; value: ReactNode; tone?: 'crit' | 'ok'; extra?: ReactNode }) {
  return (
    <div className="hq-kpi" data-tone={tone}>
      <I size={22} aria-hidden />
      <dl><dt>{label}</dt><dd><span className="hx-fig">{value}</span>{extra}</dd></dl>
    </div>
  )
}

const DAY = 24 * 3600_000

function SosDetail({ s, onBack }: { s: Sos; onBack: () => void }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const ack = useAckSos()
  const [note, setNote] = useState('')
  const open = isOpenSos(s)
  const type = t(`type_${s.type}`, { defaultValue: s.type })
  return (
    <section className="hx-panel" aria-labelledby="sos-d">
      <header><h2 id="sos-d"><Info size={18} aria-hidden />{t('q.sosDetails')}</h2></header>
      <div className="hx-detail" key={s.sosId}>
        <button type="button" className="hx-crumb hx-backlist" onClick={onBack} style={{ border: 0, background: 'none', padding: 0, font: 'inherit', cursor: 'pointer' }}>
          <ArrowLeft size={16} aria-hidden />{t('x.backToList')}
        </button>
        <p className="hq-alert" data-tone={open ? undefined : 'ok'}>{open ? <AlertTriangle size={18} aria-hidden /> : <CircleCheck size={18} aria-hidden />}{type}</p>
        <span><Chip tone={sosTone(s.status)}>{t(`st_${s.status}`)}</Chip></span>
        <dl className="hx-dl">
          <dt>{t('ageBand')}</dt><dd>{s.ageBand}</dd>
          <dt>{t('x.area')}</dt><dd><MapPin size={14} aria-hidden style={{ verticalAlign: -2 }} /> {t('x.areaCode', { code: s.geohash6 })}</dd>
          <dt>{t('x.received')}</dt><dd>{fmt.time(s.createdAt)} · <Wait iso={s.createdAt} /></dd>
          {s.note && <><dt>{t('x.noteSent')}</dt><dd>“{s.note}”</dd></>}
        </dl>
        {open && (
          <form className="hx-field" onSubmit={(e) => { e.preventDefault(); ack.mutate({ id: s.sosId, note }) }} style={{ gap: 12 }}>
            <div className="hx-field">
              <label htmlFor={`n-${s.sosId}`}>{t('note')}</label>
              <input id={`n-${s.sosId}`} className="hx-input" value={note} maxLength={500} placeholder={t('notePh')} onChange={(e) => setNote(e.target.value)} />
            </div>
            <button type="submit" className="hx-btn hx-btn--primary hx-btn--lg hx-btn--block" disabled={ack.isPending}><CircleCheck size={18} aria-hidden />{ack.isPending ? t('acking') : t('ack')}</button>
          </form>
        )}
        {ack.isError && <p role="alert" className="hx-err"><AlertTriangle size={14} aria-hidden />{t('ackFailed')}</p>}
        {!open && <p className="hx-muted" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><CircleCheck size={18} aria-hidden />{t('x.ackDone')}</p>}
        <Link to={`/hospital/transfers/new?sos=${s.sosId}&age=${encodeURIComponent(s.ageBand)}`} className="hx-btn hx-btn--lg hx-btn--block">
          <ArrowLeftRight size={18} aria-hidden />{t('q.requestTransfer')}
        </Link>
        <a href="tel:108" className="hx-btn hx-btn--lg hx-btn--block"><Phone size={18} aria-hidden />{t('q.callAmbulance')}</a>
      </div>
    </section>
  )
}

export function SosPage() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const q = useSos()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'open' ? 'open' : 'all'
  const all = q.data?.items ?? []
  const open = all.filter(isOpenSos)
  const items = view === 'open'
    ? [...open].sort((a, b) => (a.status === 'escalated' ? 0 : 1) - (b.status === 'escalated' ? 0 : 1) || a.createdAt.localeCompare(b.createdAt))
    : [...all].sort((a, b) => Number(isOpenSos(b)) - Number(isOpenSos(a)) || b.createdAt.localeCompare(a.createdAt))
  const sel = all.find((s) => s.sosId === params.get('id')) ?? items[0]
  const aside = useRef<HTMLElement>(null)
  const pick = (id?: string) => {
    setParams((p) => { const n = new URLSearchParams(p); if (id) n.set('id', id); else n.delete('id'); return n }, { replace: true })
    if (id && window.matchMedia('(max-width: 1099px)').matches) requestAnimationFrame(() => aside.current?.scrollIntoView({ block: 'start' }))
  }
  const setView = (v: string) => setParams(v === 'open' ? { view: 'open' } : {}, { replace: true })
  const [now] = useState(() => Date.now())
  const day = all.filter((s) => now - Date.parse(s.createdAt) < DAY)
  const handled = day.length ? Math.round((day.filter((s) => !isOpenSos(s)).length / day.length) * 100) : null

  // Screen readers hear new SOS as they arrive.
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
    <div className="hx-page">
      <Head title={t('q.sosTitle')} sub={t('q.sosSub')} />
      <p aria-live="assertive" className="hx-sr">{announce}</p>
      {q.isSuccess && (
        <div className="hq-kpis">
          <Kpi icon={Siren} tone={open.length ? 'crit' : undefined} label={t('q.activeSos')} value={open.length} extra={open.length > 0 && <Chip tone="crit">{t('q.needsAttention')}</Chip>} />
          <Kpi icon={Phone} label={t('q.last24')} value={day.length} />
          <Kpi icon={CircleCheck} tone="ok" label={t('q.handled')} value={handled == null ? '0' : `${handled}%`} />
        </div>
      )}
      <div className="hx-split hq-split" data-has-detail={params.get('id') ? '' : undefined}>
        <div className="hx-stack hx-list">
          <section className="hx-panel" aria-labelledby="sos-l">
            <header>
              <h2 id="sos-l"><List size={18} aria-hidden />{t('q.recentSos')}</h2>
              <label className="hq-tools"><span className="hx-sr">{t('q.show')}</span>
                <select className="hx-select" value={view} onChange={(e) => setView(e.target.value)}>
                  <option value="all">{t('x.allSos')} ({all.length})</option>
                  <option value="open">{t('x.openNow')} ({open.length})</option>
                </select>
              </label>
            </header>
            <QueryState q={q} />
            {q.isSuccess && !items.length && <Empty title={view === 'open' ? t('x.noOpenSos') : t('noSos')} body={view === 'open' ? t('x.noOpenSosBody') : undefined} />}
            {items.length > 0 && (
              <div className="hx-tablewrap">
                <table className="hx-table hq-table">
                  <thead><tr><th>{t('q.type')}</th><th className="hq-opt">{t('q.ageGroup')}</th><th className="hq-opt">{t('x.area')}</th><th className="hq-opt">{t('q.time')}</th><th>{t('status')}</th><th><span className="hx-sr">{t('q.view')}</span></th></tr></thead>
                  <tbody>
                    {items.map((s) => {
                      const I = sosIcon(s.type)
                      const tone = sosTone(s.status)
                      return (
                        <tr key={s.sosId} aria-selected={sel?.sosId === s.sosId} onClick={() => pick(s.sosId)}>
                          <td><span className="hq-type" data-tone={tone === 'crit' ? 'crit' : undefined}><I size={18} aria-hidden />{t(`type_${s.type}`, { defaultValue: s.type })}</span></td>
                          <td className="hq-opt num">{s.ageBand}</td>
                          <td className="hq-opt">{t('x.areaCode', { code: s.geohash6 })}</td>
                          <td className="hq-opt num">{fmt.time(s.createdAt)}{isOpenSos(s) && <> · <Wait iso={s.createdAt} /></>}</td>
                          <td><Chip tone={tone}>{t(`st_${s.status}`)}</Chip></td>
                          <td><button type="button" className="hx-btn hx-btn--primary" onClick={(e) => { e.stopPropagation(); pick(s.sosId) }}>{t('q.view')}</button></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
        <aside className="hx-aside" ref={aside} aria-label={t('x.details')}>{sel && <SosDetail s={sel} onBack={() => pick()} />}</aside>
      </div>
    </div>
  )
}

// ---------------- Transfers ----------------

function TransferDetail({ x, incoming, onBack }: { x: Transfer; incoming: boolean; onBack: () => void }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const qc = useQueryClient()
  const [bedReadyAt, setBedReadyAt] = useState('')
  const [reason, setReason] = useState<'noBed' | 'noSpecialist' | 'other'>('noBed')
  const [dialog, setDialog] = useState<'decline' | 'cancel' | null>(null)
  const m = useMutation({
    mutationFn: ([path, body]: [string, object]) => api<Transfer>(`/transfers/${x.transferId}/${path}`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => { setDialog(null); qc.invalidateQueries({ queryKey: ['transfers'] }) },
  })
  const cur = m.data ?? x
  const s: TransferStatus = cur.status
  const I = NEED_ICON[x.need]
  const go = (path: string, body: object) => m.mutate([path, body])
  return (
    <section className="hx-panel" aria-labelledby="tr-d">
      <header><h2 id="tr-d"><Info size={18} aria-hidden />{t('q.trDetails')}</h2></header>
      <div className="hx-detail" key={x.transferId}>
        <button type="button" className="hx-crumb hx-backlist" onClick={onBack} style={{ border: 0, background: 'none', padding: 0, font: 'inherit', cursor: 'pointer' }}>
          <ArrowLeft size={16} aria-hidden />{t('x.backToList')}
        </button>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <span className="hx-qicon"><I size={20} aria-hidden /></span>
          <div style={{ display: 'grid', gap: 4 }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 650 }}>{incoming ? t('trFrom', { name: x.fromName }) : t('trTo', { name: x.toName })}</h2>
            <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <Chip tone={transferTone(s, incoming)}>{t(`ts_${s}`)}</Chip>
              {x.urgency === 'critical' && <Chip tone="crit">{t('urg_critical')}</Chip>}
            </span>
          </div>
        </div>
        <dl className="hx-dl">
          <dt>{t('need')}</dt><dd>{t(`need_${x.need}`)}</dd>
          <dt>{t('urgency')}</dt><dd>{t(`urg_${x.urgency}`)}</dd>
          <dt>{t('ageBand')}</dt><dd>{x.ageBand}</dd>
          {x.note && <><dt>{t('x.clinicalNote')}</dt><dd>“{x.note}”</dd></>}
          {cur.bedReadyAt && <><dt>{t('bedReadyAt')}</dt><dd>{cur.bedReadyAt}</dd></>}
          {cur.reason && <><dt>{t('reason')}</dt><dd>{t(`rs_${cur.reason}`)}</dd></>}
        </dl>
        <div>
          <p className="hx-label" style={{ marginBlockEnd: 8 }}>{t('x.history')}</p>
          <ol className="hx-timeline">{cur.history.map((h) => <li key={h.status + h.ts}><span>{t(`ts_${h.status}`)}</span><span className="hx-muted num">{fmt.time(h.ts)}</span></li>)}</ol>
        </div>

        {incoming && s === 'requested' && (
          <div className="hx-stack" style={{ gap: 12 }}>
            <div className="hx-field">
              <label htmlFor={`b-${x.transferId}`}>{t('bedReadyAt')}</label>
              <input id={`b-${x.transferId}`} type="time" className="hx-input" value={bedReadyAt} onChange={(e) => setBedReadyAt(e.target.value)} />
              <span className="hx-hint">{t('x.bedReadyHint')}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button type="button" className="hx-btn" disabled={m.isPending} onClick={() => setDialog('decline')}>{t('reject')}</button>
              <button type="button" className="hx-btn hx-btn--primary" disabled={m.isPending} onClick={() => go('accept', bedReadyAt ? { bedReadyAt } : {})}>{t('accept')}</button>
            </div>
          </div>
        )}
        {incoming && s === 'in_transit' && <button type="button" className="hx-btn hx-btn--primary hx-btn--lg" disabled={m.isPending} onClick={() => go('status', { status: 'arrived' })}>{t('markArrived')}</button>}
        {!incoming && s === 'accepted' && <button type="button" className="hx-btn hx-btn--primary hx-btn--lg" disabled={m.isPending} onClick={() => go('status', { status: 'in_transit' })}>{t('markInTransit')}</button>}
        {!incoming && (s === 'requested' || s === 'accepted') && <button type="button" className="hx-btn hx-btn--ghost" disabled={m.isPending} onClick={() => setDialog('cancel')}>{t('cancel')}</button>}
        {!incoming && s === 'rejected' && <Link to="/hospital/transfers/new" className="hx-btn hx-btn--primary hx-btn--lg">{t('pickNext')}</Link>}
        {m.isError && <p role="alert" className="hx-err"><AlertTriangle size={14} aria-hidden />{t('x.actionFailed')}</p>}
      </div>

      <Dialog open={dialog === 'decline'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent title={t('x.declineTitle')} description={t('x.declineBody', { name: x.fromName })}>
          <div className="hx" style={{ background: 'transparent', display: 'grid', gap: 16 }}>
            <Seg name={`r-${x.transferId}`} legend={t('reason')} value={reason} options={['noBed', 'noSpecialist', 'other'] as const} onChange={setReason} label={(v) => t(`rs_${v}`)} />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="hx-btn" onClick={() => setDialog(null)}>{t('x.keep')}</button>
              <button type="button" className="hx-btn hx-btn--crit" disabled={m.isPending} onClick={() => go('reject', { reason })}>{t('reject')}</button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === 'cancel'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent title={t('x.cancelTitle')} description={t('x.cancelBody', { name: x.toName })}>
          <div className="hx" style={{ background: 'transparent', display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="hx-btn" onClick={() => setDialog(null)}>{t('x.keep')}</button>
            <button type="button" className="hx-btn hx-btn--crit" disabled={m.isPending} onClick={() => go('status', { status: 'cancelled' })}>{t('cancel')}</button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}

/** Minutes from request to the first answer (accept or decline), from the transfer's own history. */
const answerMin = (x: Transfer) => {
  const h = x.history.find((e) => e.status === 'accepted' || e.status === 'rejected')
  return h ? (Date.parse(h.ts) - Date.parse(x.requestedAt)) / 60000 : null
}
const ACTIVE: TransferStatus[] = ['requested', 'accepted', 'in_transit']
const STATUSES: TransferStatus[] = ['requested', 'accepted', 'in_transit', 'arrived', 'rejected', 'cancelled']

export function TransfersPage() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const [params, setParams] = useSearchParams()
  const dir = params.get('dir') === 'outgoing' ? 'outgoing' : 'incoming'
  const inc = useTransfers('incoming')
  const out = useTransfers('outgoing')
  const q = dir === 'incoming' ? inc : out
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<TransferStatus | ''>('')
  const both = [...(inc.data?.items ?? []), ...(out.data?.items ?? [])]
  const waiting = (inc.data?.items ?? []).filter((x) => x.status === 'requested').length
  const [now] = useState(() => Date.now())
  const done7 = both.filter((x) => x.status === 'arrived' && now - Date.parse(x.history.at(-1)?.ts ?? x.requestedAt) < 7 * DAY).length
  const answers = both.map(answerMin).filter((m): m is number => m != null)
  const avg = answers.length ? Math.round(answers.reduce((a, b) => a + b, 0) / answers.length) : null
  const ended = both.filter((x) => x.status === 'arrived' || x.status === 'rejected' || x.status === 'cancelled')
  const success = ended.length ? Math.round((ended.filter((x) => x.status === 'arrived').length / ended.length) * 100) : null
  const needle = search.trim().toLowerCase()
  const items = [...(q.data?.items ?? [])]
    .filter((x) => (!status || x.status === status) && (!needle || [x.fromName, x.toName, t(`need_${x.need}`), t(`urg_${x.urgency}`)].some((v) => v.toLowerCase().includes(needle))))
    .sort((a, b) => (a.status === 'requested' ? 0 : 1) - (b.status === 'requested' ? 0 : 1) || b.requestedAt.localeCompare(a.requestedAt))
  const sel = items.find((x) => x.transferId === params.get('id')) ?? items[0]
  const aside = useRef<HTMLElement>(null)
  const pick = (id?: string) => {
    setParams((p) => { const n = new URLSearchParams(p); if (id) n.set('id', id); else n.delete('id'); return n }, { replace: true })
    if (id && window.matchMedia('(max-width: 1099px)').matches) requestAnimationFrame(() => aside.current?.scrollIntoView({ block: 'start' }))
  }
  return (
    <div className="hx-page">
      <Head title={t('transfers')} sub={t('q.trSub')} actions={<Link to="/hospital/transfers/new" className="hx-btn hx-btn--primary"><Plus size={18} aria-hidden />{t('trNew')}</Link>} />
      {inc.isSuccess && out.isSuccess && (
        <div className="hq-kpis">
          <Kpi icon={ArrowLeftRight} label={t('q.activeTr')} value={both.filter((x) => ACTIVE.includes(x.status)).length} />
          <Kpi icon={CircleCheck} tone="ok" label={t('q.done7')} value={done7} />
          {avg != null && <Kpi icon={Clock} label={t('q.avgAnswer')} value={t('x.waitMin', { n: avg })} />}
          {success != null && <Kpi icon={Building2} label={t('q.successRate')} value={`${success}%`} />}
        </div>
      )}
      <div className="hx-split hq-split" data-has-detail={params.get('id') ? '' : undefined}>
        <div className="hx-stack hx-list">
          <section className="hx-panel" aria-label={t(dir)}>
            <header>
              <SegmentedControl label={t('transfers')} value={dir} onValueChange={(v) => setParams(v === 'outgoing' ? { dir: 'outgoing' } : {}, { replace: true })}
                options={[{ value: 'incoming', label: t('incoming'), accessory: waiting ? <span className="hx-count" data-tone="crit">{waiting}</span> : undefined }, { value: 'outgoing', label: t('outgoing') }]} />
              <div className="hq-tools">
                <label className="hx-sr" htmlFor="tr-s">{t('q.search')}</label>
                <input id="tr-s" type="search" className="hx-input" placeholder={t('q.searchPh')} value={search} onChange={(e) => setSearch(e.target.value)} />
                <label className="hx-sr" htmlFor="tr-f">{t('status')}</label>
                <select id="tr-f" className="hx-select" value={status} onChange={(e) => setStatus(e.target.value as TransferStatus | '')}>
                  <option value="">{t('q.allStatus')}</option>
                  {STATUSES.map((v) => <option key={v} value={v}>{t(`ts_${v}`)}</option>)}
                </select>
              </div>
            </header>
            <QueryState q={q} />
            {q.isSuccess && !items.length && <Empty title={t('noTransfers')} body={needle || status ? undefined : dir === 'outgoing' ? t('x.noOutgoingBody') : t('x.noIncomingBody')} />}
            {items.length > 0 && (
              <div className="hx-tablewrap">
                <table className="hx-table hq-table">
                  <thead><tr><th>{t('need')}</th><th>{dir === 'incoming' ? t('q.from') : t('q.to')}</th><th className="hq-opt">{t('urgency')}</th><th className="hq-opt">{t('q.requestedAt')}</th><th>{t('status')}</th><th><span className="hx-sr">{t('q.view')}</span></th></tr></thead>
                  <tbody>
                    {items.map((x) => {
                      const I = NEED_ICON[x.need]
                      return (
                        <tr key={x.transferId} aria-selected={sel?.transferId === x.transferId} onClick={() => pick(x.transferId)}>
                          <td><span className="hq-type" data-tone={x.urgency === 'critical' ? 'crit' : undefined}><I size={18} aria-hidden />{t(`need_${x.need}`)}</span></td>
                          <td>{dir === 'incoming' ? x.fromName : x.toName}</td>
                          <td className="hq-opt">{x.urgency === 'critical' ? <Chip tone="crit">{t('urg_critical')}</Chip> : <Chip tone="neutral">{t(`urg_${x.urgency}`)}</Chip>}</td>
                          <td className="hq-opt num">{fmt.time(x.requestedAt)}</td>
                          <td><Chip tone={transferTone(x.status, dir === 'incoming')}>{t(`ts_${x.status}`)}</Chip></td>
                          <td><button type="button" className="hx-btn hx-btn--primary" onClick={(e) => { e.stopPropagation(); pick(x.transferId) }}>{t('q.view')}</button></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
        <aside className="hx-aside" ref={aside} aria-label={t('x.details')}>{sel && <TransferDetail key={sel.transferId} x={sel} incoming={dir === 'incoming'} onBack={() => pick()} />}</aside>
      </div>
    </div>
  )
}

// ---------------- New transfer ----------------

type Candidate = { hospitalId: string; name: string; distanceKm: number; freeOfNeed: number; lastShiftUpdate: string; score: number }
const AGES = ['0-4', '5-17', '18-59', '60-74', '75+'] as const

export function NewTransfer() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const qc = useQueryClient()
  const [params] = useSearchParams()  // opened from an SOS: linked and age pre-filled
  const [ageBand, setAgeBand] = useState(params.get('age') ?? '60-74')
  const [need, setNeed] = useState<Need>('icu')
  const [urgency, setUrgency] = useState<'critical' | 'urgent' | 'routine'>(params.get('sos') ? 'critical' : 'urgent')
  const [note, setNote] = useState('')
  const sosId = params.get('sos') ?? ''
  const cq = useQuery({ queryKey: ['candidates', hid(), need], queryFn: () => api<{ candidates: Candidate[] }>(`/hospitals/${hid()}/transfer-candidates?need=${need}`) })
  const m = useMutation({
    mutationFn: (toHospitalId: string) => api<Transfer>('/transfers', {
      method: 'POST', body: JSON.stringify({ toHospitalId, ageBand, need, urgency, ...(note.trim() && { note: note.trim() }), ...(sosId && { sosId }) }),
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['transfers'] }),
  })
  if (m.data) return (
    <div className="hx-page">
      <div className="hx-panel hx-pad" role="status" style={{ display: 'grid', gap: 12, justifyItems: 'start', maxInlineSize: 560 }}>
        <CircleCheck size={28} aria-hidden style={{ color: 'var(--hx-ok)' }} />
        <h1 style={{ fontSize: '1.5rem', fontWeight: 650 }}>{t('trSent', { name: m.data.toName })}</h1>
        <p className="hx-muted">{t('x.sentBody')}</p>
        <div className="hx-actions"><Link to="/hospital/transfers?dir=outgoing" className="hx-btn hx-btn--primary">{t('x.trackIt')}</Link><Link to="/hospital" className="hx-btn">{t('x.nav.today')}</Link></div>
      </div>
    </div>
  )
  const list = cq.data?.candidates ?? []
  return (
    <div className="hx-page">
      <Head title={t('trNew')} sub={sosId ? t('x.fromSos') : t('x.newSub')} back={{ to: '/hospital/transfers', label: t('transfers') }} />
      <div className="hx-grid hx-grid--main" style={{ gridTemplateColumns: undefined }}>
        <Panel id="nt-p" title={t('x.patient')} flush={false}>
          <div className="hx-stack">
            <Seg name="need" legend={t('need')} value={need} options={['icu', 'oxygen', 'general'] as const} onChange={setNeed} label={(v) => t(`need_${v}`)} />
            <Seg name="urg" legend={t('urgency')} value={urgency} options={['critical', 'urgent', 'routine'] as const} onChange={setUrgency} label={(v) => t(`urg_${v}`)}
              tone={(v) => (v === 'critical' ? 'crit' : undefined)} />
            <div className="hx-field">
              <label htmlFor="nt-age">{t('ageBand')}</label>
              <select id="nt-age" className="hx-select" value={ageBand} onChange={(e) => setAgeBand(e.target.value)}>{AGES.map((a) => <option key={a}>{a}</option>)}</select>
            </div>
            <div className="hx-field">
              <label htmlFor="nt-note">{t('trNote')}</label>
              <input id="nt-note" className="hx-input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
        </Panel>
        <Panel id="nt-c" title={t('candidates')} meta={t('x.candMeta', { need: t(`need_${need}`) })}>
          <QueryState q={cq} />
          {cq.isSuccess && !list.length && <Empty title={t('noCandidates')} />}
          <ol className="hx-queue">
            {list.map((c, i) => (
              <li key={c.hospitalId} className="hx-qrow">
                <span className="hx-qicon num" style={{ fontWeight: 650 }}>{i + 1}</span>
                <span className="hx-qmain"><b>{c.name}</b><span>{t('candLine', { km: c.distanceKm, free: c.freeOfNeed })} · {t('x.updatedShort', { ago: fmt.ago(c.lastShiftUpdate) })}</span></span>
                <div className="hx-qside">
                  <button type="button" className={`hx-btn ${i === 0 ? 'hx-btn--primary' : ''}`} disabled={m.isPending} onClick={() => m.mutate(c.hospitalId)}>
                    <Send size={16} aria-hidden />{t('trSend')}
                  </button>
                </div>
              </li>
            ))}
          </ol>
          {m.isError && <p role="alert" className="hx-err hx-pad"><AlertTriangle size={14} aria-hidden />{t('x.actionFailed')}</p>}
        </Panel>
      </div>
    </div>
  )
}
