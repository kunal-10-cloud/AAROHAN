import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en.json'
import hi from './hi.json'
import hinglish from './hinglish.json'

export const LANGS = [
  { code: 'hi', label: 'हिन्दी', html: 'hi' },
  { code: 'en', label: 'English', html: 'en' },
  { code: 'hinglish', label: 'Hinglish', html: 'hi-Latn' },
] as const

const KEY = 'aarohan.lang'
const saved = localStorage.getItem(KEY)
const setHtmlLang = (lng: string) => {
  document.documentElement.lang = LANGS.find((l) => l.code === lng)?.html ?? 'en'
}

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, hi: { translation: hi }, hinglish: { translation: hinglish } },
  lng: saved ?? 'hi',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})
setHtmlLang(i18n.language)
i18n.on('languageChanged', (lng) => {
  localStorage.setItem(KEY, lng)
  setHtmlLang(lng)
})

export default i18n
