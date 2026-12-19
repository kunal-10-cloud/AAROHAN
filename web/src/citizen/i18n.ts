import i18n from '../shared/i18n'
import type { TFunction } from 'i18next'
import en from './i18n/en.json'
import hi from './i18n/hi.json'
import hinglish from './i18n/hinglish.json'

for (const [lng, res] of Object.entries({ en, hi, hinglish })) i18n.addResourceBundle(lng, 'citizen', res, true, true)

/** Machine reason codes ("hazard:cold", "trait:cardiac_hypertension:cold") -> sentence; plain text passes through. */
export function reasonText(t: TFunction<'citizen'>, code: string): string {
  if (!/^[a-z]+:[a-z_:]+$/.test(code)) return code
  const [kind, a, b] = code.split(':')
  const fallback = kind === 'trait' && b
    ? t('reason.traitGeneric', { trait: a.split('_').map((c) => t(`condition.${c}`, { defaultValue: c })).join(', '), hazard: t(`hazard.${b}`, { defaultValue: b }) })
    : t('reason.hazardGeneric', { hazard: t(`hazard.${b ?? a}`, { defaultValue: b ?? a }) })
  return t(`reason.${code.replace(/:/g, '.')}`, { defaultValue: fallback })
}
