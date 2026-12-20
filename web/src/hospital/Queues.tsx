import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, ArrowLeft, ArrowLeftRight, CircleCheck, MapPin, Plus, Send } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { api } from '../shared/api'
import {
  Chip, Empty, Head, NEED_ICON, Panel, QueryState, Seg, SosIcon, Wait, hid, isOpenSos, sosIcon, sosTone, transferTone, useFmt, useSos, useTransfers,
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

function SosDetail({ s, onBack }: { s: Sos; onBack: () => void }) {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const ack = useAckSos()
  const [note, setNote] = useState('')
  const open = isOpenSos(s)
  return (
    <div className="hx-panel">
      <div className="hx-detail" key={s.sosId}>
        <button type="button" className="hx-crumb hx-backlist" onClick={onBack} style={{ border: 0, background: 'none', padding: 0, font: 'inherit', cursor: 'pointer' }}>
          <ArrowLeft size={16} aria-hidden />{t('x.backToList')}
        </button>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <span className="hx-qicon" style={open ? { background: 'var(--hx-crit-soft)', color: 'var(--hx-crit)' } : undefined}><SosIcon type={s.type} /></span>
          <div style={{ display: 'grid', gap: 2 }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 650 }}>{t(`type_${s.type}`, { defaultValue: s.type })}</h2>
            <span><Chip tone={sosTone(s.status)}>{t(`st_${s.status}`)}</Chip></span>
          </div>
        </div>
        <dl className="hx-dl">
          <dt>{t('ageBand')}</dt><dd>{s.ageBand}</dd>
          <dt>{t('x.received')}</dt><dd>{fmt.time(s.createdAt)} · <Wait iso={s.createdAt} /></dd>
          <dt>{t('x.area')}</dt><dd><MapPin size={14} aria-hidden style={{ verticalAlign: -2 }} /> {t('x.areaCode', { code: s.geohash6 })}</dd>
          {s.note && <><dt>{t('x.noteSent')}</dt><dd>“{s.note}”</dd></>}
        </dl>
        {open && (
          <form className="hx-field" onSubmit={(e) => { e.preventDefault(); ack.mutate({ id: s.sosId, note }) }} style={{ gap: 12 }}>
            <div className="hx-field">
              <label htmlFor={`n-${s.sosId}`}>{t('note')}</label>
              <input id={`n-${s.sosId}`} className="hx-input" value={note} maxLength={500} placeholder={t('notePh')} onChange={(e) => setNote(e.target.value)} />
              <span className="hx-hint">{t('x.noteHint')}</span>
            </div>
            <button type="submit" className="hx-btn hx-btn--crit hx-btn--lg hx-btn--block" disabled={ack.isPending}>{ack.isPending ? t('acking') : t('ack')}</button>
          </form>
        )}
        {ack.isError && <p role="alert" className="hx-err"><AlertTriangle size={14} aria-hidden />{t('ackFailed')}</p>}
        {!open && <p className="hx-muted" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><CircleCheck size={18} aria-hidden />{t('x.ackDone')}</p>}
        <Link to={`/hospital/transfers/new?sos=${s.sosId}&age=${encodeURIComponent(s.ageBand)}`} className="hx-btn hx-btn--block">
          <ArrowLeftRight size={18} aria-hidden />{t('transferFromSos')}
        </Link>
      </div>
    </div>
  )
}

