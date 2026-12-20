import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, Info, Minus, Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/arc/popover/popover'
import { motionTokens } from '@/components/arc/lib/motion-tokens'
import { s, icon } from '@/theme/kit'
import { CONDITIONS, type MedicalHistory, type Member } from './data'
import q from './Questionnaire.module.css'

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'unknown'] as const
const KEYS = ['age', 'height', 'weight', 'bloodGroup', 'conditions', 'injury', 'medicines', 'allergies', 'smoker', 'outdoor', 'hospital'] as const
type Key = typeof KEYS[number]
const FLAG: Partial<Record<Key, keyof MedicalHistory>> = {
  injury: 'injuryHistory', medicines: 'regularMedicines', allergies: 'allergies',
  smoker: 'smokerAtHome', outdoor: 'outdoorWork', hospital: 'recentHospitalStay',
}

export type Answers = {
  age?: number; height?: number; weight?: number; bloodGroup?: string; conditions: string[]; none: boolean
  flags: Partial<Record<Key, boolean>>; notes: Partial<Record<Key, string>>
}

export const ageBandOf = (a: number) => (a < 5 ? '0-4' : a < 18 ? '5-17' : a < 60 ? '18-59' : a < 75 ? '60-74' : '75+')

/** Answers -> the conditions list and MedicalHistory the API stores (merged over what was there). */
export function toHistory(a: Answers, prev: MedicalHistory | undefined) {
  const notes = Object.fromEntries(Object.entries(a.notes).map(([k, v]) => [k, v?.trim()]).filter(([, v]) => v))
  const flags = Object.fromEntries(Object.entries(a.flags).filter(([, v]) => v !== undefined).map(([k, v]) => [FLAG[k as Key], v]))
  return {
    conditions: a.none ? [] : a.conditions,
    history: {
      ...prev, ...flags, answered: true, sources: [...new Set([...(prev?.sources ?? []), 'questions' as const])],
      ageYears: a.age, heightCm: a.height, weightKg: a.weight, bloodGroup: a.bloodGroup,
      notes: Object.keys(notes).length ? notes : undefined, updatedAt: new Date().toISOString(),
    } as MedicalHistory,
  }
}

function fromMember(m: Member): Answers {
  const h = m.history
  return {
    age: h?.ageYears, height: h?.heightCm, weight: h?.weightKg, bloodGroup: h?.bloodGroup,
    conditions: m.conditions, none: !!h?.answered && m.conditions.length === 0,
    flags: Object.fromEntries(Object.entries(FLAG).filter(([, f]) => h?.[f] !== undefined).map(([k, f]) => [k, h![f] as boolean])),
    notes: { ...h?.notes },
  }
}

