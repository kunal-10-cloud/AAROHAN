import '../hospital/i18n'
import '../hospital/hx.css'
import './console.css'
import { useState, type FormEvent } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Building2, Check, CheckCircle2, Clock, History, Hospital, LayoutDashboard, ShieldCheck, X } from 'lucide-react'
import { ConsoleShell, type Nav } from '../hospital/Shell'
import { api } from '../shared/api'
import { getSession } from '../shared/auth'
import districtsFile from '../../../contracts/districts.json'
import { ago, fmt, initials, useScopeName, type Account } from './Approval'

const WINDOW_H = 72
const DISTRICTS = [...districtsFile.districts].sort((a, b) => a.name.localeCompare(b.name))

const hoursSince = (iso?: string) => (iso ? (Date.now() - Date.parse(iso)) / 3600_000 : 0)

const usePending = () => useQuery({ queryKey: ['pending'], queryFn: () => api<{ items: Account[] }>('/accounts/pending') })
const useDecided = () => useQuery({ queryKey: ['decided', WINDOW_H], queryFn: () => api<{ items: Account[] }>(`/accounts/decided?hours=${WINDOW_H}`) })

function useAdminNav(): Nav {
  const { t } = useTranslation('admin')
  const overview = { to: '/admin', label: t('ud.nav.overview'), icon: LayoutDashboard, end: true }
  const hospitals = { to: '/admin/hospitals', label: t('ud.nav.hospitals'), icon: Hospital }
  const tm = { to: '/timemachine', label: t('ud.nav.timeMachine'), icon: Clock }
  return { main: [overview, hospitals, tm], more: [], groups: [[t('ud.nav.grpAdmin'), [overview, hospitals]], [t('ud.nav.grpInsights'), [tm]]] }
}

