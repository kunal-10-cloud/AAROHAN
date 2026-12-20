import './i18n'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Siren } from 'lucide-react'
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
import { SosConfirm, SosStatus } from './Sos'
import Triage from './Triage'

function SosButton() {
  const { t } = useTranslation('citizen')
  const path = useLocation().pathname
  if (path.startsWith('/citizen/sos') || path.startsWith('/citizen/saathi')) return null // Saathi has its own SOS in its header
  return <Link to="/citizen/sos" className={s.sos} aria-label={t('sos.title')}><Siren size={24} strokeWidth={1.75} aria-hidden="true" />{t('sos.button')}</Link>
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
    <div className="tokenScope">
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
        <Route path="*" element={<Navigate to="/citizen" replace />} />
      </Routes>
    </div>
    </PlaceProvider>
  )
}
