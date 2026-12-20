import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Languages, LogOut, Moon, Sun } from 'lucide-react'
import { THEME_KEY } from '@/theme/kit'
import { LANGS } from '../shared/i18n'
import { clearSession } from '../shared/auth'

export default function Preferences() {
  const { t, i18n } = useTranslation('citizen')
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [theme, setTheme] = useState(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'))
  const pickTheme = (next: 'light' | 'dark') => { document.documentElement.dataset.theme = next; localStorage.setItem(THEME_KEY, next); setTheme(next) }
  const signOut = () => { clearSession(); qc.clear(); navigate('/', { replace: true }) }
  return (
    <div className="hx-page" style={{ maxInlineSize: '40rem', marginInline: 0 }}>
      <header className="hx-head"><div><h1>{t('ub.prefs.title')}</h1><p>{t('ub.prefs.sub')}</p></div></header>
      <section className="hx-panel" aria-labelledby="pref-h">
        <header><h2 id="pref-h">{t('ub.prefs.display')}</h2></header>
        <div className="hx-pad hx-stack">
          <div className="hx-field">
            <label htmlFor="pref-lang"><Languages size={16} aria-hidden style={{ verticalAlign: -3, marginInlineEnd: 6 }} />{t('ub.prefs.language')}</label>
            <select id="pref-lang" className="hx-select" value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
              {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </div>
          <fieldset className="hx-field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend>{t('ub.prefs.theme')}</legend>
            <div className="hx-seg">
              {(['light', 'dark'] as const).map((v) => (
                <label key={v}>
                  <input type="radio" name="pref-theme" className="hx-sr" checked={theme === v} onChange={() => pickTheme(v)} />
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{v === 'light' ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}{t(`ub.prefs.${v}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </section>
      <section className="hx-panel" aria-labelledby="pref-acc">
        <header><h2 id="pref-acc">{t('ub.prefs.account')}</h2></header>
        <div className="hx-pad">
          <button type="button" className="hx-btn hx-btn--crit" onClick={signOut}><LogOut size={16} aria-hidden />{t('ub.prefs.signOut')}</button>
        </div>
      </section>
    </div>
  )
}