/** Fitness-app style questionnaire: one question per screen, resumable, with a review screen before saving. */
export default function Questionnaire({ member, saving, error, onSave }: {
  member: Member; saving: boolean; error: boolean; onSave: (a: Answers) => Promise<unknown>
}) {
  const { t } = useTranslation('citizen')
  const reduced = useReducedMotion()
  const draftKey = `aarohan.q.${member.memberId}`
  const saved = (() => { try { return JSON.parse(localStorage.getItem(draftKey) ?? 'null') } catch { return null } })()
  const [a, setA] = useState<Answers>(saved?.a ?? fromMember(member))
  const [step, setStep] = useState<number>(saved?.step ?? (member.history?.answered ? KEYS.length : 0))
  const [dir, setDir] = useState(1)
  const [fromReview, setFromReview] = useState(false)
  const [unit, setUnit] = useState<'cm' | 'ft'>('cm')
  const head = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)

  useEffect(() => { localStorage.setItem(draftKey, JSON.stringify({ a, step })) }, [a, step, draftKey])
  useEffect(() => { if (first.current) { first.current = false; return } head.current?.focus() }, [step])

  const go = (n: number) => { setDir(n > step ? 1 : -1); setStep(n) }
  const next = () => { if (fromReview) { setFromReview(false); go(KEYS.length) } else go(step + 1) }
  const key = KEYS[step] as Key | undefined
  const flag = (k: Key, v: boolean) => setA((x) => ({ ...x, flags: { ...x.flags, [k]: v } }))
  const note = (k: Key, v: string) => setA((x) => ({ ...x, notes: { ...x.notes, [k]: v } }))
  const conds = CONDITIONS.filter((c) => c !== 'pregnant' || (a.age === undefined ? member.ageBand === '18-59' : a.age >= 12 && a.age < 60))

  const show = (k: Key): string => {
    const v = k === 'age' ? a.age : k === 'height' ? a.height : k === 'weight' ? a.weight : undefined
    if (k === 'age') return v === undefined ? t('q.skipped') : t('q.years', { n: v })
    if (k === 'height') return v === undefined ? t('q.skipped') : `${v} cm`
    if (k === 'weight') return v === undefined ? t('q.skipped') : `${v} kg`
    if (k === 'bloodGroup') return a.bloodGroup ? (a.bloodGroup === 'unknown' ? t('q.dontKnow') : a.bloodGroup) : t('q.skipped')
    if (k === 'conditions') return a.none ? t('hist.none') : a.conditions.length ? a.conditions.map((c) => t(`condition.${c}`)).join(', ') : t('q.skipped')
    const f = a.flags[k]
    return f === undefined ? t('q.skipped') : f ? t('q.yes') : t('q.no')
  }

  const slide = reduced ? { initial: false as const, animate: {}, exit: {} } : {
    initial: { x: dir * 48, opacity: 0 }, animate: { x: 0, opacity: 1 }, exit: { x: dir * -48, opacity: 0 },
    transition: motionTokens.spring.smooth,
  }

  if (!key) {
    return (
      <section className={q.shell} aria-labelledby="qz-review">
        <h3 id="qz-review" ref={head} tabIndex={-1} className={q.title}>{t('q.reviewTitle', { name: member.nickname })}</h3>
        <ul className={q.review}>
          {KEYS.map((k, i) => (
            <li key={k} className={q.reviewRow}>
              <span className={q.reviewText}>
                <span className={s.small}>{t(`q.${k}.short`)}</span>
                <span className={q.reviewValue}>{show(k)}</span>
                {a.notes[k]?.trim() && <span className={s.small}>{a.notes[k]}</span>}
              </span>
              <Button size="sm" variant="ghost" aria-label={t('q.editOne', { q: t(`q.${k}.short`) })} onClick={() => { setFromReview(true); go(i) }}>
                <Pencil {...icon} size={16} />{t('q.edit')}
              </Button>
            </li>
          ))}
        </ul>
        {error && <p role="alert" className={s.body} style={{ color: 'var(--danger)' }}>{t('error')}</p>}
        <div className={q.nav}>
          <Button variant="secondary" onClick={() => go(KEYS.length - 1)}>{t('q.back')}</Button>
          <Button loading={saving} onClick={() => onSave(a).then(() => localStorage.removeItem(draftKey))}>{t('hist.save')}</Button>
        </div>
      </section>
    )
  }

  const yesNo = (k: Key) => (
    <Choices label={t(`q.${k}.title`, { name: member.nickname })} options={[['yes', t('q.yes')], ['no', t('q.no')]]}
      value={a.flags[k] === undefined ? undefined : a.flags[k] ? 'yes' : 'no'} onPick={(v) => flag(k, v === 'yes')} />
  )
  const num = (k: 'age' | 'height' | 'weight', min: number, max: number, unitLabel: string, stepBy = 1) => (
    <Stepper label={t(`q.${k}.title`, { name: member.nickname })} unit={unitLabel} min={min} max={max} step={stepBy}
      value={a[k]} onChange={(v) => setA((x) => ({ ...x, [k]: v }))} minus={t('q.less')} plus={t('q.more')} />
  )
  const totalIn = a.height === undefined ? undefined : Math.round(a.height / 2.54)
  const ft = totalIn === undefined ? undefined : Math.floor(totalIn / 12)
  const inch = totalIn === undefined ? undefined : totalIn % 12

  const body: Record<Key, ReactNode> = {
    age: num('age', 0, 120, t('q.yearsUnit')),
    height: (
      <div className={s.stack}>
        <SegmentedControl label={t('q.unit')} value={unit} onValueChange={(v) => setUnit(v as 'cm' | 'ft')}
          options={[{ value: 'cm', label: 'cm' }, { value: 'ft', label: t('q.ftIn') }]} />
        {unit === 'cm' ? num('height', 40, 250, 'cm') : (
          <div className={q.pair}>
            {(['ft', 'in'] as const).map((u) => (
              <label key={u} className={q.field}>
                <span className={s.small}>{t(`q.${u}`)}</span>
                <input className={q.bigInput} type="number" inputMode="numeric" min={0} max={u === 'ft' ? 8 : 11}
                  value={(u === 'ft' ? ft : inch) ?? ''} onChange={(e) => {
                    const f = u === 'ft' ? Number(e.target.value) : ft ?? 0
                    const i = u === 'in' ? Number(e.target.value) : inch ?? 0
                    setA((x) => ({ ...x, height: Math.min(250, Math.max(40, Math.round(f * 30.48 + i * 2.54))) }))
                  }} />
              </label>
            ))}
          </div>
        )}
      </div>
    ),
    weight: num('weight', 2, 300, 'kg'),
    bloodGroup: (
      <Choices label={t('q.bloodGroup.title', { name: member.nickname })} grid
        options={BLOOD.map((b) => [b, b === 'unknown' ? t('q.dontKnow') : b])} value={a.bloodGroup} onPick={(v) => setA((x) => ({ ...x, bloodGroup: v }))} />
    ),
    conditions: (
      <div role="group" aria-label={t('q.conditions.title', { name: member.nickname })} className={q.chips}>
        {conds.map((c) => {
          const on = !a.none && a.conditions.includes(c)
          return <Chip key={c} on={on} multi onClick={() => setA((x) => ({ ...x, none: false, conditions: on ? x.conditions.filter((y) => y !== c) : [...x.conditions, c] }))}>{t(`condition.${c}`)}</Chip>
        })}
        <Chip on={a.none} multi onClick={() => setA((x) => ({ ...x, none: !x.none, conditions: [] }))}>{t('hist.none')}</Chip>
      </div>
    ),
    injury: yesNo('injury'), medicines: yesNo('medicines'), allergies: yesNo('allergies'),
    smoker: yesNo('smoker'), outdoor: yesNo('outdoor'), hospital: yesNo('hospital'),
  }
  const pct = ((step + 1) / KEYS.length) * 100

  return (
    <form className={q.shell} onSubmit={(e) => { e.preventDefault(); next() }}>
      <div className={q.progressRow}>
        <div className={q.track} role="progressbar" aria-valuemin={1} aria-valuemax={KEYS.length} aria-valuenow={step + 1} aria-label={t('q.progress')}>
          <motion.div className={q.fill} initial={false} animate={{ width: `${pct}%` }} transition={reduced ? { duration: 0 } : motionTokens.spring.smooth} />
        </div>
        <span className={q.count}>{t('q.of', { n: step + 1, total: KEYS.length })}</span>
      </div>
      <div className={q.stage}>
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div key={key} className={s.stack} {...slide}>
            <div className={q.titleRow}>
              <h3 ref={head} tabIndex={-1} className={q.title}>{t(`q.${key}.title`, { name: member.nickname })}</h3>
              <Popover>
                <PopoverTrigger className={q.info} aria-label={t('q.why')}><Info {...icon} /></PopoverTrigger>
                <PopoverContent className={q.pop}>{t(`q.${key}.why`)}</PopoverContent>
              </Popover>
            </div>
            {key === 'medicines' && <p className={s.small}>{t('q.medicines.hint')}</p>}
            {body[key]}
            <Explain key={key} label={t('q.tellMore')} help={t('q.tellHelp')} value={a.notes[key] ?? ''}
              open={key === 'injury' && a.flags.injury === true} onChange={(v) => note(key, v)} />
          </motion.div>
        </AnimatePresence>
      </div>
      <div className={q.nav}>
        <Button type="button" variant="secondary" disabled={step === 0} onClick={() => go(step - 1)}>{t('q.back')}</Button>
        <Button type="button" variant="ghost" onClick={next}>{t('q.skip')}</Button>
        <Button type="submit">{step === KEYS.length - 1 || fromReview ? t('q.review') : t('q.next')}</Button>
      </div>
    </form>
  )
}