/** Super-admin area: its own nav in the shared console shell. */
export default function AdminApp() {
  const { t } = useTranslation('admin')
  return (
    <ConsoleShell nav={useAdminNav()} home="/admin" title={t('ud.portal')} subtitle={t('ud.portal')}>
      <Routes>
        <Route index element={<ApprovalsPage />} />
        <Route path="hospitals" element={<HospitalsPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </ConsoleShell>
  )
}

function Fig({ n }: { n: number | undefined }) {
  return <span className="hx-fig">{n ?? '…'}</span>
}

/** Approvals overview: KPIs, the queue and the 72-hour decision log. The API scopes all three to what the caller may decide. */
export function ApprovalsPage() {
  const { t } = useTranslation('admin')
  const pending = usePending()
  const decided = useDecided()
  const [done, setDone] = useState('')
  const queue = [...(pending.data?.items ?? [])].sort((x, y) => (x.createdAt ?? '').localeCompare(y.createdAt ?? ''))
  const log = decided.data?.items
  const count = (st: Account['status']) => log?.filter((x) => x.status === st).length
  return (
    <div className="hx-page">
      <header className="hx-head">
        <div><h1>{t('ud.title')}</h1><p>{t('ud.sub')}</p></div>
      </header>

      <dl className="hx-kpis">
        <div className="hx-kpi" data-tone={queue.length ? 'crit' : undefined}><dt>{t('ud.kpi.pending')}</dt><dd><Fig n={pending.data && queue.length} /></dd></div>
        <div className="hx-kpi"><dt>{t('ud.kpi.approved')}</dt><dd><Fig n={count('approved')} /><span className="hx-delta">{t('ud.kpi.window')}</span></dd></div>
        <div className="hx-kpi"><dt>{t('ud.kpi.rejected')}</dt><dd><Fig n={count('rejected')} /><span className="hx-delta">{t('ud.kpi.window')}</span></dd></div>
        <div className="hx-kpi"><dt>{t('ud.kpi.newHosp')}</dt><dd><Fig n={pending.data && queue.filter((x) => x.newHospital).length} /><span className="hx-delta">{t('ud.kpi.newHospSub')}</span></dd></div>
      </dl>

      <section className="hx-panel" aria-labelledby="ad-q">
        <header><h2 id="ad-q"><ShieldCheck size={18} aria-hidden />{t('ud.queue')}</h2><span className="hx-meta">{t('ud.queueMeta')}</span></header>
        <p role="status" className="hx-sr">{done}</p>
        {pending.isPending ? <p className="hx-pad hx-muted">{t('loading')}</p>
          : pending.isError ? <p className="hx-pad hx-err" role="alert">{t('error')}</p>
          : queue.length === 0
            ? <div className="hx-empty"><CheckCircle2 size={20} aria-hidden /><b>{t('none')}</b><span>{t('st.noneText')}</span></div>
            : <ul className="hx-queue">{queue.map((x) => <Request key={x.userId} acc={x} onDecided={setDone} />)}</ul>}
      </section>

      <section className="hx-panel" aria-labelledby="ad-log">
        <header><h2 id="ad-log"><History size={18} aria-hidden />{t('ud.log')}</h2><span className="hx-meta">{t('ud.logMeta')}</span></header>
        {decided.isPending ? <p className="hx-pad hx-muted">{t('loading')}</p>
          : decided.isError ? <p className="hx-pad hx-err" role="alert">{t('error')}</p>
          : !log?.length ? <div className="hx-empty"><Check size={20} aria-hidden /><b>{t('ud.logEmpty')}</b><span>{t('ud.logEmptySub')}</span></div>
          : (
            <div className="hx-tablewrap">
              <table className="hx-table">
                <thead><tr>
                  <th scope="col">{t('ud.col.who')}</th><th scope="col">{t('ud.col.role')}</th><th scope="col" className="wide">{t('ud.col.where')}</th>
                  <th scope="col">{t('ud.col.decision')}</th><th scope="col" className="wide">{t('ud.col.by')}</th><th scope="col">{t('ud.col.when')}</th>
                  <th scope="col" className="wide">{t('ud.col.reason')}</th>
                </tr></thead>
                <tbody>{log.map((x) => <LogRow key={x.userId} acc={x} />)}</tbody>
              </table>
            </div>
          )}
      </section>
    </div>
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
      api<Account>(`/accounts/${acc.userId}/${verb}`, verb === 'reject' ? { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) } : { method: 'POST' }),
    onSuccess: (x) => {
      onDecided(t('done', { name: x.name, status: t(x.status) }))
      qc.invalidateQueries({ queryKey: ['pending'] })
      qc.invalidateQueries({ queryKey: ['decided'] })
    },
  })
  const reject = (e: FormEvent) => { e.preventDefault(); if (reason.trim()) decide.mutate('reject') }
  const waitedH = hoursSince(acc.createdAt)
  return (
    <li>
      <div className="hx-qrow" data-tone={waitedH > 24 ? 'warn' : undefined}>
        <span className="hx-qicon" aria-hidden>{acc.newHospital ? <Building2 size={20} /> : initials(acc.name)}</span>
        <span className="hx-qmain">
          <b>{acc.name}</b>
          <span>{tc(`roles.${acc.role}`)} · {where}{acc.newHospital ? ` · ${t('st.newHospitalNote')}` : ''}</span>
        </span>
        <span className="hx-qside">
          <span className="hx-wait" data-tone={waitedH > 24 ? 'warn' : undefined}>{ago(acc.createdAt, i18n.language)}</span>
          {!rejecting && <>
            <button type="button" className="hx-btn hx-btn--primary" onClick={() => decide.mutate('approve')} disabled={decide.isPending}><Check size={16} aria-hidden />{t('approve')}</button>
            <button type="button" className="hx-btn" onClick={() => setRejecting(true)} disabled={decide.isPending}><X size={16} aria-hidden />{t('reject')}</button>
          </>}
        </span>
      </div>
      {rejecting && (
        <form className="ad-reject" onSubmit={reject}>
          <div className="hx-field">
            <label htmlFor={`rj-${acc.userId}`}>{t('ud.reasonLabel', { name: acc.name })}</label>
            <textarea id={`rj-${acc.userId}`} className="hx-input" required maxLength={500} rows={2} value={reason} autoFocus
              onChange={(e) => setReason(e.target.value)} />
            <span className="hx-hint">{t('ud.reasonHint')}</span>
          </div>
          <div className="hx-actions">
            <button type="submit" className="hx-btn hx-btn--crit" disabled={decide.isPending || !reason.trim()}>{t('st.confirmReject')}</button>
            <button type="button" className="hx-btn hx-btn--ghost" onClick={() => setRejecting(false)}>{t('st.cancel')}</button>
          </div>
        </form>
      )}
      {decide.isError && <p role="alert" className="hx-err ad-err">{t('failed')}</p>}
    </li>
  )
}

