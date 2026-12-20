import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../shared/api'
import { DISTRICTS, SOS_TYPES, btn, btnGhost, btnPrimary, getPosition, hhmm, input, kmBetween, type Household, type Sos } from './data'
import { Status } from './forms'
import type { CareAccess } from './CareAccess'
import PageAbout from '../shared/PageAbout'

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
    mutationFn: async () => {
      const d = DISTRICTS.find((x) => x.districtId === household.districtId)
      const home = household.lat != null && household.lon != null ? { lat: household.lat, lon: household.lon }
        : { lat: d?.lat ?? 0, lon: d?.lon ?? 0 }
      const gps = await getPosition()
      // GPS for yourself, or when near home; a family member far away is raising the alert for someone at home.
      const self = household.members.find((m) => m.memberId === memberId)?.relation === 'self'
      const p = gps && (self || kmBetween(gps, home) <= 50) ? gps : home
      return api<Sos>('/sos', { method: 'POST', body: JSON.stringify({ memberId, type, ...p, preciseLocation: false, ...(from ? { hospitalId: from.hospitalId } : {}) }) })
    },
    onSuccess: (s) => nav(`/citizen/sos/${s.sosId}`),
  })
  const name = household.members.find((m) => m.memberId === memberId)?.nickname ?? ''
  const big = `${btn} min-h-16 w-full text-xl`
  return (
    <section className="space-y-4">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 className="text-2xl font-bold text-red-800">{t('sos.title')}</h1><PageAbout /></div>
      {from && (
        <p className="rounded-xl border border-stone-300 bg-white p-3 text-sm">
          {t('sos.fromHospital', { name: from.name })}{' '}
          <a href={`tel:${from.phone ?? from.emergencyPhone}`} className="font-semibold text-amber-900 underline">{t('sos.callHospital', { name: from.name })}</a>
        </p>
      )}
      <a href="tel:112" className={`${big} bg-red-700 text-white hover:bg-red-800`}>📞 {t('sos.call112')}</a>
      <a href="tel:108" className={`${big} bg-red-700 text-white hover:bg-red-800`}>🚑 {t('sos.call108')}</a>
      <div className="space-y-4 rounded-2xl border border-amber-200 bg-white p-4">
        <h2 className="text-lg font-bold">{t('sos.alertTitle')}</h2>
        <label className="block font-medium">{t('sos.who')}
          <select className={input} value={memberId} onChange={(e) => setMemberId(e.target.value)}>
            {household.members.map((m) => <option key={m.memberId} value={m.memberId}>{m.nickname}</option>)}
          </select>
        </label>
        <fieldset>
          <legend className="font-medium">{t('sos.type')}</legend>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {SOS_TYPES.map((s) => (
              <label key={s} className="flex min-h-11 items-center gap-2 rounded-lg border border-stone-300 px-3 has-[:checked]:border-red-700 has-[:checked]:bg-red-50 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-amber-600">
                <input type="radio" name="sostype" value={s} checked={type === s} onChange={() => setType(s)} className="size-5 accent-red-700" />
                {t(`sos.types.${s}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-sm text-stone-600">{t('sos.locationNote')}</p>
        {!confirming ? (
          <button className={`${btnPrimary} w-full`} disabled={!memberId || !type} onClick={() => setConfirming(true)}>{t('sos.send')}</button>
        ) : (
          <div role="alertdialog" aria-labelledby="sos-confirm" className="space-y-2 rounded-xl bg-red-50 p-3">
            <p id="sos-confirm" className="font-semibold">{t('sos.confirm', { name })}</p>
            <div className="flex gap-2">
              <button autoFocus className={`${btn} flex-1 bg-red-700 text-white`} disabled={send.isPending} onClick={() => send.mutate()}>
                {send.isPending ? t('sos.sending') : t('sos.confirmYes')}
              </button>
              <button className={btnGhost} onClick={() => setConfirming(false)}>{t('cancel')}</button>
            </div>
          </div>
        )}
        {send.isError && <p role="alert" className="text-red-800">{t('error')}</p>}
      </div>
    </section>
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
  return (
    <section className="space-y-4">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 className="text-2xl font-bold">{t('sos.statusTitle')}</h1><PageAbout page="sosStatus" /></div>
      <a href="tel:108" className={`${btn} w-full bg-red-700 text-white`}>🚑 {t('sos.call108')}</a>
      {!s ? <Status q={q} /> : (
        <div className="space-y-3 rounded-2xl border border-amber-200 bg-white p-4">
          <p className="text-sm text-stone-600">{member} · {t(`sos.types.${s.type}`, { defaultValue: s.type })} · {hhmm(s.createdAt)}</p>
          <p aria-live="assertive" role="status"
            className={`rounded-xl p-3 text-lg font-bold ${s.status === 'acknowledged' ? 'bg-green-100 text-green-900' : 'bg-amber-100 text-amber-900'}`}>
            <span aria-hidden="true">{s.status === 'acknowledged' ? '✓ ' : '… '}</span>{t(`sos.status.${s.status}`, { hospital })}
          </p>
          {s.note && <div><h2 className="font-semibold">{t('sos.note')}</h2><p>{s.note}</p></div>}
          <h2 className="font-semibold">{t('sos.history')}</h2>
          <ol className="space-y-1 text-sm">
            {s.history.map((e) => <li key={e.status + e.ts}>{hhmm(e.ts)} · {t(`sos.status.${e.status}`, { hospital })}</li>)}
          </ol>
          {s.status !== 'closed' && <p className="text-xs text-stone-500">{t('sos.checking')}</p>}
        </div>
      )}
      <Link to="/citizen/help" className={`${btnGhost} w-full`}>{t('nav.help')}</Link>
    </section>
  )
}