function Chip({ on, multi, onClick, children }: { on: boolean; multi?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={q.chip} data-on={on || undefined} onClick={onClick}
      {...(multi ? { 'aria-pressed': on } : { role: 'radio', 'aria-checked': on })}>
      <span>{children}</span>{on && <Check {...icon} size={18} />}
    </button>
  )
}

function Choices({ label, options, value, onPick, grid }: { label: string; options: string[][]; value?: string; onPick: (v: string) => void; grid?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className={grid ? q.grid : q.chips}>
      {options.map(([v, l]) => <Chip key={v} on={value === v} onClick={() => onPick(v)}>{l}</Chip>)}
    </div>
  )
}

function Stepper({ label, unit, min, max, step, value, onChange, minus, plus }: {
  label: string; unit: string; min: number; max: number; step: number; value?: number; onChange: (v?: number) => void; minus: string; plus: string
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  return (
    <div className={q.stepper}>
      <button type="button" className={q.round} aria-label={minus} onClick={() => onChange(clamp((value ?? min) - step))}><Minus {...icon} /></button>
      <label className={q.field}>
        <input className={q.bigInput} aria-label={label} type="number" inputMode="numeric" min={min} max={max} placeholder="0"
          value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : clamp(Math.round(Number(e.target.value))))} />
        <span className={s.small}>{unit}</span>
      </label>
      <button type="button" className={q.round} aria-label={plus} onClick={() => onChange(clamp((value ?? min) + step))}><Plus {...icon} /></button>
    </div>
  )
}

function Explain({ label, help, value, open, onChange }: { label: string; help: string; value: string; open: boolean; onChange: (v: string) => void }) {
  const [tapped, setTapped] = useState(false)
  if (!tapped && !open && !value) return <button type="button" className={q.tell} onClick={() => setTapped(true)}><Plus {...icon} size={16} />{label}</button>
  return (
    <label className={q.field} style={{ alignItems: 'stretch' }}>
      <span className={q.tellLabel}>{label}</span>
      <textarea className={q.textarea} autoFocus={tapped} rows={3} maxLength={200} value={value} onChange={(e) => onChange(e.target.value)} />
      <span className={s.small}>{help} {value.length}/200</span>
    </label>
  )
}
