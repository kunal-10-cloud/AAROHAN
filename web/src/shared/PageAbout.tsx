import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { InfoTip } from '@/theme/kit'

// Route -> page key; ids in the path are dropped.
const KEYS: [RegExp, string][] = [
  [/^\/citizen\/member\//, 'member'], [/^\/citizen\/saathi/, 'saathi'], [/^\/citizen\/help/, 'help'],
  [/^\/citizen\/hospitals\//, 'hospital'], [/^\/citizen\/household/, 'household'], [/^\/citizen\/sos/, 'sos'],
  [/^\/citizen\/triage/, 'triage'], [/^\/citizen/, 'home'],
  [/^\/hospital\/infrastructure/, 'hInfra'], [/^\/hospital\/sos/, 'hSos'], [/^\/hospital\/transfers\/new/, 'hTrNew'],
  [/^\/hospital\/transfers/, 'hTransfers'], [/^\/hospital\/update/, 'hUpdate'], [/^\/hospital\/ambulances/, 'hFleet'],
  [/^\/hospital\/nearby/, 'hNearby'], [/^\/hospital\/setup/, 'hSetup'], [/^\/hospital/, 'hOverview'],
  [/^\/ambulance/, 'hFleet'], [/^\/district/, 'district'], [/^\/approvals/, 'approvals'], [/^\/notifications/, 'notifications'],
]

/** The "i" next to a page heading: what this page is for. */
export default function PageAbout({ page }: { page?: string }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const key = page ?? KEYS.find(([re]) => re.test(pathname))?.[1]
  if (!key) return null
  return <InfoTip label={t('pageAbout.label')}><p>{t(`pageAbout.${key}`)}</p></InfoTip>
}
