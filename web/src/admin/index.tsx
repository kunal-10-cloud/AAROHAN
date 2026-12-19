import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import './i18n'
import { api } from '../shared/api'
import { AREA_OF, ROLES, getSession, saveSession, type Role } from '../shared/auth'

type Account = { userId: string; name: string; role: Role; scopeId: string; status: 'new' | 'pending' | 'approved' | 'rejected'; createdAt?: string }

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber-600'
const btn = `inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-semibold ${focus} disabled:opacity-60`
const field = `mt-1 block w-full min-h-11 rounded-lg border border-stone-300 bg-white px-3 ${focus}`

/** Approval queue. The API returns only the sign-ups this user may decide (super-admin: all; hospital admin: own staff). */
export function Approvals() {
  const { t, i18n } = useTranslation('admin')
  const { t: tc } = useTranslation()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['pending'], queryFn: () => api<{ items: Account[] }>('/accounts/pending') })
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [done, setDone] = useState('')
  const decide = useMutation({
    mutationFn: ({ a, verb }: { a: Account; verb: 'approve' | 'reject' }) =>
      api<Account>(`/accounts/${a.userId}/${verb}`, verb === 'reject' && reasons[a.userId] ? { method: 'POST', body: JSON.stringify({ reason: reasons[a.userId] }) } : { method: 'POST' }),
    onSuccess: (a) => {
      setDone(t('done', { name: a.name, status: t(a.status) }))
      qc.invalidateQueries({ queryKey: ['pending'] })
    },
  })
  const lng = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">{t('approvals')}</h1>
      <p role="status">{done}</p>
      {q.isLoading && <p role="status">{t('loading')}</p>}
      {q.isError && <p role="alert" className="text-red-800">{t('error')}</p>}
      {decide.isError && <p role="alert" className="text-red-800">{t('failed')}</p>}
      {q.data?.items.length === 0 && <p>{t('none')}</p>}
      <ul className="space-y-3">
        {q.data?.items.map((a) => (
          <li key={a.userId} className="rounded-2xl border border-stone-200 bg-white p-4">
            <p className="text-lg font-semibold">{a.name}</p>
            <p>{tc(`roles.${a.role}`)} · {t('scope', { scope: a.scopeId })}</p>
            {a.createdAt && <p className="text-sm text-stone-600">{t('since', { time: new Date(a.createdAt).toLocaleString(lng, { dateStyle: 'medium', timeStyle: 'short' }) })}</p>}
            <label htmlFor={`r-${a.userId}`} className="mt-2 block text-sm font-medium">{t('reason', { name: a.name })}</label>
            <input id={`r-${a.userId}`} maxLength={500} value={reasons[a.userId] ?? ''} className={field}
              onChange={(e) => setReasons({ ...reasons, [a.userId]: e.target.value })} />
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ a, verb: 'approve' })} className={`${btn} bg-amber-700 text-white hover:bg-amber-800`}>{t('approve')}</button>
              <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ a, verb: 'reject' })} className={`${btn} border border-stone-400 text-stone-800`}>{t('reject')}</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Sign-up form. Locally it first gets a dev token for a fresh user; on AWS the Cognito session is already there. */
export function Signup() {
  const { t } = useTranslation('admin')
  const { t: tc } = useTranslation()
  const [role, setRole] = useState<Role>('hospital_staff')
  const [scopeId, setScopeId] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [result, setResult] = useState<Account | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(false)
    try {
      if (!getSession()) {
        const sub = `dev-${crypto.randomUUID().slice(0, 8)}`
        saveSession((await api<{ token: string }>(`/dev/login?${new URLSearchParams({ role: 'citizen', sub, status: 'new' })}`)).token)
      }
      setResult(await api<Account>('/accounts/signup', { method: 'POST', body: JSON.stringify({ role, scopeId, name }) }))
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  if (result) {
    return (
      <section className="mx-auto max-w-sm space-y-4 rounded-2xl border border-amber-200 bg-white p-6" aria-live="polite">
        <p className="text-lg">{result.status === 'pending' ? t('pending') : t('welcome')}</p>
        {result.status !== 'pending' && <Link to={`/${AREA_OF[result.role]}`} className={`${btn} bg-amber-700 text-white`}>{t('continue')}</Link>}
      </section>
    )
  }
  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-4 rounded-2xl border border-amber-200 bg-white p-6">
      <h1 className="text-2xl font-bold">{t('signUp')}</h1>
      <div>
        <label htmlFor="su-name" className="font-medium">{t('name')}</label>
        <input id="su-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={field} />
      </div>
      <div>
        <label htmlFor="su-role" className="font-medium">{t('role')}</label>
        <select id="su-role" value={role} onChange={(e) => setRole(e.target.value as Role)} className={field}>
          {ROLES.filter((r) => r !== 'super_admin').map((r) => <option key={r} value={r}>{tc(`roles.${r}`)}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="su-scope" className="font-medium">{t('scopeId')}</label>
        <input id="su-scope" value={scopeId} onChange={(e) => setScopeId(e.target.value.trim().toUpperCase())} aria-describedby="su-hint" className={field} />
        <p id="su-hint" className="mt-1 text-sm text-stone-600">{t('scopeHint')}</p>
      </div>
      {error && <p role="alert" className="text-red-700">{t('signupFailed')}</p>}
      <button type="submit" disabled={busy} className={`${btn} w-full bg-amber-700 text-white hover:bg-amber-800`}>{busy ? t('submitting') : t('submit')}</button>
    </form>
  )
}

export default Approvals
