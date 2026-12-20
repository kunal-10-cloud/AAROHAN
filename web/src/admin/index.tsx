import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import './i18n'
import { api } from '../shared/api'
import { AREA_OF, ROLES, getSession, saveSession, type Role } from '../shared/auth'
import districtsFile from '../../../contracts/districts.json'

type NewHospital = { name: string; districtId: string; lat: number; lon: number }
type Account = {
  userId: string; name: string; role: Role; scopeId: string; status: 'new' | 'pending' | 'approved' | 'rejected'
  createdAt?: string; reason?: string; newHospital?: NewHospital
}
const NOT_LISTED = '__new'

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber-600'
const btn = `inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-semibold ${focus} disabled:opacity-60`
const field = `mt-1 block w-full min-h-11 rounded-lg border border-stone-300 bg-white px-3 ${focus}`
const { states: STATES, districts: DISTRICTS } = districtsFile
const isHospitalRole = (r: Role) => r === 'hospital_staff' || r === 'hospital_admin' || r === 'ambulance_crew'

/** Locally (and on AWS until Cognito returns) a fresh user gets a dev token before calling the API. */
async function ensureSession() {
  if (getSession()) return
  const sub = `dev-${crypto.randomUUID().slice(0, 8)}`
  saveSession((await api<{ token: string }>(`/dev/login?${new URLSearchParams({ role: 'citizen', sub, status: 'new' })}`)).token)
}

function DistrictSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <select id={id} required value={value} onChange={(e) => onChange(e.target.value)} className={field}>
      <option value="" disabled>—</option>
      {STATES.map((s) => (
        <optgroup key={s.stateId} label={s.name}>
          {DISTRICTS.filter((d) => d.stateId === s.stateId).map((d) => <option key={d.districtId} value={d.districtId}>{d.name}</option>)}
        </optgroup>
      ))}
    </select>
  )
}

/** Where the user works: state, district, or district then hospital, depending on the role. Sets scopeId. */
function ScopePicker({ role, scopeId, onChange, newHospital, onNewHospital }: {
  role: Role; scopeId: string; onChange: (v: string) => void; newHospital: NewHospital | null; onNewHospital: (h: NewHospital | null) => void
}) {
  const { t } = useTranslation('admin')
  const [district, setDistrict] = useState('')
  const hq = useQuery({
    queryKey: ['signup-hospitals', district],
    enabled: isHospitalRole(role) && !!district,
    queryFn: async () => { await ensureSession(); return api<{ hospitals: { hospitalId: string; name: string }[] }>(`/hospitals?districtId=${district}`) },
  })
  if (role === 'citizen') return null
  if (role === 'health_authority') {
    return (
      <div>
        <label htmlFor="su-state" className="font-medium">{t('state')}</label>
        <select id="su-state" required value={scopeId} onChange={(e) => onChange(e.target.value)} className={field}>
          <option value="" disabled>—</option>
          {STATES.map((s) => <option key={s.stateId} value={s.stateId}>{s.name}</option>)}
        </select>
      </div>
    )
  }
  const hospitals = hq.data?.hospitals ?? []
  return (
    <>
      <div>
        <label htmlFor="su-district" className="font-medium">{t('district')}</label>
        <DistrictSelect id="su-district" value={role === 'district_officer' ? scopeId : district}
          onChange={(d) => { if (role === 'district_officer') onChange(d); else { setDistrict(d); onChange(''); onNewHospital(null) } }} />
      </div>
      {isHospitalRole(role) && district && (
        <div>
          <label htmlFor="su-hospital" className="font-medium">{t('hospital')}</label>
          {hq.isLoading && <p role="status" className="mt-1">{t('loading')}</p>}
          {hq.isError && <p role="alert" className="mt-1 text-red-700">{t('error')}</p>}
          {hq.isSuccess && (hospitals.length || role === 'hospital_admin'
            ? (
              <select id="su-hospital" required value={newHospital ? NOT_LISTED : scopeId} className={field} onChange={(e) => {
                const v = e.target.value
                const centre = DISTRICTS.find((d) => d.districtId === district)
                onChange(v === NOT_LISTED ? '' : v)
                onNewHospital(v === NOT_LISTED && centre ? { name: '', districtId: district, lat: centre.lat, lon: centre.lon } : null)
              }}>
                <option value="" disabled>—</option>
                {hospitals.map((h) => <option key={h.hospitalId} value={h.hospitalId}>{h.name}</option>)}
                {role === 'hospital_admin' && <option value={NOT_LISTED}>{t('notListed')}</option>}
              </select>
            )
            : <p className="mt-1 text-stone-700">{t('noHospitals')}</p>)}
        </div>
      )}
      {newHospital && <NewHospitalFields value={newHospital} onChange={onNewHospital} />}
    </>
  )
}

