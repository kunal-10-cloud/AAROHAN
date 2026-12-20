import { lazy, Suspense } from 'react'
import PhoneFrame from './shared/PhoneFrame'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Layout from './shared/Layout'
import Login from './shared/Login'
import { AREA_OF, getSession, type Area } from './shared/auth'
import NotificationsPage from './shared/Notifications'
import Landing from './landing'

// Role areas are lazy so the landing/login path does not download maplibre-gl or the dashboards.
const CitizenApp = lazy(() => import('./citizen'))
const HospitalApp = lazy(() => import('./hospital'))
const CrewApp = lazy(() => import('./hospital').then((m) => ({ default: m.CrewApp })))
const AdminApp = lazy(() => import('./admin'))
const Approvals = lazy(() => import('./admin').then((m) => ({ default: m.Approvals })))
const Signup = lazy(() => import('./admin').then((m) => ({ default: m.Signup })))
const DistrictApp = lazy(() => import('./district'))
const TimeMachine = lazy(() => import('./timemachine'))

const AREAS: Area[] = ['citizen', 'hospital', 'ambulance', 'district', 'authority', 'admin']

function Loading() {
  const { t } = useTranslation()
  return <p role="status" aria-busy="true" className="p-4 text-stone-700">{t('loading')}</p>
}

function AreaPage({ area }: { area: Area }) {
  const { t } = useTranslation()
  const s = getSession()
  if (!s) return <Navigate to="/login" replace />
  if (AREA_OF[s.role] !== area) return <Navigate to={`/${AREA_OF[s.role]}`} replace />
  if (area === 'citizen') return <CitizenApp />
  if (area === 'hospital') return <HospitalApp />
  if (area === 'ambulance') return <CrewApp />
  if (area === 'admin') return <AdminApp />
  if (area === 'district') return <DistrictApp />
  return (
    <section>
      <h1 className="text-2xl font-bold">{t(`areas.${area}`)}</h1>
      <p className="mt-1 text-sm text-stone-600">{t('signedInAs', { role: t(`roles.${s.role}`) })}</p>
      <p className="mt-4 text-stone-700">{t('comingSoon')}</p>
    </section>
  )
}

function SignedIn({ children }: { children: React.ReactNode }) {
  return getSession() ? children : <Navigate to="/login" replace />
}

function Home() {
  const s = getSession()
  return <Navigate to={s ? `/${AREA_OF[s.role]}` : '/'} replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/phone/*" element={<PhoneFrame />} />
        <Route element={<Layout />}>
          <Route path="/" element={getSession() ? <Home /> : <Landing />} />
          <Route path="/about" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          {AREAS.map((a) => <Route key={a} path={`/${a}/*`} element={<AreaPage area={a} />} />)}
          <Route path="/signup" element={<Signup />} />
          <Route path="/notifications" element={getSession() ? <NotificationsPage /> : <Navigate to="/login" replace />} />
          <Route path="/approvals" element={getSession()?.role === 'hospital_admin' ? <Approvals /> : <Home />} />
          <Route path="/timemachine" element={<SignedIn><TimeMachine /></SignedIn>} />
          <Route path="*" element={<Home />} />
        </Route>
      </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