function LogRow({ acc }: { acc: Account }) {
  const { t, i18n } = useTranslation('admin')
  const { t: tc } = useTranslation()
  const where = useScopeName(acc)
  const ok = acc.status === 'approved'
  return (
    <tr>
      <th scope="row">{acc.name}</th>
      <td>{tc(`roles.${acc.role}`)}</td>
      <td className="wide">{where}</td>
      <td><span className="hx-chip" data-tone={ok ? 'ok' : 'crit'}>{ok ? <Check size={14} aria-hidden /> : <X size={14} aria-hidden />}{t(`st.word.${acc.status}`)}</span></td>
      <td className="wide">{acc.decidedBy === getSession()?.sub ? t('ud.you') : acc.decidedBy}</td>
      <td title={fmt(acc.decidedAt, i18n.language)}>{ago(acc.decidedAt, i18n.language)}</td>
      <td className="wide ad-reason">{acc.reason ?? '—'}</td>
    </tr>
  )
}

type Hosp = { hospitalId: string; name: string; isDemoData?: boolean; capacity: null | { bedsFree: number; icuFree: number; oxygenStatus: 'ok' | 'low' | 'critical'; lastShiftUpdate: string } }

/** Hospitals by district, with the capacity each one last reported. */
function HospitalsPage() {
  const { t, i18n } = useTranslation('admin')
  const [district, setDistrict] = useState('UP-KNP')
  const q = useQuery({ queryKey: ['admin-hospitals', district], queryFn: () => api<{ hospitals: Hosp[] }>(`/hospitals?districtId=${district}`) })
  const rows = q.data?.hospitals ?? []
  const tone = { ok: 'ok', low: 'warn', critical: 'crit' } as const
  return (
    <div className="hx-page">
      <header className="hx-head">
        <div><h1>{t('ud.h.title')}</h1><p>{t('ud.h.sub')}</p></div>
        <div className="hx-actions">
          <div className="hx-field">
            <label htmlFor="ad-district">{t('district')}</label>
            <select id="ad-district" className="hx-select" value={district} onChange={(e) => setDistrict(e.target.value)}>
              {DISTRICTS.map((d) => <option key={d.districtId} value={d.districtId}>{d.name}</option>)}
            </select>
          </div>
        </div>
      </header>
      <section className="hx-panel" aria-labelledby="ad-h">
        <header><h2 id="ad-h"><Hospital size={18} aria-hidden />{DISTRICTS.find((d) => d.districtId === district)?.name}</h2>
          {q.data && <span className="hx-meta">{t('ud.h.count', { count: rows.length })}</span>}</header>
        {q.isPending ? <p className="hx-pad hx-muted">{t('loading')}</p>
          : q.isError ? <p className="hx-pad hx-err" role="alert">{t('error')}</p>
          : !rows.length ? <p className="hx-pad hx-muted">{t('noHospitals')}</p>
          : (
            <div className="hx-tablewrap">
              <table className="hx-table">
                <thead><tr>
                  <th scope="col">{t('ud.h.name')}</th><th scope="col" className="r">{t('ud.h.beds')}</th><th scope="col" className="r">{t('ud.h.icu')}</th>
                  <th scope="col">{t('ud.h.oxygen')}</th><th scope="col" className="wide">{t('ud.h.updated')}</th>
                </tr></thead>
                <tbody>{rows.map((h) => (
                  <tr key={h.hospitalId}>
                    <th scope="row">{h.name}{h.isDemoData && <span className="hx-tag ad-demo">{t('ud.h.demo')}</span>}</th>
                    <td className="r num">{h.capacity?.bedsFree ?? '—'}</td>
                    <td className="r num">{h.capacity?.icuFree ?? '—'}</td>
                    <td>{h.capacity ? <span className="hx-chip" data-tone={tone[h.capacity.oxygenStatus]}>{t(`ud.h.oxy.${h.capacity.oxygenStatus}`)}</span> : '—'}</td>
                    <td className="wide">{h.capacity ? ago(h.capacity.lastShiftUpdate, i18n.language) : t('ud.h.never')}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
      </section>
    </div>
  )
}
