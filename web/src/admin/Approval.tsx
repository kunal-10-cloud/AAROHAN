import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { motion, useReducedMotion } from 'motion/react'
import { Building2, Check, CheckCircle2, Clock, MapPin, RefreshCw, Send, ShieldCheck, UserRound, X, XCircle } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Textarea } from '@/components/arc/textarea/textarea'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { InfoTip, QueryView, StatusMark, cx, icon, s, type Tone } from '@/theme/kit'
import { api } from '../shared/api'
import type { Role } from '../shared/auth'
import districtsFile from '../../../contracts/districts.json'
import a from './approval.module.css'
import PageAbout from '../shared/PageAbout'

type NewHospital = { name: string; districtId: string; lat: number; lon: number }
export type Account = {
  userId: string; name: string; role: Role; scopeId: string; status: 'new' | 'pending' | 'approved' | 'rejected'
  createdAt?: string; decidedAt?: string; reason?: string; newHospital?: NewHospital
}
const { states: STATES, districts: DISTRICTS } = districtsFile
const STAFF: Role[] = ['hospital_staff', 'ambulance_crew']
const TONE: Record<Account['status'], Tone> = { new: 'stale', pending: 'caution', approved: 'safe', rejected: 'danger' }

const fmt = (iso: string | undefined, lng: string) =>
  iso ? new Date(iso).toLocaleString(lng === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }) : ''
function ago(iso: string | undefined, lng: string) {
  if (!iso) return ''
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  const rtf = new Intl.RelativeTimeFormat(lng === 'hi' ? 'hi' : 'en', { numeric: 'auto' })
  return m < 60 ? rtf.format(-m, 'minute') : m < 1440 ? rtf.format(-Math.round(m / 60), 'hour') : rtf.format(-Math.round(m / 1440), 'day')
}

/** "Hallet Hospital, Kanpur Nagar" from a scope id (state, district or hospital). */
function useScopeName(acc: Account) {
  const did = acc.newHospital?.districtId ?? (acc.scopeId.length > 2 ? acc.scopeId.slice(0, 6) : '')
  const isHospital = !acc.newHospital && acc.scopeId.split('-').length === 3
  const hq = useQuery({
    queryKey: ['signup-hospitals', did], enabled: isHospital,
    queryFn: () => api<{ hospitals: { hospitalId: string; name: string }[] }>(`/hospitals?districtId=${did}`),
  })
  const district = DISTRICTS.find((d) => d.districtId === did)?.name
  if (acc.newHospital) return [acc.newHospital.name, district].filter(Boolean).join(', ')
  if (isHospital) return [hq.data?.hospitals.find((h) => h.hospitalId === acc.scopeId)?.name ?? acc.scopeId, district].join(', ')
  return district ?? STATES.find((x) => x.stateId === acc.scopeId)?.name ?? acc.scopeId
}

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?'

/** Where a sign-up stands: three steps, who decides, and it keeps checking on its own while pending. */
export function ApprovalStatus({ account, onContinue, busy }: { account: Account; onContinue: () => void; busy: boolean }) {
  const { t, i18n } = useTranslation('admin')
  const { t: tc } = useTranslation()
  const reduce = useReducedMotion()
  const qc = useQueryClient()
  const lng = i18n.language
  const where = useScopeName(account)
  const st = account.status
  // Poll while waiting so the page flips to "approved" by itself.
  const me = useQuery({ queryKey: ['me-poll', account.userId], enabled: st === 'pending', refetchInterval: 30_000, queryFn: async () => {
    const x = await api<Account>('/me')
    qc.setQueryData(['me', x.userId], x)
    return x
  } })
  const acc = me.data ?? account
  const s2 = acc.status
  const approver = STAFF.includes(acc.role) ? t('st.byHospitalAdmin') : t('st.byAarohan')
  const HeadIcon = s2 === 'approved' ? CheckCircle2 : s2 === 'rejected' ? XCircle : Clock
  const steps: { key: string; I: typeof Send; title: string; sub: string; state: 'done' | 'current' | 'failed' | 'todo' }[] = [
    { key: 'sent', I: Send, title: t('st.sent'), sub: fmt(acc.createdAt, lng), state: 'done' },
    { key: 'review', I: ShieldCheck, title: s2 === 'rejected' ? t('st.notApproved') : s2 === 'approved' ? t('st.approvedBy', { who: approver }) : t('st.review', { who: approver }),
      sub: s2 === 'pending' ? t('st.usually') : fmt(acc.decidedAt, lng), state: s2 === 'pending' ? 'current' : s2 === 'rejected' ? 'failed' : 'done' },
    { key: 'ready', I: Check, title: t('st.ready'), sub: s2 === 'approved' ? t('st.readySub') : '', state: s2 === 'approved' ? 'done' : 'todo' },
  ]
  return (
    <section className={cx(s.card, a.status)} aria-labelledby="st-h" aria-live="polite">
      <div className={a.statusHead}>
        <motion.span key={s2} className={cx(a.bigIcon, s[TONE[s2]])} initial={reduce ? false : { scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 22 }}>
          <HeadIcon size={28} strokeWidth={1.75} aria-hidden="true" />
        </motion.span>
        <div className={s.stackSm} style={{ gap: 'var(--gap-1)' }}>
          <div className={s.titleRow}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 id="st-h" className={s.h2}>{t(`st.head.${s2}`)}</h1><PageAbout page="approvalStatus" /></div>
            <InfoTip label={t('st.about')}><p>{t('st.help')}</p></InfoTip>
          </div>
          <StatusMark tone={TONE[s2]}>{t(`st.word.${s2}`)}</StatusMark>
        </div>
      </div>

      <ol className={a.steps}>
        {steps.map(({ key, I, title, sub, state }) => (
          <li key={key} className={a.step} data-state={state}>
            <span className={a.dot} aria-hidden="true">
              {state === 'failed' ? <X size={16} /> : state === 'done' ? <Check size={16} /> : <I size={16} />}
              {state === 'current' && !reduce && <span className={a.pulse} />}
            </span>
            <span className={a.stepText}>
              <span className={a.stepTitle}>{title}<span className={s.srOnly}> ({t(`st.state.${state}`)})</span></span>
              {sub && <span className={s.small}>{sub}</span>}
            </span>
          </li>
        ))}
      </ol>

      {s2 === 'rejected' && acc.reason && (
        <div className={a.reason}><span className={s.small}>{t('st.reason')}</span><p className={s.body}>{acc.reason}</p></div>
      )}

      <dl className={a.summary}>
        <div><dt><UserRound size={16} aria-hidden="true" />{t('name')}</dt><dd>{acc.name}</dd></div>
        <div><dt><ShieldCheck size={16} aria-hidden="true" />{t('role')}</dt><dd>{tc(`roles.${acc.role}`)}</dd></div>
        <div><dt>{acc.scopeId.split('-').length === 3 || acc.newHospital ? <Building2 size={16} aria-hidden="true" /> : <MapPin size={16} aria-hidden="true" />}{t('st.where')}</dt><dd>{where}</dd></div>
      </dl>

      {s2 === 'pending' && (
        <div className={a.actions}>
          <Button variant="secondary" onClick={() => me.refetch()} loading={me.isFetching}><RefreshCw {...icon} />{t('checkApproval')}</Button>
          <span className={cx(s.small, a.live)}><span className={a.liveDot} aria-hidden="true" />{t('st.auto')}</span>
        </div>
      )}
      {s2 === 'approved' && <Button onClick={onContinue} loading={busy} className={a.full}>{t('continue')}</Button>}
    </section>
  )
}

