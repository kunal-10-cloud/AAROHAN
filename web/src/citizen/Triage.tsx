import { useState, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { api } from '../shared/api'
import { ArrowLeft, ArrowRight, Bed, CalendarDays, CircleAlert, CupSoda, Info, Phone, TriangleAlert, Users, Wind, type LucideIcon } from 'lucide-react'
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
      <legend className="mb-2 text-[15px] font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-3">
        {options.map(([v, label]) => (
          <label key={v} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[15px] hover:bg-[var(--surface-muted)] has-[:checked]:border-[var(--accent)] has-[:checked]:bg-[var(--accent-subtle)] has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-[var(--accent)]">
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} className="size-5 accent-amber-700" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** One section: icon tile and title on the left, its questions on the right (stacks on phones). */
function Row({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className="grid gap-4 border-b border-[var(--border)] py-5 first:pt-1 last:border-b-0 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-8">
      <div className="flex items-center gap-4 md:self-start">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-[var(--radius-control)] bg-[var(--accent-subtle)] text-[var(--accent-strong)]"><Icon size={22} /></span>
        <h2 className="text-[17px] font-semibold">{title}</h2>
      </div>
      <div className="grid min-w-0 gap-5">{children}</div>
    </div>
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
    <section className="grid gap-5">
      <Link to="/citizen" className={`${btnGhost} justify-self-start`}><ArrowLeft size={16} aria-hidden />{t('back')}</Link>
      <header className="flex items-center gap-4">
        <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-[14px] bg-[var(--accent-subtle)] text-[var(--accent-strong)]"><Users size={30} /></span>
        <div className="min-w-0">
          <div className="flex items-center gap-2"><h1 className="text-2xl font-bold sm:text-3xl">{member ? t('triage.titleFor', { name: member.nickname }) : t('triage.title')}</h1><PageAbout /></div>
          <p className="mt-1 text-[var(--text-secondary)]">{t('triage.sub')}</p>
        </div>
      </header>
      <p role="note" className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 font-medium text-red-800"><CircleAlert size={22} aria-hidden className="mt-px shrink-0" />{t('triage.disclaimer')}</p>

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
        <form onSubmit={submit} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 pt-4 pb-5 md:px-6">
          <Row icon={Info} title={t('triage.section.basic')}>
            <fieldset>
              <legend className="mb-2 text-[15px] font-medium">{t('triage.q.age')}</legend>
              <div className="grid max-w-md grid-cols-2 gap-3">
                <label className="grid gap-1 text-sm text-[var(--text-secondary)]">{t('triage.years')}
                  <select className={input} required value={f.years} onChange={(e) => set('years')(e.target.value)}>
                    <option value="" disabled>{t('triage.years')}</option>
                    {Array.from({ length: 13 }, (_, i) => <option key={i} value={i}>{i}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-sm text-[var(--text-secondary)]">{t('triage.months')}
                  <select className={input} value={f.months} onChange={(e) => set('months')(e.target.value)}>
                    {Array.from({ length: 12 }, (_, i) => <option key={i} value={i}>{i}</option>)}
                  </select>
                </label>
              </div>
            </fieldset>
          </Row>
          <Row icon={CalendarDays} title={t('triage.section.duration')}>
            <div className="grid gap-5 lg:grid-cols-2">
              <label className="grid content-start gap-2 text-[15px] font-medium">{t('triage.q.fever')}
                <input className={input} type="number" inputMode="numeric" min={0} max={30} value={f.feverDays} onChange={(e) => set('feverDays')(e.target.value)} />
              </label>
              <label className="grid content-start gap-2 text-[15px] font-medium">{t('triage.q.breathing')}
                <input className={input} type="number" inputMode="numeric" min={5} max={150} value={f.bpm} onChange={(e) => set('bpm')(e.target.value)} />
                <span className="text-sm font-normal text-[var(--text-secondary)]">{t('triage.q.breathingHint')}</span>
              </label>
            </div>
          </Row>
          <Row icon={Wind} title={t('triage.section.breathing')}>
            <Choice name="chest" legend={t('triage.q.chest')} value={f.chest} onChange={set('chest')}
              options={[['yes', t('triage.yes')], ['no', t('triage.no')]]} />
          </Row>
          <Row icon={CupSoda} title={t('triage.section.drinking')}>
            <Choice name="drinking" legend={t('triage.q.drinking')} value={f.drinking} onChange={set('drinking')}
              options={(['normal', 'less', 'unable'] as const).map((v) => [v, t(`triage.drinking.${v}`)])} />
          </Row>
          <Row icon={Bed} title={t('triage.section.activity')}>
            <Choice name="alertness" legend={t('triage.q.alertness')} value={f.alertness} onChange={set('alertness')}
              options={(['alert', 'sleepy', 'unresponsive'] as const).map((v) => [v, t(`triage.alertness.${v}`)])} />
          </Row>
          <Row icon={TriangleAlert} title={t('triage.section.other')}>
            <Choice name="rash" legend={t('triage.q.rash')} value={f.rash} onChange={set('rash')}
              options={(['none', 'blanching', 'nonBlanching'] as const).map((v) => [v, t(`triage.rash.${v}`)])} />
            <label className="grid max-w-md gap-2 text-[15px] font-medium">{t('triage.q.spo2')}
              <input className={input} type="number" inputMode="numeric" min={50} max={100} placeholder="98" value={f.spo2} onChange={(e) => set('spo2')(e.target.value)} />
            </label>
          </Row>
          <div className="pt-5">
            <button type="submit" className={`${btnPrimary} min-h-12 w-full text-[16px]`} disabled={!ready || check.isPending}>{t('triage.check')}<ArrowRight size={18} aria-hidden /></button>
            {check.isError && <p role="alert" className="mt-3 text-red-800">{t('error')}</p>}
          </div>
        </form>
      )}
    </section>
  )
}
