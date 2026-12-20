import { Popover, PopoverContent, PopoverTrigger } from '@/components/arc/popover/popover'
import { Info } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, CheckCircle2, CircleAlert, Clock, OctagonAlert, RefreshCw } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { ThemeSwitch, type Theme } from '@/components/arc/theme-switch/theme-switch'
import s from './ui.module.css'

export { s }
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
export const icon = { size: 20, strokeWidth: 1.75, 'aria-hidden': true } as const

// Theme: data-theme on <html>, remembered; the first paint reads it in index.html too.
/** Feature descriptions live behind an "i" button (house rule): tap or click opens, Escape closes. */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger className={s.info} aria-label={label}><Info size={18} strokeWidth={1.75} aria-hidden="true" /></PopoverTrigger>
      <PopoverContent align="start" aria-label={label}><div className={s.infoBody}>{children}</div></PopoverContent>
    </Popover>
  )
}

export const THEME_KEY = 'aarohan.theme'
export function ThemeToggle() {
  const { t } = useTranslation()
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'))
  return (
    <ThemeSwitch theme={theme} iconOnly label={t('theme', { defaultValue: 'Dark theme' })}
      onThemeChange={(next) => { document.documentElement.dataset.theme = next; localStorage.setItem(THEME_KEY, next); setTheme(next) }} />
  )
}

export type Tone = 'safe' | 'caution' | 'high' | 'danger' | 'stale'
const TONE_ICON = { safe: CheckCircle2, caution: CircleAlert, high: AlertTriangle, danger: OctagonAlert, stale: Clock }

/** Status is never colour alone: icon + word. */
export function StatusMark({ tone, children }: { tone: Tone; children: ReactNode }) {
  const I = TONE_ICON[tone]
  return <span className={cx(s.status, s[tone])}><I size={16} strokeWidth={1.75} aria-hidden="true" />{children}</span>
}

type Q = { isPending: boolean; isError: boolean; refetch: () => unknown }
/** Loading skeleton, error with retry, empty state, or the content. */
export function QueryView({ q, empty, emptyTitle, emptyText, lines = 3, children }: {
  q: Q; empty?: boolean; emptyTitle?: string; emptyText?: string; lines?: number; children: () => ReactNode
}) {
  const { t } = useTranslation('citizen')
  if (q.isPending) return <Skeleton label={t('loading')} lines={lines} />
  if (q.isError) return (
    <div role="alert" className={s.stackSm}>
      <p className={s.body}>{t('error')}</p>
      <div><Button variant="secondary" size="sm" onClick={() => q.refetch()}><RefreshCw {...icon} />{t('retry')}</Button></div>
    </div>
  )
  if (empty) return <EmptyState title={emptyTitle ?? t('empty.title')} description={emptyText ?? ''} />
  return <>{children()}</>
}
