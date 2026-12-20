import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowRight, Baby, Building2, CircleCheck, ClipboardPlus, Clock, Ellipsis, HeartPulse, Info, MapPin, Navigation, Pencil, Phone,
  PersonStanding, Send, Siren, Snowflake, Wind, type LucideIcon,
} from 'lucide-react'
import { api } from '../shared/api'
import { SOS_TYPES, districtOf, hhmm, homePoint, kmBetween, postSos, type Household, type Sos } from './data'
import { Status } from './forms'
import { useCareAccess, type CareAccess } from './CareAccess'
import PageAbout from '../shared/PageAbout'
import './sos.css'

const TYPE_ICON: Record<string, LucideIcon> = {
  chestPain: HeartPulse, unconscious: PersonStanding, childUnwell: Baby, cold: Snowflake, co: Wind, other: Ellipsis,
}

export function SosConfirm({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const nav = useNavigate()
  const [q] = useSearchParams()  // ?type=&member= prefill from the child triage result
  const [memberId, setMemberId] = useState(q.get('member') ?? household.members[0]?.memberId ?? '')
  const [type, setType] = useState(SOS_TYPES.includes(q.get('type') ?? '') ? q.get('type')! : '')
  const [confirming, setConfirming] = useState(false)
  const qc = useQueryClient()
  const from = qc.getQueriesData<CareAccess>({ queryKey: ['careAccess'] }).flatMap(([, d]) => d?.hospitals ?? [])
    .find((x) => x.hospitalId === q.get('hospital'))
  const send = useMutation({
    mutationFn: () => postSos(household, memberId, type, from?.hospitalId),
    onSuccess: (s) => nav(`/citizen/sos/${s.sosId}`),
  })
  const name = household.members.find((m) => m.memberId === memberId)?.nickname ?? ''
  const home = homePoint(household)
  const care = useCareAccess(household.householdId)
  const nearest = (care.data?.hospitals ?? []).map((h) => ({ h, km: kmBetween(home, h) })).sort((a, b) => a.km - b.km).slice(0, 3)
  const placeName = household.placeName ?? districtOf(household.districtId)?.name ?? household.districtId

  return (
    <div className="hx-page uc-sos">
      <header className="hx-head">
        <div>
          <h1 className="uc-title"><Siren size={30} aria-hidden className="uc-crit" />{t('uc.sos.title')}<PageAbout /></h1>
          <p>{t('uc.sos.sub')}</p>
        </div>
      </header>

      <div className="uc-calls">
        <a href="tel:112" className="uc-call">
          <span className="uc-call-ic"><Phone size={26} aria-hidden /></span>
          <span><b>{t('uc.sos.call112')}</b><small>{t('uc.sos.call112Sub')}</small></span>
          <ArrowRight size={22} aria-hidden />
        </a>
        <a href="tel:108" className="uc-call">
          <span className="uc-call-ic"><HeartPulse size={26} aria-hidden /></span>
          <span><b>{t('uc.sos.call108')}</b><small>{t('uc.sos.call108Sub')}</small></span>
          <ArrowRight size={22} aria-hidden />
        </a>
      </div>

      {from && (
        <p className="hx-panel hx-pad hx-small">
          {t('sos.fromHospital', { name: from.name })}{' '}
          <a className="hx-link" href={`tel:${from.phone ?? from.emergencyPhone}`}>{t('sos.callHospital', { name: from.name })}</a>
        </p>
      )}

      <div className="hx-grid hx-grid--main">
        <section className="hx-panel uc-report" aria-labelledby="uc-report-t">
          <div className="uc-report-head">
            <ClipboardPlus size={28} aria-hidden className="uc-acc" />
            <div><h2 id="uc-report-t">{t('uc.sos.reportTitle')}</h2><p className="hx-muted hx-small">{t('uc.sos.reportSub')}</p></div>
          </div>
          <div className="hx-field">
            <label htmlFor="uc-who">{t('sos.who')}</label>
            <select id="uc-who" className="hx-select" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              {household.members.map((m) => <option key={m.memberId} value={m.memberId}>{m.nickname}</option>)}
            </select>
          </div>
          <fieldset className="hx-field uc-types">
            <legend>{t('sos.type')}</legend>
            <div className="uc-typegrid">
              {SOS_TYPES.map((s) => {
                const I = TYPE_ICON[s]
                return (
                  <label key={s} className="uc-type">
                    <input type="radio" name="sostype" value={s} checked={type === s} onChange={() => setType(s)} />
                    <I size={22} aria-hidden className="uc-type-ic" />
                    <span>{t(`sos.types.${s}`)}</span>
                    {type === s && <CircleCheck size={20} aria-hidden className="uc-crit" />}
                  </label>
                )
              })}
            </div>
          </fieldset>
          <p className="hx-small hx-muted uc-note"><MapPin size={16} aria-hidden />{t('uc.sos.locationNote')}</p>
          {!confirming ? (
            <button type="button" className="hx-btn hx-btn--crit hx-btn--lg hx-btn--block" disabled={!memberId || !type} onClick={() => setConfirming(true)}>
              <Send size={18} aria-hidden />{t('sos.send')}
            </button>
          ) : (
            <div role="alertdialog" aria-labelledby="sos-confirm" className="uc-confirm">
              <p id="sos-confirm"><b>{t('sos.confirm', { name })}</b></p>
              <div className="hx-actions">
                <button autoFocus type="button" className="hx-btn hx-btn--crit hx-btn--lg" disabled={send.isPending} onClick={() => send.mutate()}>
                  {send.isPending ? t('sos.sending') : t('sos.confirmYes')}
                </button>
                <button type="button" className="hx-btn hx-btn--lg" onClick={() => setConfirming(false)}>{t('cancel')}</button>
              </div>
            </div>
          )}
          {send.isError && <p role="alert" className="uc-crit">{t('error')}</p>}
        </section>

        <div className="hx-grid">
          <section className="hx-panel hx-pad uc-loc" aria-labelledby="uc-loc-t">
            <MapPin size={26} aria-hidden className="uc-acc" />
            <div><h2 id="uc-loc-t" className="hx-small">{t('uc.sos.yourLocation')}</h2><p className="uc-place">{placeName}</p></div>
            <Link to="/citizen/household" className="hx-btn"><Pencil size={16} aria-hidden />{t('uc.sos.change')}</Link>
          </section>
          <section className="hx-panel" aria-labelledby="uc-near-t">
            <header><h2 id="uc-near-t"><Building2 size={18} aria-hidden className="uc-acc" />{t('uc.sos.nearest')}</h2></header>
            {care.isError ? <p className="hx-pad hx-small" role="alert">{t('find.error')}</p>
              : !care.data ? <p className="hx-pad hx-small hx-muted">{t('loading')}</p>
              : nearest.length === 0 ? <p className="hx-pad hx-small hx-muted">{t('uc.sos.noHospitals')}</p> : (
                <ul className="uc-near">
                  {nearest.map(({ h, km }) => (
                    <li key={h.hospitalId}>
                      <Link to={`/citizen/hospitals/${h.hospitalId}`}>{h.name}</Link>
                      <span className="hx-chip num"><Navigation size={14} aria-hidden />{t('uc.sos.km', { km: km.toFixed(1) })}</span>
                    </li>
                  ))}
                </ul>
              )}
            <p className="hx-pad"><Link to="/citizen/help" className="hx-link uc-viewall">{t('uc.sos.viewAll')}<ArrowRight size={16} aria-hidden /></Link></p>
          </section>
        </div>
      </div>

      <section className="hx-panel hx-pad uc-next" aria-labelledby="uc-next-t">
        <h2 id="uc-next-t"><Info size={22} aria-hidden className="uc-acc" />{t('uc.sos.next')}</h2>
        <ol>
          {(['step1', 'step2', 'step3'] as const).map((k, i) => (
            <li key={k}><span className="uc-num" aria-hidden>{i + 1}</span><span>{t(`uc.sos.${k}`)}</span></li>
          ))}
        </ol>
      </section>
    </div>
  )
}

export function SosStatus({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const { sosId } = useParams()
  const q = useQuery({
    queryKey: ['sos', sosId],
    queryFn: () => api<Sos>(`/sos/${sosId}`),
    refetchInterval: (query) => (query.state.data?.status === 'closed' ? false : 5000),
  })
  const s = q.data
  const hospital = s?.routedHospitalName ?? '—'
  const member = household.members.find((m) => m.memberId === s?.memberId)?.nickname
  const ok = s?.status === 'acknowledged'
  return (
    <div className="hx-page uc-sos">
      <header className="hx-head">
        <div><h1 className="uc-title"><Siren size={28} aria-hidden className="uc-crit" />{t('sos.statusTitle')}<PageAbout page="sosStatus" /></h1></div>
      </header>
      <a href="tel:108" className="uc-call">
        <span className="uc-call-ic"><Phone size={24} aria-hidden /></span>
        <span><b>{t('uc.sos.call108')}</b><small>{t('uc.sos.call108Sub')}</small></span>
        <ArrowRight size={22} aria-hidden />
      </a>
      {!s ? <Status q={q} /> : (
        <section className="hx-panel hx-pad uc-status">
          <p className="hx-small hx-muted">{member} · {t(`sos.types.${s.type}`, { defaultValue: s.type })} · {hhmm(s.createdAt)}</p>
          <p aria-live="assertive" role="status" className="uc-state" data-ok={ok || undefined}>
            {ok ? <CircleCheck size={22} aria-hidden /> : <Clock size={22} aria-hidden />}{t(`sos.status.${s.status}`, { hospital })}
          </p>
          {s.note && <div><h2 className="hx-label">{t('sos.note')}</h2><p>{s.note}</p></div>}
          <h2 className="hx-label">{t('sos.history')}</h2>
          <ol className="hx-timeline">
            {s.history.map((e) => <li key={e.status + e.ts}><span>{t(`sos.status.${e.status}`, { hospital })}</span><span className="num hx-muted">{hhmm(e.ts)}</span></li>)}
          </ol>
          {s.status !== 'closed' && <p className="hx-small hx-muted">{t('sos.checking')}</p>}
        </section>
      )}
      <Link to="/citizen/help" className="hx-btn hx-btn--block">{t('nav.hospitals')}</Link>
    </div>
  )
}
