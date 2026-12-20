// Small shared pieces for the landing: the reveal curve, risk pills and the in-phone screens.
import { useId } from 'react'
import { motion } from 'motion/react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Check, Plus } from 'lucide-react'
import { LANGS } from '../shared/i18n'

/** Joins class names, skipping falsy ones. */
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** The page's one reveal curve (expo-out). No bounce anywhere. */
export const EASE = [0.16, 1, 0.3, 1] as const

export type Risk = 'safe' | 'caution' | 'high' | 'danger'
export const RISK_BG: Record<Risk, string> = { safe: 'bg-[#cfe6d6]', caution: 'bg-[#f6dd8c]', high: 'bg-[#f7a76a]', danger: 'bg-ember' }
const RISK_PILL: Record<Risk, string> = {
  safe: 'bg-[#e3f1e7] text-[#1f6b3a]',
  caution: 'bg-[#fbf0c8] text-[#7a5b00]',
  high: 'bg-[#fde3cf] text-[#9a3f0b]',
  danger: 'bg-ember text-white',
}

export function RiskPill({ level }: { level: Risk }) {
  const { t } = useTranslation('landing')
  return <span className={cx('inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold', RISK_PILL[level])}>{t(`level.${level}`)}</span>
}

/** Fade-up on first view; children keep their own layout. */
export function Rise({ children, delay = 0, className, y = 24 }: { children: React.ReactNode; delay?: number; className?: string; y?: number }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -12% 0px' }} transition={{ duration: 0.9, delay }}>
      {children}
    </motion.div>
  )
}

export function Eyebrow({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <p className={cx('inline-flex items-center gap-2 text-[13px] font-medium', dark ? 'text-cream/60' : 'text-stone')}>
      <span className="size-1.5 rounded-full bg-ember" />{children}
    </p>
  )
}

const PEOPLE = [
  { id: 'dadi', level: 'danger' as Risk },
  { id: 'riya', level: 'high' as Risk },
  { id: 'papa', level: 'caution' as Risk },
]

/** Screen: one card per person (illustrative). */
export function FamilyMock({ stagger = 1.0 }: { stagger?: number }) {
  const { t } = useTranslation('landing')
  return (
    <div className="px-4 pb-5">
      <div className="flex items-baseline justify-between px-1">
        <p className="text-[17px] font-semibold tracking-[-0.02em]">{t('mock.family')}</p>
        <span className="text-[11px] text-stone">{t('mock.illustrative')}</span>
      </div>
      <p className="px-1 text-[12px] text-stone">{t('mock.when')}</p>
      <ul className="mt-4 space-y-2.5">
        {PEOPLE.map((m, i) => (
          <motion.li key={m.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: stagger + i * 0.12 }}
            className="rounded-2xl bg-white p-3.5 shadow-[0_1px_2px_rgb(14_15_17/.06)] ring-1 ring-coal/5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] font-semibold">{t(`mock.${m.id}`)} <span className="ml-1 text-[12px] font-normal text-stone">{t(`mock.${m.id}Meta`)}</span></p>
              <RiskPill level={m.level} />
            </div>
            <p className="mt-1.5 text-[13px] leading-snug text-coal-2">{t(`mock.${m.id}Do`)}</p>
          </motion.li>
        ))}
      </ul>
    </div>
  )
}

/** Screen: who lives at home. */
export function FormMock() {
  const { t } = useTranslation('landing')
  return (
    <div className="px-4 pb-5">
      <p className="px-1 text-[17px] font-semibold tracking-[-0.02em]">{t('mock.family')}</p>
      <div className="mt-4 rounded-2xl bg-white p-3.5 ring-1 ring-coal/5">
        <p className="text-[11px] text-stone">{t('how.formDistrict')}</p>
        <p className="mt-0.5 text-[15px] font-semibold">Kanpur Nagar</p>
      </div>
      <ul className="mt-2.5 space-y-2">
        {PEOPLE.map((m, i) => (
          <motion.li key={m.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.7, delay: 0.15 + i * 0.1 }}
            className="flex items-center justify-between rounded-2xl bg-white px-3.5 py-3 ring-1 ring-coal/5">
            <span className="text-[15px] font-semibold">{t(`mock.${m.id}`)}</span>
            <span className="flex items-center gap-2 text-[13px] text-coal-2">{t(`mock.${m.id}Meta`)}<Check className="size-4 text-[#1f6b3a]" aria-hidden /></span>
          </motion.li>
        ))}
      </ul>
      <div className="mt-2.5 flex items-center justify-center gap-2 rounded-2xl border border-dashed border-coal/20 py-3 text-[14px] font-medium text-coal-2">
        <Plus className="size-4" aria-hidden />{t('how.add')}
      </div>
    </div>
  )
}

