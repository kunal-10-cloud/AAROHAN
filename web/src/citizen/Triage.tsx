import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { api } from '../shared/api'
import { Phone } from 'lucide-react'
import { btn, btnGhost, btnPrimary, input, useRisk, type Household } from './data'
import { AutoSosCountdown } from './autoSos'
import { sosMode } from './autoSosRule'
import PageAbout from '../shared/PageAbout'

type Answers = {
  ageMonths: number; feverDays: number; breathsPerMinute?: number; chestIndrawing: boolean
  drinking: 'normal' | 'less' | 'unable'; alertness: 'alert' | 'sleepy' | 'unresponsive'
  rash: 'none' | 'blanching' | 'nonBlanching'; spo2?: number
}
type Result = { urgency: 'go_now' | 'see_doctor_24h' | 'home_care'; reasons: string[]; source: string }

const STYLE: Record<Result['urgency'], string> = {
  go_now: 'bg-red-700 text-white',
  see_doctor_24h: 'bg-orange-200 text-orange-950',
  home_care: 'bg-green-100 text-green-900',
}

function Choice<T extends string>({ name, legend, value, options, onChange }:
  { name: string; legend: string; value: T | ''; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="font-medium">{legend}</legend>
      <div className="mt-1 grid gap-2">
        {options.map(([v, label]) => (
          <label key={v} className="flex min-h-11 items-center gap-2 rounded-lg border border-stone-300 px-3 has-[:checked]:border-amber-700 has-[:checked]:bg-amber-50 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-amber-600">
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} className="size-5 accent-amber-700" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const num = (s: string) => (s.trim() === '' ? undefined : Number(s))

export default function Triage({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const { memberId } = useParams()
  const member = household.members.find((m) => m.memberId === memberId)
  const risk = useRisk(household.householdId).data?.members.find((m) => m.memberId === memberId)
  const [f, setF] = useState({ years: '', months: '0', feverDays: '0', bpm: '', spo2: '', chest: '', drinking: '', alertness: '', rash: '' })
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const check = useMutation({
    mutationFn: (a: Answers) => api<Result>('/triage', { method: 'POST', body: JSON.stringify(a) }),
  })
  const ageMonths = Number(f.years) * 12 + Number(f.months)
  const ready = f.years !== '' && ageMonths <= 155 && f.chest && f.drinking && f.alertness && f.rash
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready) return
    check.mutate({
      ageMonths, feverDays: Number(f.feverDays), breathsPerMinute: num(f.bpm), spo2: num(f.spo2),
      chestIndrawing: f.chest === 'yes', drinking: f.drinking as Answers['drinking'],
      alertness: f.alertness as Answers['alertness'], rash: f.rash as Answers['rash'],
    })
  }
  const r = check.data
  const sosLink = `/citizen/sos?type=childUnwell${memberId ? `&member=${memberId}` : ''}`
  const mode = r ? sosMode({ urgency: r.urgency, hasMember: !!member, ageBand: member?.ageBand, ageMonths,
    conditions: member?.conditions, riskLevel: risk?.now.level }) : 'none'
  return (
    <section className="space-y-4">
      <Link to="/citizen" className={btnGhost}>← {t('back')}</Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 className="text-2xl font-bold">{member ? t('triage.titleFor', { name: member.nickname }) : t('triage.title')}</h1><PageAbout /></div>
      <p role="note" className="rounded-xl border-2 border-red-700 bg-red-50 p-3 font-medium text-red-900">{t('triage.disclaimer')}</p>

      {r ? (
        <div className="space-y-3">
          <p role="status" aria-live="assertive" className={`rounded-xl p-4 text-xl font-bold ${STYLE[r.urgency]}`}>{t(`triage.urgency.${r.urgency}`)}</p>
          <p>{t(`triage.advice.${r.urgency}`)}</p>
          {mode === 'auto' && member && <AutoSosCountdown household={household} memberId={member.memberId} type="childUnwell" name={member.nickname} />}
          {r.urgency === 'go_now' && (
            <div className="space-y-2">
              {mode === 'manual' && <Link to={sosLink} className={`${btn} min-h-16 w-full bg-red-700 text-xl text-white hover:bg-red-800`}>{t('triage.sos')}</Link>}
              <div className="flex gap-2">
                <a href="tel:112" className={`${btn} flex-1 bg-red-700 text-white`}><Phone size={18} aria-hidden />112</a>
                <a href="tel:108" className={`${btn} flex-1 bg-red-700 text-white`}><Phone size={18} aria-hidden />108</a>
              </div>
            </div>
          )}
          {r.reasons.length > 0 && (
            <>
              <h2 className="font-semibold">{t('triage.why')}</h2>
              <ul className="list-disc space-y-1 pl-5">{r.reasons.map((c) => <li key={c}>{t(`triage.reason.${c}`, { defaultValue: c })}</li>)}</ul>
            </>
          )}
          {r.urgency !== 'home_care' && <Link to="/citizen/help" className={`${btnGhost} w-full`}>{t('triage.findHospital')}</Link>}
          <p className="text-xs text-stone-600">{t('triage.source', { source: r.source })}</p>
          <button className={`${btnGhost} w-full`} onClick={() => check.reset()}>{t('triage.again')}</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-amber-200 bg-white p-4">
          <fieldset>
            <legend className="font-medium">{t('triage.q.age')}</legend>
            <div className="flex gap-2">
              <label className="flex-1">{t('triage.years')}
                <input className={input} type="number" inputMode="numeric" min={0} max={12} required value={f.years} onChange={(e) => set('years')(e.target.value)} />
              </label>
              <label className="flex-1">{t('triage.months')}
                <input className={input} type="number" inputMode="numeric" min={0} max={11} value={f.months} onChange={(e) => set('months')(e.target.value)} />
              </label>
            </div>
          </fieldset>
          <label className="block font-medium">{t('triage.q.fever')}
            <input className={input} type="number" inputMode="numeric" min={0} max={30} value={f.feverDays} onChange={(e) => set('feverDays')(e.target.value)} />
          </label>
          <label className="block font-medium">{t('triage.q.breathing')}
            <span className="block text-sm font-normal text-stone-600">{t('triage.q.breathingHint')}</span>
            <input className={input} type="number" inputMode="numeric" min={5} max={150} value={f.bpm} onChange={(e) => set('bpm')(e.target.value)} />
          </label>
          <Choice name="chest" legend={t('triage.q.chest')} value={f.chest} onChange={set('chest')}
            options={[['yes', t('triage.yes')], ['no', t('triage.no')]]} />
          <Choice name="drinking" legend={t('triage.q.drinking')} value={f.drinking} onChange={set('drinking')}
            options={(['normal', 'less', 'unable'] as const).map((v) => [v, t(`triage.drinking.${v}`)])} />
          <Choice name="alertness" legend={t('triage.q.alertness')} value={f.alertness} onChange={set('alertness')}
            options={(['alert', 'sleepy', 'unresponsive'] as const).map((v) => [v, t(`triage.alertness.${v}`)])} />
          <Choice name="rash" legend={t('triage.q.rash')} value={f.rash} onChange={set('rash')}
            options={(['none', 'blanching', 'nonBlanching'] as const).map((v) => [v, t(`triage.rash.${v}`)])} />
          <label className="block font-medium">{t('triage.q.spo2')}
            <input className={input} type="number" inputMode="numeric" min={50} max={100} value={f.spo2} onChange={(e) => set('spo2')(e.target.value)} />
          </label>
          <button type="submit" className={`${btnPrimary} w-full`} disabled={!ready || check.isPending}>{t('triage.check')}</button>
          {check.isError && <p role="alert" className="text-red-800">{t('error')}</p>}
        </form>
      )}
    </section>
  )
}