/** A hospital we do not list yet. Location: the phone's GPS if given, else the district centre (editable later). */
function NewHospitalFields({ value, onChange }: { value: NewHospital; onChange: (h: NewHospital) => void }) {
  const { t } = useTranslation('admin')
  const [gps, setGps] = useState<'idle' | 'set' | 'failed'>('idle')
  const locate = () => navigator.geolocation?.getCurrentPosition(
    (p) => { onChange({ ...value, lat: Math.round(p.coords.latitude * 1e4) / 1e4, lon: Math.round(p.coords.longitude * 1e4) / 1e4 }); setGps('set') },
    () => setGps('failed'))
  return (
    <fieldset className="space-y-3 rounded-xl border border-stone-300 p-3">
      <legend className="px-1 font-medium">{t('newHospital')}</legend>
      <div>
        <label htmlFor="su-hname" className="font-medium">{t('newHospitalName')}</label>
        <input id="su-hname" required minLength={3} maxLength={120} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} className={field} />
      </div>
      <button type="button" onClick={locate} className={`${btn} w-full border-2 border-amber-700 text-amber-900`}>{gps === 'set' ? t('locationSet') : t('useLocation')}</button>
      <p className="text-sm text-stone-600" role={gps === 'failed' ? 'alert' : undefined}>{gps === 'failed' ? t('locationFailed') : t('locationHelp')}</p>
    </fieldset>
  )
}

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
            <p>{tc(`roles.${a.role}`)} · {a.newHospital ? t('newHospitalScope', { name: a.newHospital.name, district: a.newHospital.districtId }) : t('scope', { scope: a.scopeId })}</p>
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
  const [newHospital, setNewHospital] = useState<NewHospital | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [result, setResult] = useState<Account | null>(null)
  const navigate = useNavigate()
  // Returning to /signup: show where an earlier sign-up from this browser stands.
  const me = useQuery({ queryKey: ['me'], enabled: !!getSession(), retry: false, queryFn: () => api<Account>('/me') })
  const shown = result ?? me.data ?? null
  const ready = role === 'citizen' || !!scopeId || (newHospital?.name.trim().length ?? 0) >= 3

  async function checkAgain() {
    setResult((await me.refetch()).data ?? result)
  }
  async function continueAs(a: Account) {
    // shortcut: demo sign-in (D-49) mints a token for the approved role; with Cognito the role comes from the user pool.
    const q = new URLSearchParams({ role: a.role, scopeId: a.scopeId, sub: getSession()?.sub ?? a.userId })
    saveSession((await api<{ token: string }>(`/dev/login?${q}`)).token)
    navigate(`/${AREA_OF[a.role]}`, { replace: true })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(false)
    try {
      await ensureSession()
      const body = newHospital ? { role, scopeId: '', name, newHospital: { ...newHospital, name: newHospital.name.trim() } } : { role, scopeId, name }
      setResult(await api<Account>('/accounts/signup', { method: 'POST', body: JSON.stringify(body) }))
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  if (shown) {
    return (
      <section className="mx-auto max-w-sm space-y-4 rounded-2xl border border-amber-200 bg-white p-6" aria-live="polite">
        <p className="text-lg">{t(shown.status === 'pending' ? 'pending' : shown.status === 'rejected' ? 'rejectedMsg' : 'welcome')}</p>
        {shown.status === 'rejected' && shown.reason && <p className="text-stone-700">{shown.reason}</p>}
        <p className="rounded-xl bg-amber-50 p-3">{t('yourCode')} <strong className="font-mono text-lg">{shown.userId}</strong><br /><span className="text-sm text-stone-700">{t('yourCodeHelp')}</span></p>
        {shown.status === 'pending' && (
          <button type="button" onClick={checkAgain} disabled={me.isFetching} className={`${btn} w-full border-2 border-amber-700 text-amber-900`}>{t('checkApproval')}</button>
        )}
        {shown.status === 'approved' && (
          <button type="button" onClick={() => continueAs(shown)} className={`${btn} w-full bg-amber-700 text-white`}>{t('continue')}</button>
        )}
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
        <select id="su-role" value={role} onChange={(e) => { setRole(e.target.value as Role); setScopeId(''); setNewHospital(null) }} className={field}>
          {ROLES.filter((r) => r !== 'super_admin').map((r) => <option key={r} value={r}>{tc(`roles.${r}`)}</option>)}
        </select>
      </div>
      <ScopePicker key={role} role={role} scopeId={scopeId} onChange={setScopeId} newHospital={newHospital} onNewHospital={setNewHospital} />
      {error && <p role="alert" className="text-red-700">{t('signupFailed')}</p>}
      <button type="submit" disabled={busy || !ready} className={`${btn} w-full bg-amber-700 text-white hover:bg-amber-800`}>{busy ? t('submitting') : t('submit')}</button>
    </form>
  )
}

export default Approvals