// Illustrative 72-hour pattern per factor (one value per 3 hours): builds to a bad second night.
const PATTERN: Record<'aqi' | 'cold' | 'fog', Risk[]> = {
  aqi: ['caution', 'caution', 'high', 'high', 'caution', 'caution', 'caution', 'high', 'danger', 'danger', 'danger', 'high', 'high', 'caution', 'caution', 'high', 'danger', 'danger', 'high', 'caution', 'caution', 'safe', 'safe', 'safe'],
  cold: ['safe', 'safe', 'caution', 'high', 'high', 'caution', 'safe', 'caution', 'high', 'danger', 'danger', 'high', 'caution', 'safe', 'caution', 'high', 'danger', 'high', 'caution', 'safe', 'safe', 'safe', 'safe', 'safe'],
  fog: ['safe', 'safe', 'safe', 'caution', 'high', 'caution', 'safe', 'safe', 'high', 'danger', 'danger', 'caution', 'safe', 'safe', 'caution', 'high', 'high', 'caution', 'safe', 'safe', 'safe', 'safe', 'safe', 'safe'],
}

/** Screen: the next 72 hours, three risks, filling left to right. */
export function HoursMock() {
  const { t } = useTranslation('landing')
  return (
    <div className="px-4 pb-5">
      <p className="px-1 text-[17px] font-semibold tracking-[-0.02em]">Kanpur Nagar</p>
      <p className="px-1 text-[12px] text-stone">{t('mock.when')}</p>
      <div className="mt-4 space-y-3 rounded-2xl bg-white p-3.5 ring-1 ring-coal/5">
        {(['aqi', 'cold', 'fog'] as const).map((f, r) => (
          <div key={f}>
            <p className="mb-1.5 text-[12px] font-medium text-coal-2">{t(`how.${f}`)}</p>
            <div className="flex h-7 gap-[2px]">
              {PATTERN[f].map((lv, i) => (
                <motion.span key={i} className={cx('flex-1 rounded-[3px]', RISK_BG[lv])} initial={{ scaleY: 0.15, opacity: 0.2 }} animate={{ scaleY: 1, opacity: 1 }}
                  transition={{ duration: 0.5, delay: 0.1 + r * 0.08 + i * 0.035 }} />
              ))}
            </div>
          </div>
        ))}
        <div className="flex justify-between pt-1 text-[11px] text-stone tabular-nums"><span>{t('how.now')}</span><span>+24 h</span><span>+48 h</span><span>+72 h</span></div>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5 px-1">
        {(['safe', 'caution', 'high', 'danger'] as Risk[]).map((l) => <RiskPill key={l} level={l} />)}
      </div>
    </div>
  )
}

/* ---------- brand and controls ---------- */

export function Wordmark({ light }: { light?: boolean }) {
  const { t } = useTranslation()
  return (
    <span className={cx('inline-flex items-center gap-2 text-[19px] font-semibold tracking-[-0.03em]', light ? 'text-cream' : 'text-coal')}>
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <circle cx="12" cy="12" r="11" fill="currentColor" />
        <path d="M6 15.5 L10 11.5 L13 14 L18 8.5" fill="none" stroke={light ? '#0e0f11' : '#f4f2ee'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="18" cy="8.5" r="2" fill="#ff5a1f" />
      </svg>
      {t('appName')}
    </span>
  )
}

export function LangPills({ dark }: { dark?: boolean }) {
  const { t, i18n } = useTranslation()
  const id = useId() // each switch animates its own highlight
  return (
    <div role="radiogroup" aria-label={t('language')} className={cx('inline-flex rounded-full p-1', dark ? 'bg-white/10' : 'bg-coal/5')}>
      {LANGS.map((l) => {
        const on = i18n.language === l.code
        return (
          <button key={l.code} type="button" role="radio" aria-checked={on} lang={l.html} onClick={() => i18n.changeLanguage(l.code)}
            className={cx('relative h-8 rounded-full px-3 text-[13px] font-medium transition-colors duration-200',
              on ? (dark ? 'text-coal' : 'text-cream') : dark ? 'text-cream/70 hover:text-cream' : 'text-coal-2 hover:text-coal')}>
            {on && <motion.span layoutId={`lang-${id}`} className={cx('absolute inset-0 rounded-full', dark ? 'bg-cream' : 'bg-coal')} transition={{ type: 'spring', bounce: 0, duration: 0.4 }} />}
            <span className="relative">{l.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function PillLink({ to, children, variant = 'dark', className }: { to: string; children: React.ReactNode; variant?: 'dark' | 'light' | 'ghost'; className?: string }) {
  return (
    <Link to={to} className={cx(
      'group inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-medium transition-[background-color,box-shadow,transform] duration-300 active:scale-[.98]',
      variant === 'dark' && 'bg-coal text-cream shadow-[0_1px_0_rgb(255_255_255/.15)_inset,0_8px_24px_-8px_rgb(14_15_17/.5)] hover:bg-coal-2',
      variant === 'light' && 'bg-cream text-coal hover:bg-white',
      variant === 'ghost' && 'bg-white/70 text-coal ring-1 ring-coal/10 backdrop-blur hover:bg-white',
      className)}>
      {children}
      {variant !== 'ghost' && <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden />}
    </Link>
  )
}

export function Phone({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cx('rounded-[48px] bg-coal p-2.5 shadow-[0_40px_80px_-30px_rgb(14_15_17/.55),0_0_0_1px_rgb(255_255_255/.08)_inset]', className)}>
      <div className="relative overflow-hidden rounded-[40px] bg-cream">
        <div className="absolute top-2.5 left-1/2 z-10 h-6 w-24 -translate-x-1/2 rounded-full bg-coal" />
        <div className="pt-12">{children}</div>
      </div>
    </div>
  )
}

