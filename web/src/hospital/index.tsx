import { Link, Route, Routes } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, ClipboardList, Users } from 'lucide-react'
import './i18n'
import './hx.css'
import Shell from './Shell'
import Area from './Nearby'
import Infrastructure from './Today'
import Overview from './Overview'
import ShiftUpdate from './ShiftUpdate'
import { NewTransfer, SosPage, TransfersPage } from './Queues'
import { Empty, Head } from './ui'

/** First-time setup: a hospital with no capacity data yet adds it here. */
function Setup() {
  const { t } = useTranslation('hospital')
  const steps = [['/hospital/update', 'setupManual', 'setupManualHelp', ClipboardList]] as const
  return (
    <div className="hx-page" style={{ maxInlineSize: '44rem' }}>
      <Head title={t('setupTitle')} sub={t('setupNeededHelp')} back={{ to: '/hospital', label: t('x.nav.today') }} />
      <ol className="hx-panel hx-tasks">
        {steps.map(([to, title, help, I], i) => (
          <li key={to}>
            <Link to={to} className="hx-task" style={{ gridTemplateColumns: 'auto minmax(0, 1fr) auto' }}>
              <span className="hx-qicon"><I size={20} aria-hidden /></span>
              <span style={{ display: 'grid', gap: 2 }}><b>{i + 1}. {t(title)}</b><span className="hx-small hx-muted">{t(help)}</span></span>
              <ArrowRight size={18} aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  )
}

function NotFound() {
  const { t } = useTranslation('hospital')
  return <Empty title={t('x.notFound')} action={<Link to="/hospital" className="hx-btn"><Users size={16} aria-hidden />{t('x.nav.today')}</Link>} />
}

export default function App() {
  return (
    <Shell>
      <Routes>
        <Route index element={<Overview />} />
        <Route path="infrastructure" element={<Infrastructure />} />
        <Route path="setup" element={<Setup />} />
        <Route path="update/*" element={<ShiftUpdate />} />
        <Route path="sos" element={<SosPage />} />
        <Route path="transfers" element={<TransfersPage />} />
        <Route path="transfers/new" element={<NewTransfer />} />
        <Route path="nearby" element={<Area />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Shell>
  )
}