export function SosPage() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const q = useSos()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'all' ? 'all' : 'open'
  const all = q.data?.items ?? []
  const open = all.filter(isOpenSos).sort((a, b) => (a.status === 'escalated' ? 0 : 1) - (b.status === 'escalated' ? 0 : 1) || a.createdAt.localeCompare(b.createdAt))
  const items = view === 'open' ? open : [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const sel = all.find((s) => s.sosId === params.get('id')) ?? (params.get('id') ? undefined : items[0])
  const pick = (id?: string) => setParams((p) => { const n = new URLSearchParams(p); if (id) n.set('id', id); else n.delete('id'); return n }, { replace: true })
  const setView = (v: string) => setParams(v === 'all' ? { view: 'all' } : {}, { replace: true })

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
      <Head title={t('x.nav.sos')} sub={t('x.sosSub')} />
      <p aria-live="assertive" className="hx-sr">{announce}</p>
      <div className="hx-split" data-has-detail={params.get('id') ? '' : undefined}>
        <div className="hx-stack hx-list">
          <div role="tablist" aria-label={t('x.nav.sos')} className="hx-filter">
            <button role="tab" aria-selected={view === 'open'} onClick={() => setView('open')}>{t('x.openNow')} <span className="hx-count" data-tone={open.length ? 'crit' : undefined}>{open.length}</span></button>
            <button role="tab" aria-selected={view === 'all'} onClick={() => setView('all')}>{t('x.allSos')} <span className="hx-count">{all.length}</span></button>
          </div>
          <section className="hx-panel" aria-label={t('x.nav.sos')}>
            <QueryState q={q} />
            {q.isSuccess && !items.length && <Empty title={view === 'open' ? t('x.noOpenSos') : t('noSos')} body={view === 'open' ? t('x.noOpenSosBody') : undefined} />}
            <ul className="hx-queue">
              {items.map((s) => {
                const I = sosIcon(s.type)
                const tone = sosTone(s.status)
                return (
                  <li key={s.sosId}>
                    <button type="button" className="hx-pick" aria-current={sel?.sosId === s.sosId} onClick={() => pick(s.sosId)}
                      style={tone === 'crit' ? { boxShadow: 'inset 3px 0 0 var(--hx-crit)' } : undefined}>
                      <span className="hx-qicon" style={tone === 'crit' ? { background: 'var(--hx-crit-soft)', color: 'var(--hx-crit)' } : undefined}><I size={20} aria-hidden /></span>
                      <span className="hx-qmain"><b>{t(`type_${s.type}`, { defaultValue: s.type })}</b><span>{t('age', { band: s.ageBand })} · {fmt.time(s.createdAt)}</span></span>
                      <span style={{ display: 'grid', justifyItems: 'end', gap: 4 }}><Chip tone={tone}>{t(`st_${s.status}`)}</Chip>{isOpenSos(s) && <Wait iso={s.createdAt} />}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
        <aside className="hx-aside" aria-label={t('x.details')}>{sel ? <SosDetail s={sel} onBack={() => pick()} /> : q.isSuccess && items.length > 0 && <div className="hx-panel hx-empty">{t('x.pickOne')}</div>}</aside>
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
    <div className="hx-panel">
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
    </div>
  )
}

export function TransfersPage() {
  const { t } = useTranslation('hospital')
  const [params, setParams] = useSearchParams()
  const dir = params.get('dir') === 'outgoing' ? 'outgoing' : 'incoming'
  const q = useTransfers(dir)
  const inc = useTransfers('incoming')
  const waiting = (inc.data?.items ?? []).filter((x) => x.status === 'requested').length
  const items = [...(q.data?.items ?? [])].sort((a, b) => (a.status === 'requested' ? 0 : 1) - (b.status === 'requested' ? 0 : 1) || b.requestedAt.localeCompare(a.requestedAt))
  const sel = items.find((x) => x.transferId === params.get('id')) ?? (params.get('id') ? undefined : items[0])
  const pick = (id?: string) => setParams((p) => { const n = new URLSearchParams(p); if (id) n.set('id', id); else n.delete('id'); return n }, { replace: true })
  return (
    <div className="hx-page">
      <Head title={t('transfers')} sub={t('x.transfersSub')} actions={<Link to="/hospital/transfers/new" className="hx-btn hx-btn--primary"><Plus size={18} aria-hidden />{t('trNew')}</Link>} />
      <div className="hx-split" data-has-detail={params.get('id') ? '' : undefined}>
        <div className="hx-stack hx-list">
          <SegmentedControl label={t('transfers')} value={dir} onValueChange={(v) => setParams(v === 'outgoing' ? { dir: 'outgoing' } : {}, { replace: true })}
            options={[{ value: 'incoming', label: t('incoming'), accessory: waiting ? <span className="hx-count" data-tone="crit">{waiting}</span> : undefined }, { value: 'outgoing', label: t('outgoing') }]} />
          <section className="hx-panel" aria-label={t(dir)}>
            <QueryState q={q} />
            {q.isSuccess && !items.length && <Empty title={t('noTransfers')} body={dir === 'outgoing' ? t('x.noOutgoingBody') : t('x.noIncomingBody')} />}
            <ul className="hx-queue">
              {items.map((x) => {
                const I = NEED_ICON[x.need]
                const tone = transferTone(x.status, dir === 'incoming')
                return (
                  <li key={x.transferId}>
                    <button type="button" className="hx-pick" aria-current={sel?.transferId === x.transferId} onClick={() => pick(x.transferId)}
                      style={tone === 'warn' ? { boxShadow: `inset 3px 0 0 var(--hx-${x.urgency === 'critical' ? 'crit' : 'warn'})` } : undefined}>
                      <span className="hx-qicon"><I size={20} aria-hidden /></span>
                      <span className="hx-qmain"><b>{dir === 'incoming' ? x.fromName : x.toName}</b><span>{t(`need_${x.need}`)} · {t(`urg_${x.urgency}`)} · {t('age', { band: x.ageBand })}</span></span>
                      <span style={{ display: 'grid', justifyItems: 'end', gap: 4 }}><Chip tone={tone}>{t(`ts_${x.status}`)}</Chip>{x.status === 'requested' && <Wait iso={x.requestedAt} />}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
        <aside className="hx-aside" aria-label={t('x.details')}>{sel && <TransferDetail x={sel} incoming={dir === 'incoming'} onBack={() => pick()} />}</aside>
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
