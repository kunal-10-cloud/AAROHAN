import './i18n'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { api } from '../shared/api'
import { focus, useHousehold, useSetHousehold, type Household, type Member, type MemberInput } from './data'
import { HouseholdForm, MemberForm, Status } from './forms'
import Home, { Timeline } from './Home'
import Help from './Help'
import HospitalDetail from './HospitalDetail'
import HouseholdPage from './HouseholdPage'
import Saathi from './Saathi'
import { SosConfirm, SosStatus } from './Sos'
import Triage from './Triage'

function Onboarding({ household }: { household: Household | null }) {
  const { t } = useTranslation('citizen')
  const qc = useQueryClient()
  const set = useSetHousehold()
  const create = useMutation({
    mutationFn: (v: { name: string; districtId: string; heating: Household['heating'] }) =>
      api<Household>('/households', { method: 'POST', body: JSON.stringify({ ...v, name: v.name || undefined }) }),
    onSuccess: (h) => qc.setQueryData(['household'], h),
  })
  const add = useMutation({
    mutationFn: (m: MemberInput) => api<Member>(`/households/${household!.householdId}/members`, { method: 'POST', body: JSON.stringify(m) }),
    onSuccess: (m) => set((h) => ({ ...h, members: [...h.members, m] })),
  })
  return (
    <section className="mx-auto max-w-md space-y-4">
      {!household ? (
        <>
          <h1 className="text-2xl font-bold">{t('onboarding.title')}</h1>
          <p className="text-stone-700">{t('onboarding.intro')}</p>
          <HouseholdForm submitLabel={t('onboarding.create')} busy={create.isPending} onSubmit={(v) => create.mutate(v)} />
          {create.isError && <p role="alert" className="text-red-800">{t('error')}</p>}
        </>
      ) : (
        <>
          <h1 className="text-2xl font-bold">{t('onboarding.membersTitle')}</h1>
          <p className="text-stone-700">{t('onboarding.membersIntro')}</p>
          <MemberForm submitLabel={t('onboarding.add')} busy={add.isPending} onSubmit={(m) => add.mutate(m)} />
          {add.isError && <p role="alert" className="text-red-800">{t('error')}</p>}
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
  if (hh.isPending || hh.isError) return <Status q={hh} />
  const h = hh.data
  if (!h || h.members.length === 0) return <Onboarding household={h} />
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
