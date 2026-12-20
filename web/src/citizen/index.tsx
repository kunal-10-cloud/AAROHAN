import './i18n'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { BarChart3, Building2, Home as HomeIcon, Search, Settings, Siren, Sparkles, UserRound, Users } from 'lucide-react'
import '../hospital/hx.css'
import { ConsoleShell, type Nav } from '../hospital/Shell'
import { s } from '@/theme/kit'
import { useHousehold } from './data'
import { Status } from './forms'
import Home, { Timeline } from './Home'
import Help from './Help'
import HospitalDetail from './HospitalDetail'
import HouseholdPage from './HouseholdPage'
import Onboarding from './Onboarding'
import { PlaceProvider } from './Place'
import Saathi from './Saathi'
import Forecast from './Forecast'
import Family from './Family'
import Preferences from './Preferences'
import { SosConfirm, SosStatus } from './Sos'
import Triage from './Triage'

function useCitizenNav(): Nav {
  const { t } = useTranslation('citizen')
  const it = (to: string, label: string, icon: Nav['main'][number]['icon'], end?: boolean) => ({ to, label, icon, end })
  const home = it('/citizen', t('nav.home'), HomeIcon, true), help = it('/citizen/triage', t('nav.help'), Search),
    saathi = it('/citizen/saathi', t('nav.saathi'), Sparkles), family = it('/citizen/family', t('nav.family'), Users),
    forecast = it('/citizen/forecast', t('nav.forecast'), BarChart3), hospitals = it('/citizen/help', t('nav.hospitals'), Building2),
    sos = it('/citizen/sos', t('nav.emergency'), Siren), profile = it('/citizen/household', t('nav.profile'), UserRound),
    prefs = it('/citizen/preferences', t('nav.prefs'), Settings)
  return {
    main: [home, help, saathi, family, forecast, hospitals, sos],
    more: [profile, prefs],
    groups: [[t('nav.grpOverview'), [home, help, saathi, family]], [t('nav.grpHealth'), [forecast, hospitals, sos]], [t('nav.grpAccount'), [profile, prefs]]],
  }
}

function SosButton() {
  const { t } = useTranslation('citizen')
  const path = useLocation().pathname
  if (path.startsWith('/citizen/sos') || path.startsWith('/citizen/saathi')) return null // Saathi has its own SOS in its header
  return <Link to="/citizen/sos" className={s.sos} aria-label={t('sos.title')}><Siren size={24} strokeWidth={1.75} aria-hidden="true" />{t('sos.button')}</Link>
}

function CitizenShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation('citizen')
  return <ConsoleShell nav={useCitizenNav()} home="/citizen" title={t('nav.portal')} subtitle={t('nav.portal')}><div className="tokenScope"><SosButton />{children}</div></ConsoleShell>
}

export default function CitizenApp() {
  const hh = useHousehold()
  // Keep the wizard open after the first member is added, until the family taps "done".
  const [wizard, setWizard] = useState(false)
  if (hh.data && hh.data.members.length === 0 && !wizard) setWizard(true)
  if (hh.isPending || hh.isError) return <Status q={hh} />
  const h = hh.data
  if (!h || h.members.length === 0 || wizard) return <div className="tokenScope"><Onboarding household={h} onDone={() => setWizard(false)} /></div>
  return (
    <PlaceProvider>
    <CitizenShell>
      <SosButton />
      <Routes>
        <Route index element={<Home household={h} />} />
        <Route path="member/:memberId" element={<Timeline household={h} />} />
        <Route path="saathi" element={<Saathi household={h} />} />
        <Route path="help" element={<Help household={h} />} />
        <Route path="hospitals/:hospitalId" element={<HospitalDetail household={h} />} />
        <Route path="household" element={<HouseholdPage household={h} />} />
        <Route path="sos" element={<SosConfirm household={h} />} />
        <Route path="triage" element={<Triage household={h} />} />
        <Route path="triage/:memberId" element={<Triage household={h} />} />
        <Route path="sos/:sosId" element={<SosStatus household={h} />} />
        <Route path="forecast" element={<Forecast household={h} />} />
        <Route path="forecast/:memberId" element={<Forecast household={h} />} />
        <Route path="family" element={<Family household={h} />} />
        <Route path="preferences" element={<Preferences />} />
        <Route path="*" element={<Navigate to="/citizen" replace />} />
      </Routes>
    </CitizenShell>
    </PlaceProvider>
  )
}
