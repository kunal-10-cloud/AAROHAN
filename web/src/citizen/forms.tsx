import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { AGE_BANDS, CONDITIONS, DISTRICTS, HEATING, RELATIONS, STATES, btnGhost, btnPrimary, input, type Heating, type Household, type MemberInput } from './data'

type HouseholdFields = { name: string; districtId: string; heating: Heating; lat?: number; lon?: number }

export function HouseholdForm({ initial, submitLabel, busy, onSubmit }: {
  initial?: Household; submitLabel: string; busy?: boolean; onSubmit: (v: HouseholdFields) => void
}) {
  const { t } = useTranslation('citizen')
  const [v, setV] = useState<HouseholdFields>({ name: initial?.name ?? '', districtId: initial?.districtId ?? '', heating: initial?.heating ?? 'none', lat: initial?.lat, lon: initial?.lon })
  const submit = (e: FormEvent) => { e.preventDefault(); onSubmit(v) }
  // Rounded to ~1 km before it leaves the browser; only used for hospital catchment counts.
  const locate = () => navigator.geolocation?.getCurrentPosition((p) =>
    setV((x) => ({ ...x, lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 })))
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block font-medium">{t('household.name')}
        <input className={input} maxLength={60} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      </label>
      <label className="block font-medium">{t('household.district')}
        <select required className={input} value={v.districtId}
          onChange={(e) => setV({ ...v, districtId: e.target.value, lat: undefined, lon: undefined })}>  {/* a GPS point belongs to the old home */}
          <option value="" disabled>—</option>
          {STATES.map((s) => (
            <optgroup key={s.stateId} label={s.name}>
              {DISTRICTS.filter((d) => d.stateId === s.stateId).map((d) => <option key={d.districtId} value={d.districtId}>{d.name}</option>)}
            </optgroup>
          ))}
        </select>
        <span className="mt-1 block text-sm font-normal text-stone-600">{t('household.districtHelp')}</span>
      </label>
      <div>
        <button type="button" className={btnGhost} onClick={locate}>{v.lat != null ? t('household.locationSet') : t('household.useLocation')}</button>
        <p className="mt-1 text-sm text-stone-600">{t('household.locationHelp')}</p>
      </div>
      <fieldset>
        <legend className="font-medium">{t('household.heating')}</legend>
        <p className="text-sm text-stone-600">{t('household.heatingHelp')}</p>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {HEATING.map((h) => (
            <label key={h} className={`flex min-h-11 items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 has-[:checked]:border-amber-700 has-[:checked]:bg-amber-100 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-amber-600`}>
              <input type="radio" name="heating" value={h} checked={v.heating === h} onChange={() => setV({ ...v, heating: h })} className="size-5 accent-amber-700" />
              {t(`heating.${h}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <button className={`${btnPrimary} w-full`} disabled={busy}>{submitLabel}</button>
    </form>
  )
}

const EMPTY: MemberInput = { nickname: '', relation: 'self', ageBand: '18-59', conditions: [] }

export function MemberForm({ initial, blank = EMPTY, submitLabel, busy, onSubmit, onCancel }: {
  initial?: MemberInput; blank?: MemberInput; submitLabel: string; busy?: boolean; onSubmit: (v: MemberInput) => void; onCancel?: () => void
}) {
  const { t } = useTranslation('citizen')
  const [v, setV] = useState<MemberInput>(initial ?? blank)
  const conds = CONDITIONS.filter((c) => c !== 'pregnant' || v.ageBand === '18-59')
  const toggle = (c: string) => setV({ ...v, conditions: v.conditions.includes(c) ? v.conditions.filter((x) => x !== c) : [...v.conditions, c] })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    // Only the editable fields: an edited Member also carries memberId/linkedUserId, which the API rejects.
    onSubmit({ nickname: v.nickname.trim(), relation: v.relation, ageBand: v.ageBand, conditions: v.conditions.filter((c) => conds.includes(c)) })
    if (!initial) setV(blank)
  }
  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-amber-200 bg-white p-4">
      <label className="block font-medium">{t('member.nickname')}
        <input required minLength={1} maxLength={30} className={input} value={v.nickname} onChange={(e) => setV({ ...v, nickname: e.target.value })} aria-describedby="nick-hint" />
        <span id="nick-hint" className="text-sm font-normal text-stone-600">{t('member.nicknameHint')}</span>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block font-medium">{t('member.relation')}
          <select className={input} value={v.relation} onChange={(e) => setV({ ...v, relation: e.target.value })}>
            {(RELATIONS.includes(v.relation) ? RELATIONS : [v.relation, ...RELATIONS]).map((r) => <option key={r} value={r}>{t(`relation.${r}`, { defaultValue: r })}</option>)}
          </select>
        </label>
        <label className="block font-medium">{t('member.ageBand')}
          <select className={input} value={v.ageBand} onChange={(e) => setV({ ...v, ageBand: e.target.value })}>
            {AGE_BANDS.map((a) => <option key={a} value={a}>{t(`age.${a}`)}</option>)}
          </select>
        </label>
      </div>
      <p className="text-sm text-stone-600">{t('member.ageHelp')}</p>
      <fieldset>
        <legend className="font-medium">{t('member.conditions')}</legend>
        <p className="text-sm text-stone-600">{t('member.conditionsHelp')}</p>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {conds.map((c) => (
            <label key={c} className="flex min-h-11 items-center gap-2 rounded-lg border border-stone-300 px-3 has-[:checked]:border-amber-700 has-[:checked]:bg-amber-100 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-amber-600">
              <input type="checkbox" checked={v.conditions.includes(c)} onChange={() => toggle(c)} className="size-5 accent-amber-700" />
              {t(`condition.${c}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} disabled={busy}>{submitLabel}</button>
        {onCancel && <button type="button" className={btnGhost} onClick={onCancel}>{t('cancel')}</button>}
      </div>
    </form>
  )
}

export function Status({ q }: { q: { isPending: boolean; isError: boolean; refetch: () => unknown } }) {
  const { t } = useTranslation('citizen')
  if (q.isPending) return <p role="status">{t('loading')}</p>
  if (q.isError) return <p role="alert">{t('error')} <button className={btnGhost} onClick={() => q.refetch()}>{t('retry')}</button></p>
  return null
}

