import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import { AREA_OF, ROLES, saveSession, type Role } from './auth'

const field = 'mt-1 block w-full min-h-11 rounded-lg border border-stone-300 bg-white px-3 focus-visible:outline-3 focus-visible:outline-amber-600'

export default function Login() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [role, setRole] = useState<Role>('citizen')
  const [scopeId, setScopeId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(false)
    try {
      const q = new URLSearchParams({ role, scopeId, sub: `dev-${role}` })
      const { token } = await api<{ token: string }>(`/dev/login?${q}`)
      const s = saveSession(token)
      navigate(`/${AREA_OF[s.role]}`, { replace: true })
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-4 rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-stone-900">{t('devLogin')}</h1>
      <div>
        <label htmlFor="role" className="font-medium">{t('role')}</label>
        <select id="role" value={role} onChange={(e) => setRole(e.target.value as Role)} className={field}>
          {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="scope" className="font-medium">{t('scopeId')}</label>
        <input id="scope" value={scopeId} onChange={(e) => setScopeId(e.target.value)} aria-describedby="scope-hint" className={field} />
        <p id="scope-hint" className="mt-1 text-sm text-stone-600">{t('scopeHint')}</p>
      </div>
      {error && <p role="alert" className="text-red-700">{t('loginFailed')}</p>}
      <button
        type="submit"
        disabled={busy}
        className="min-h-11 w-full rounded-lg bg-amber-700 px-4 font-semibold text-white hover:bg-amber-800 disabled:opacity-60 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
      >
        {busy ? t('signingIn') : t('signIn')}
      </button>
      <Link to="/signup" className="block text-center text-amber-900 underline">{t('signUpLink')}</Link>
    </form>
  )
}