function Request({ acc, onDecided }: { acc: Account; onDecided: (msg: string) => void }) {
  const { t, i18n } = useTranslation('admin')
  const { t: tc } = useTranslation()
  const qc = useQueryClient()
  const where = useScopeName(acc)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const decide = useMutation({
    mutationFn: (verb: 'approve' | 'reject') =>
      api<Account>(`/accounts/${acc.userId}/${verb}`, verb === 'reject' && reason.trim() ? { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) } : { method: 'POST' }),
    onSuccess: (x) => { onDecided(t('done', { name: x.name, status: t(x.status) })); qc.invalidateQueries({ queryKey: ['pending'] }) },
  })
  return (
    <motion.li layout exit={{ opacity: 0, height: 0 }} className={cx(s.card, a.req)}>
      <div className={a.reqHead}>
        <span className={a.avatar} aria-hidden="true">{initials(acc.name)}</span>
        <span className={s.stackSm} style={{ gap: 2, minInlineSize: 0, flex: 1 }}>
          <span className={s.h3}>{acc.name}</span>
          <span className={s.small}>{tc(`roles.${acc.role}`)} · {where}</span>
        </span>
        <span className={cx(s.chip, a.waiting)}><Clock size={14} aria-hidden="true" />{ago(acc.createdAt, i18n.language)}</span>
      </div>
      {acc.newHospital && <p className={cx(s.small, a.note)}><Building2 size={14} aria-hidden="true" />{t('st.newHospitalNote')}</p>}
      {rejecting ? (
        <div className={s.stackSm}>
          <Textarea label={t('reason', { name: acc.name })} maxLength={500} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className={a.actions}>
            <Button variant="danger" onClick={() => decide.mutate('reject')} loading={decide.isPending}><X {...icon} />{t('st.confirmReject')}</Button>
            <Button variant="ghost" onClick={() => setRejecting(false)}>{t('st.cancel')}</Button>
          </div>
        </div>
      ) : (
        <div className={a.actions}>
          <Button onClick={() => decide.mutate('approve')} loading={decide.isPending}><Check {...icon} />{t('approve')}</Button>
          <Button variant="secondary" onClick={() => setRejecting(true)} disabled={decide.isPending}>{t('reject')}</Button>
        </div>
      )}
      {decide.isError && <p role="alert" className={s.small} style={{ color: 'var(--danger)' }}>{t('failed')}</p>}
    </motion.li>
  )
}

/** Approval queue. The API returns only the sign-ups this user may decide (super-admin: all; hospital admin: own staff). */
export function Approvals() {
  const { t } = useTranslation('admin')
  const q = useQuery({ queryKey: ['pending'], queryFn: () => api<{ items: Account[] }>('/accounts/pending') })
  const [done, setDone] = useState('')
  const items = [...(q.data?.items ?? [])].sort((x, y) => (x.createdAt ?? '').localeCompare(y.createdAt ?? ''))
  return (
    <div className={s.page} style={{ maxInlineSize: '44rem' }}>
      <header className={cx(s.row, s.between)}>
        <div className={s.titleRow}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 className={s.h1}>{t('approvals')}</h1><PageAbout /></div>
          <InfoTip label={t('st.aboutQueue')}><p>{t('st.queueHelp')}</p></InfoTip>
        </div>
        {q.data && <span className={s.chip}>{t('st.count', { count: items.length })}</span>}
      </header>
      <p role="status" className={s.small}>{done}</p>
      <QueryView q={q} lines={4}>{() => items.length === 0
        ? <EmptyState title={t('none')} description={t('st.noneText')} />
        : <ul className={a.queue}>{items.map((x) => <Request key={x.userId} acc={x} onDecided={setDone} />)}</ul>}
      </QueryView>
    </div>
  )
}
