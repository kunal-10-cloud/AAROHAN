import './i18n'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { api } from '../shared/api'
import { btnGhost, btnPrimary, focus, useHousehold, useRisk, useSetHousehold, type Household, type Member, type MemberInput } from './data'
import { HouseholdForm, MemberForm, Status } from './forms'
import Home, { LevelBadge, Timeline } from './Home'
import Help from './Help'
import HospitalDetail from './HospitalDetail'
import HouseholdPage from './HouseholdPage'
import Saathi from './Saathi'
import { SosConfirm, SosStatus } from './Sos'
import Triage from './Triage'

const STEPS = 4

function Onboarding({ household, onDone }: { household: Household | null; onDone: () => void }) {
  const { t } = useTranslation('citizen')
  const qc = useQueryClient()
  const set = useSetHousehold()
  const [step, setStep] = useState(household ? 3 : 1)
  const risk = useRisk(step === 4 ? household?.householdId : undefined)
  const create = useMutation({
    mutationFn: (v: { name: string; districtId: string; heating: Household['heating']; lat?: number; lon?: number }) =>
      api<Household>('/households', { method: 'POST', body: JSON.stringify({ ...v, name: v.name || undefined }) }),
    onSuccess: (h) => { qc.setQueryData(['household'], h); setStep(3) },
  })
  const add = useMutation({
    mutationFn: (m: MemberInput) => api<Member>(`/households/${household!.householdId}/members`, { method: 'POST', body: JSON.stringify(m) }),
    onSuccess: (m) => set((h) => ({ ...h, members: [...h.members, m] })),
  })
  const members = household?.members ?? []
  const first = risk.data?.members[0]
  return (
    <section className="mx-auto max-w-md space-y-4" aria-labelledby="wiz-h">
      <div>
        <p className="text-sm font-medium text-stone-600">{t('wizard.progress', { n: step, total: STEPS })}</p>
        <div className="mt-1 flex gap-1" aria-hidden="true">
          {Array.from({ length: STEPS }, (_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i < step ? 'bg-brand' : 'bg-stone-200'}`} />)}
        </div>
      </div>
      {step === 1 && (
        <>
          <h1 id="wiz-h" className="text-2xl font-bold">{t('wizard.s1Title')}</h1>
          <ul className="space-y-2">
            {(t('wizard.s1', { returnObjects: true }) as string[]).map((x) => <li key={x} className="flex gap-2 rounded-xl bg-white p-3 shadow-card"><span aria-hidden="true" className="text-brand">✓</span>{x}</li>)}
          </ul>
          <p className="text-sm text-stone-700">{t('wizard.s1Privacy')}</p>
          <button className={`${btnPrimary} w-full`} onClick={() => setStep(2)}>{t('wizard.start')}</button>
        </>
      )}
      {step === 2 && (
        <>
          <h1 id="wiz-h" className="text-2xl font-bold">{t('wizard.s2Title')}</h1>
          <p className="text-stone-700">{t('wizard.s2Intro')}</p>
          <HouseholdForm submitLabel={t('wizard.next')} busy={create.isPending} onSubmit={(v) => create.mutate(v)} />
          {create.isError && <p role="alert" className="text-red-800">{t('error')}</p>}
          <button className={btnGhost} onClick={() => setStep(1)}>{t('wizard.back')}</button>
        </>
      )}
      {step === 3 && (
        <>
          <h1 id="wiz-h" className="text-2xl font-bold">{t('wizard.s3Title')}</h1>
          <p className="text-stone-700">{t('wizard.s3Intro')} {t('household.locationHelp')}</p>
          {members.length > 0 && (
            <div className="rounded-xl bg-white p-3">
              <h2 className="font-semibold">{t('wizard.added')}</h2>
              <ul className="mt-1 list-disc pl-5">{members.map((m) => <li key={m.memberId}>{m.nickname} · {t(`age.${m.ageBand}`)}</li>)}</ul>
            </div>
          )}
          <MemberForm submitLabel={t('onboarding.add')} busy={add.isPending} onSubmit={(m) => add.mutate(m)} />
          {add.isError && <p role="alert" className="text-red-800">{t('error')}</p>}
          <button className={`${btnPrimary} w-full`} disabled={members.length === 0} onClick={() => setStep(4)}>{t('wizard.s3Next')}</button>
        </>
      )}
      {step === 4 && (
        <>
          <h1 id="wiz-h" className="text-2xl font-bold">{t('wizard.s4Title')}</h1>
          <p className="text-stone-700">{t('wizard.s4Intro')}</p>
          {first ? (
            <div className="rounded-xl border border-amber-200 bg-white p-4 shadow-card">
              <div className="flex items-center justify-between gap-2"><p className="text-lg font-bold">{first.nickname}</p><LevelBadge level={first.now.level} /></div>
              {first.actions[0] && <p className="mt-2">{first.actions[0].text}</p>}
            </div>
          ) : <Status q={risk} />}
          <button className={`${btnPrimary} w-full`} onClick={onDone}>{t('wizard.goHome')}</button>
        </>
      )}
    </section>
  )
}

function Shell() {
  const { t } = useTranslation('citizen')
  const { pathname } = useLocation()
  const tab = ({ isActive }: { isActive: boolean }) =>
    `inline-flex min-h-11 flex-1 items-center justify-center rounded-lg px-3 font-medium ${isActive ? 'bg-amber-700 text-white' : 'bg-white text-stone-800 border border-amber-200'} ${focus}`
  return (
    <>
      <nav aria-label={t('nav.home')} className="mb-4 flex gap-2">
        <NavLink end to="/citizen" className={tab}>{t('nav.home')}</NavLink>
        <NavLink to="/citizen/saathi" className={tab}>{t('nav.saathi')}</NavLink>
        <NavLink to="/citizen/help" className={tab}>{t('nav.help')}</NavLink>
        <NavLink to="/citizen/household" className={tab}>{t('nav.household')}</NavLink>
      </nav>
      {!pathname.startsWith('/citizen/sos') && (
        <Link to="/citizen/sos" aria-label={t('sos.title')}
          className={`fixed bottom-20 right-4 z-20 flex size-16 items-center justify-center rounded-full bg-red-700 text-lg font-extrabold text-white shadow-lg ring-4 ring-white md:bottom-6 md:right-6 ${focus}`}>
          {t('sos.button')}
        </Link>
      )}
    </>
  )
}

export default function CitizenApp() {
  const hh = useHousehold()
  const wide = useLocation().pathname.startsWith('/citizen/help')
  // Keep the wizard open after the first member is added, until the family taps "done".
  const [wizard, setWizard] = useState(false)
  if (hh.data && hh.data.members.length === 0 && !wizard) setWizard(true)
  if (hh.isPending || hh.isError) return <Status q={hh} />
  const h = hh.data
  if (!h || h.members.length === 0 || wizard) return <Onboarding household={h} onDone={() => setWizard(false)} />
  return (
    <div className={`mx-auto pb-16 ${wide ? 'max-w-6xl' : 'max-w-xl'}`}>
      <Shell />
      <Routes>
        <Route index element={<Home household={h} />} />
        <Route path="member/:memberId" element={<Timeline household={h} />} />
        <Route path="saathi" element={<Saathi />} />
        <Route path="help" element={<Help household={h} />} />
        <Route path="hospitals/:hospitalId" element={<HospitalDetail household={h} />} />
        <Route path="household" element={<HouseholdPage household={h} />} />
        <Route path="sos" element={<SosConfirm household={h} />} />
        <Route path="triage" element={<Triage household={h} />} />
        <Route path="triage/:memberId" element={<Triage household={h} />} />
        <Route path="sos/:sosId" element={<SosStatus household={h} />} />
        <Route path="*" element={<Navigate to="/citizen" replace />} />
      </Routes>
    </div>
  )
}
