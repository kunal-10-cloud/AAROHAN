import { useEffect, useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, ArrowRight, Check, ChevronRight, CircleCheck, Download, Upload } from 'lucide-react'
import { api } from '../shared/api'
import { csvTemplate, parseCsv, parseRows } from './csv'
import { Chip, Head, Panel, Seg, Stepper, hid, useFmt, type OxStatus, type Tone } from './ui'

type Snapshot = {
  hospitalId: string; beds: Record<string, { occupied: number; free: number; reserved?: number }>; icu: { free: number; ventilatorsFree: number }
  oxygen: { status: OxStatus; cylindersFull: number; cylindersEmpty: number; concentrators: number }; lastShiftUpdate: string
  staffOnDuty?: Record<string, { doctors: number; nurses: number }>; blood?: Record<string, number>; supplies?: Record<string, number>
}
const CATS = ['general', 'paeds']
const DEPTS = ['emergency', 'medicine', 'paediatrics']
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
const SUPPLIES = ['nebulisers', 'inhalers', 'fluVaccines', 'antivirals', 'blankets', 'warmers']
const OX_KEYS = ['cylindersFull', 'cylindersEmpty', 'concentrators'] as const

/** The six sections of a shift update, each a short list of fields. */
const SECTIONS = {
  beds: CATS.flatMap((c) => [`${c}.occupied`, `${c}.free`, `${c}.reserved`]),
  icu: ['icu.free', 'icu.ventilatorsFree'],
  oxygen: OX_KEYS.map((k) => `ox.${k}`),
  staff: DEPTS.flatMap((d) => [`staff.${d}.doctors`, `staff.${d}.nurses`]),
  blood: BLOOD.map((g) => `blood.${g}`),
  supplies: SUPPLIES.map((k) => `sup.${k}`),
} as const
type SectionId = keyof typeof SECTIONS
const SECTION_IDS = Object.keys(SECTIONS) as SectionId[]
const ALL_KEYS = SECTION_IDS.flatMap((s) => SECTIONS[s] as readonly string[])

function formFrom(s: Snapshot): Record<string, string> {
  const f: Record<string, string> = { 'icu.free': String(s.icu.free), 'icu.ventilatorsFree': String(s.icu.ventilatorsFree) }
  for (const [c, b] of Object.entries(s.beds)) for (const [k, n] of Object.entries(b)) f[`${c}.${k}`] = String(n)
  for (const k of OX_KEYS) f[`ox.${k}`] = String(s.oxygen[k] ?? 0)
  for (const [d, x] of Object.entries(s.staffOnDuty ?? {})) { f[`staff.${d}.doctors`] = String(x.doctors); f[`staff.${d}.nurses`] = String(x.nurses) }
  for (const [g, n] of Object.entries(s.blood ?? {})) f[`blood.${g}`] = String(n)
  for (const [k, n] of Object.entries(s.supplies ?? {})) f[`sup.${k}`] = String(n)
  return f
}
const defaultShift = () => { const h = new Date().getHours(); return h >= 6 && h < 14 ? 'morning' : h >= 14 && h < 22 ? 'evening' : 'night' }

// base = the snapshot the draft started from; a newer shift update makes the draft stale.
type Draft = { f: Record<string, string>; ox: OxStatus; shift: 'morning' | 'evening' | 'night'; checked: SectionId[]; base: string }
const draftKey = () => `aarohan.shiftDraft.${hid()}`
const loadDraft = (): Draft | null => { try { return JSON.parse(sessionStorage.getItem(draftKey()) ?? 'null') } catch { return null } }

function useLabel() {
  const { t } = useTranslation('hospital')
  return (k: string) => {
    const [a, b, c] = k.split('.')
    if (CATS.includes(a)) return `${t(`cat_${a}`)} · ${t(b)}`
    if (a === 'icu') return b === 'free' ? t('x.icuBedsFree') : t('ventilatorsFree')
    if (a === 'ox') return b === 'status' ? `${t('oxygen')} · ${t('status')} (ok / low / critical)` : t(b)
    if (a === 'staff') return `${t(`dept_${b}`)} · ${t(c)}`
    if (a === 'blood') return t('bloodUnits', { group: b })
    return t(`sup_${b}`)
  }
}

export default function ShiftUpdate() {
  const { t } = useTranslation('hospital')
  const fmt = useFmt()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const label = useLabel()
  const [draft] = useState(loadDraft)
  const [shift, setShift] = useState<Draft['shift']>(defaultShift)
  const [ox, setOx] = useState<OxStatus>('ok')
  const [f, setF] = useState<Record<string, string>>({})
  const [checked, setChecked] = useState<SectionId[]>([])
  const [base, setBase] = useState<string | null>(null)  // set once the form is filled; until then nothing is saved as a draft
  // P11-FR9: pre-fill from the latest snapshot, or resume a draft started from that same snapshot. Once only: a refetch must not wipe typing.
  const last = useQuery({ queryKey: ['snapshot', hid()], queryFn: () => api<Snapshot>(`/hospitals/${hid()}/snapshot`), retry: false })
  const prev = last.data ? formFrom(last.data) : {}
  useEffect(() => {
    if (base !== null || !(last.data || last.isError)) return
    const snapAt = last.data?.lastShiftUpdate ?? ''
    if (draft && draft.base === snapAt) {
      setF(draft.f); setOx(draft.ox); setShift(draft.shift); setChecked(draft.checked)
    } else if (last.data) {
      setF(formFrom(last.data)); setOx(last.data.oxygen.status)
    }
    setBase(snapAt)
  }, [last.data, last.isError, base, draft])
  useEffect(() => { if (base !== null) sessionStorage.setItem(draftKey(), JSON.stringify({ f, ox, shift, checked, base })) }, [f, ox, shift, checked, base])

  const v = (k: string) => f[k] ?? '0'
  const num = (k: string) => Number(v(k))
  const set = (k: string) => (x: string) => setF((p) => ({ ...p, [k]: x }))
  const errs: Record<string, string> = {}
  for (const k of ALL_KEYS) if (!/^\d+$/.test(v(k).trim())) errs[k] = t('errInt')
  for (const c of CATS) if (!errs[`${c}.reserved`] && num(`${c}.reserved`) > num(`${c}.free`)) errs[`${c}.reserved`] = t('errReserved')
  const changedKeys = ALL_KEYS.filter((k) => prev[k] != null && v(k).trim() !== prev[k])
  const oxChanged = !!last.data && ox !== last.data.oxygen.status
  const bigChanges = ALL_KEYS.filter((k) => { const o = Number(prev[k]); return o > 0 && Math.abs(num(k) - o) > o / 2 })
  const sectionOf = (k: string) => SECTION_IDS.find((s) => (SECTIONS[s] as readonly string[]).includes(k))!
  const check = (s: SectionId) => setChecked((c) => (c.includes(s) ? c : [...c, s]))

  // Spreadsheet in/out: one row per field plus the oxygen status. Upload fills the form; nothing is saved until Submit.
  const csvKeys = ALL_KEYS.flatMap((k) => (k === 'ox.cylindersFull' ? ['ox.status', k] : [k]))
  const [csv, setCsv] = useState<{ name: string; filled: number; errors: string[]; fileError?: string } | null>(null)
  function downloadTemplate() {
    const rows = csvKeys.map((k) => ({ key: k, label: label(k), value: k === 'ox.status' ? ox : v(k) }))
    const url = URL.createObjectURL(new Blob([csvTemplate(rows)], { type: 'text/csv' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `${hid()}-shift-update.csv` })
    document.body.append(a)  // Safari drops downloads from detached links or URLs revoked straight away
    a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
  async function readCsv(file: File) {
    if (file.size > 1_000_000) return setCsv({ name: file.name, filled: 0, errors: [], fileError: t('csvTooBig') })
    const allowed = new Set(csvKeys)
    let parsed
    if (/\.xlsx$/i.test(file.name)) {
      try {
        const { readSheet } = await import('read-excel-file/browser') // loaded only when an Excel file is chosen
        const cell = (x: unknown) => (x == null ? '' : x instanceof Date ? x.toISOString() : String(x))
        parsed = parseRows((await readSheet(file)).map((row) => row.map(cell)), allowed)
      } catch {
        return setCsv({ name: file.name, filled: 0, errors: [], fileError: t('csvBadFile') })
      }
    } else parsed = parseCsv(await file.text(), allowed)
    const { values, errors } = parsed
    const { 'ox.status': o, ...counts } = values
    if (o !== undefined) {
      if (o === 'ok' || o === 'low' || o === 'critical') setOx(o)
      else errors.push(t('x.csvBadOx', { v: o }))
    }
    setF((x) => ({ ...x, ...counts }))
    setChecked(SECTION_IDS) // a file covers every section; the review step still shows each change
    setCsv({ name: file.name, filled: Object.keys(values).length, errors })
  }

  const m = useMutation({
    mutationFn: () => api<Snapshot>(`/hospitals/${hid()}/updates`, {
      method: 'POST',
      body: JSON.stringify({
        shift,
        beds: Object.fromEntries(CATS.map((c) => [c, { occupied: num(`${c}.occupied`), free: num(`${c}.free`), reserved: num(`${c}.reserved`) }])),
        icu: { free: num('icu.free'), ventilatorsFree: num('icu.ventilatorsFree') },
        oxygen: { status: ox, cylindersFull: num('ox.cylindersFull'), cylindersEmpty: num('ox.cylindersEmpty'), concentrators: num('ox.concentrators') },
        staffOnDuty: Object.fromEntries(DEPTS.map((d) => [d, { doctors: num(`staff.${d}.doctors`), nurses: num(`staff.${d}.nurses`) }])),
        blood: Object.fromEntries(BLOOD.map((g) => [g, num(`blood.${g}`)])),
        supplies: Object.fromEntries(SUPPLIES.map((k) => [k, num(`sup.${k}`)])),
      }),
    }),
    onSuccess: () => {
      sessionStorage.removeItem(draftKey())
      qc.invalidateQueries({ queryKey: ['hospitals'] }); qc.invalidateQueries({ queryKey: ['snapshot'] }); qc.invalidateQueries({ queryKey: ['updates'] })
      navigate('/hospital/update/done', { replace: true })
    },
  })

  const status = (s: SectionId): { tone: Tone; text: string } => {
    const keys = SECTIONS[s] as readonly string[]
    if (keys.some((k) => errs[k])) return { tone: 'crit', text: t('x.secFix') }
    const n = keys.filter((k) => changedKeys.includes(k)).length + (s === 'oxygen' && oxChanged ? 1 : 0)
    if (!checked.includes(s)) return { tone: 'neutral', text: t('x.secTodo') }
    return n ? { tone: 'active', text: t('x.secChanged', { count: n }) } : { tone: 'ok', text: t('x.secSame') }
  }
  const nChanged = changedKeys.length + (oxChanged ? 1 : 0)

  // ---------- Hub ----------
  const hub = (
    <div className="hx-page" style={{ maxInlineSize: '52rem' }}>
      <Head title={t('shiftUpdate')} back={{ to: '/hospital', label: t('x.nav.today') }}
        sub={last.data ? t('x.hubSub', { time: fmt.time(last.data.lastShiftUpdate) }) : last.isLoading ? t('loading') : t('x.hubSubNew')} />
      <Panel id="su-shift" title={t('shift')} flush={false}>
        <Seg name="shift" legend={t('x.whichShift')} value={shift} options={['morning', 'evening', 'night'] as const} onChange={setShift} label={(s) => t(`shift_${s}`)} />
      </Panel>
      <Panel id="su-sec" title={t('x.sections')} meta={t('x.checkedOf', { n: checked.length, total: SECTION_IDS.length })}>
        <ol className="hx-tasks">
          {SECTION_IDS.map((s) => {
            const st = status(s)
            return (
              <li key={s}>
                <Link to={s} className="hx-task">
                  <span style={{ display: 'grid', gap: 2 }}><b>{t(`x.sec_${s}`)}</b><span className="hx-small hx-muted">{t(`x.secHelp_${s}`)}</span></span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Chip tone={st.tone}>{st.text}</Chip><ChevronRight size={18} aria-hidden className="hx-muted" /></span>
                </Link>
              </li>
            )
          })}
        </ol>
      </Panel>
      <details className="hx-panel">
        <summary className="hx-task" style={{ cursor: 'pointer', listStyle: 'none' }}>
          <span style={{ display: 'grid', gap: 2 }}><b>{t('csvTitle')}</b><span className="hx-small hx-muted">{t('x.csvShort')}</span></span><ChevronRight size={18} aria-hidden />
        </summary>
        <div className="hx-pad" style={{ display: 'grid', gap: 12, borderBlockStart: '1px solid var(--hx-rule-2)' }}>
          <p className="hx-small hx-muted">{t('csvHelp')}</p>
          <div className="hx-actions">
            <button type="button" onClick={downloadTemplate} className="hx-btn"><Download size={16} aria-hidden />{t('csvTemplate')}</button>
            <label className="hx-btn" style={{ cursor: 'pointer' }}><Upload size={16} aria-hidden />{t('csvUpload')}
              <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hx-sr"
                onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) readCsv(file) }} />
            </label>
          </div>
          {csv?.fileError && <p role="alert" className="hx-err"><AlertTriangle size={14} aria-hidden />{csv.fileError}</p>}
          {csv && !csv.fileError && (
            <div role="status" className="hx-small" style={{ display: 'grid', gap: 4 }}>
              <p><b>{t('csvFilled', { n: csv.filled, name: csv.name })}</b></p>
              {csv.errors.length > 0 && <><p className="hx-err">{t('csvSkipped', { count: csv.errors.length })}</p><ul style={{ paddingInlineStart: 18, listStyle: 'disc' }}>{csv.errors.slice(0, 20).map((x) => <li key={x}>{x}</li>)}</ul></>}
            </div>
          )}
        </div>
      </details>
      <div className="hx-bar">
        <p><b>{t('x.checkedOf', { n: checked.length, total: SECTION_IDS.length })}</b> <span className="hx-muted">· {t('x.nChanged', { count: nChanged })}</span></p>
        <div className="hx-actions">
          {checked.length < SECTION_IDS.length && (
            <button type="button" className="hx-btn" onClick={() => setChecked(SECTION_IDS)}>{t('x.restSame')}</button>
          )}
          <Link to="review" className="hx-btn hx-btn--primary" aria-disabled={checked.length < SECTION_IDS.length || undefined}
            onClick={(e) => { if (checked.length < SECTION_IDS.length) e.preventDefault() }} style={checked.length < SECTION_IDS.length ? { opacity: .5, cursor: 'not-allowed' } : undefined}>
            {t('x.review')}<ArrowRight size={16} aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  )

  return (
    <Routes>
      <Route index element={hub} />
      <Route path="review" element={
        <Review shift={shift} changed={changedKeys} oxChanged={oxChanged} prevOx={last.data?.oxygen.status} ox={ox} prev={prev} v={v} label={label}
          errs={errs} big={bigChanges} sectionOf={sectionOf} pending={m.isPending} error={m.isError} onSubmit={() => m.mutate()} />
      } />
      <Route path="done" element={<Done />} />
      <Route path=":section" element={
        <Section v={v} set={set} prev={prev} errs={errs} label={label} ox={ox} setOx={setOx} prevOx={last.data?.oxygen.status} onDone={check} />
      } />
    </Routes>
  )
}

function Section({ v, set, prev, errs, label, ox, setOx, prevOx, onDone }: {
  v: (k: string) => string; set: (k: string) => (x: string) => void; prev: Record<string, string>; errs: Record<string, string>; label: (k: string) => string
  ox: OxStatus; setOx: (o: OxStatus) => void; prevOx?: OxStatus; onDone: (s: SectionId) => void
}) {
  const { t } = useTranslation('hospital')
  const navigate = useNavigate()
  const { section } = useParams()
  const s = section as SectionId
  if (!SECTION_IDS.includes(s)) return null
  const keys = SECTIONS[s] as readonly string[]
  const bad = keys.some((k) => errs[k])
  const i = SECTION_IDS.indexOf(s)
  const next = SECTION_IDS[i + 1]
  const finish = () => { if (bad) return; onDone(s); navigate(next ? `../${next}` : '..', { relative: 'path' }) }
  const groupBy = s === 'beds' ? (k: string) => k.split('.')[0] : s === 'staff' ? (k: string) => k.split('.')[1] : null
  return (
    <div className="hx-page" style={{ maxInlineSize: '52rem' }}>
      <Head title={t(`x.sec_${s}`)} sub={t('x.stepOf', { n: i + 1, total: SECTION_IDS.length })} back={{ to: '/hospital/update', label: t('x.allSections') }} />
      {s === 'oxygen' && (
        <Panel id="ox-st" title={t('status')} flush={false}>
          <Seg name="ox" legend={t('x.oxSupply')} value={ox} options={['ok', 'low', 'critical'] as const} onChange={setOx} label={(o) => t(o)}
            tone={(o) => (o === 'critical' ? 'crit' : o === 'low' ? 'warn' : undefined)} />
          {prevOx && <p className="hx-was" style={{ marginBlockStart: 8 }}>{ox === prevOx ? t('x.wasSame') : t('x.wasChanged', { n: t(prevOx) })}</p>}
        </Panel>
      )}
      <section className="hx-panel" aria-label={t(`x.sec_${s}`)}>
        <ul className="hx-steps">
          {keys.flatMap((k, i) => {
            const g = groupBy?.(k)
            const head = g && (i === 0 || groupBy?.(keys[i - 1]) !== g) ? <li key={`h-${g}`} className="hx-subhead" aria-hidden>{s === 'beds' ? t(`cat_${g}`) : t(`dept_${g}`)}</li> : null
            const short = s === 'beds' ? t(k.split('.')[1]) : s === 'staff' ? t(k.split('.')[2]) : label(k)
            return [head, <Stepper key={k} id={`f-${k}`} label={g ? short : label(k)} full={label(k)} value={v(k)} was={prev[k]} onChange={set(k)} error={errs[k]} />]
          })}
        </ul>
      </section>
      <div className="hx-bar">
        <p className="hx-muted">{bad ? <span className="hx-err"><AlertTriangle size={14} aria-hidden />{t('fixErrors')}</span> : t('x.sectionHint')}</p>
        <div className="hx-actions">
          <button type="button" className="hx-btn hx-btn--primary" disabled={bad} onClick={finish}>
            <Check size={16} aria-hidden />{next ? t('x.saveNext') : t('x.saveSection')}
          </button>
        </div>
      </div>
    </div>
  )
}

function Review({ shift, changed, oxChanged, prevOx, ox, prev, v, label, errs, big, sectionOf, pending, error, onSubmit }: {
  shift: string; changed: string[]; oxChanged: boolean; prevOx?: OxStatus; ox: OxStatus; prev: Record<string, string>; v: (k: string) => string; label: (k: string) => string
  errs: Record<string, string>; big: string[]; sectionOf: (k: string) => SectionId; pending: boolean; error: boolean; onSubmit: () => void
}) {
  const { t } = useTranslation('hospital')
  const [sure, setSure] = useState(false)
  const errKeys = Object.keys(errs)
  const blocked = errKeys.length > 0 || (big.length > 0 && !sure)
  return (
    <div className="hx-page" style={{ maxInlineSize: '52rem' }}>
      <Head title={t('x.reviewTitle')} sub={t('x.reviewSub', { shift: t(`shift_${shift}`) })} back={{ to: '/hospital/update', label: t('x.allSections') }} />
      {errKeys.length > 0 && (
        <div className="hx-notice" data-tone="crit" role="alert"><AlertTriangle size={20} aria-hidden />
          <p>{t('fixErrors')}: {errKeys.map((k) => <Link key={k} to={`../${sectionOf(k)}`} relative="path" className="hx-link" style={{ marginInlineEnd: 8 }}>{label(k)}</Link>)}</p></div>
      )}
      <Panel id="rv-h" title={t('x.changes')} meta={t('x.nChanged', { count: changed.length + (oxChanged ? 1 : 0) })}>
        {!changed.length && !oxChanged && <p className="hx-pad hx-muted">{t('x.noChanges')}</p>}
        <ul className="hx-review">
          {oxChanged && <li><span>{t('oxygen')} · {t('status')}</span><span className="hx-muted">{prevOx ? t(prevOx) : '–'}</span><span>{t(ox)}</span></li>}
          {changed.map((k) => (
            <li key={k} data-big={big.includes(k) || undefined}>
              <span>{label(k)}{big.includes(k) && <> <Chip tone="warn">{t('x.bigFlag')}</Chip></>}</span>
              <span className="num hx-muted">{prev[k]}</span><span className="num">→ {v(k)}</span>
            </li>
          ))}
        </ul>
      </Panel>
      {big.length > 0 && (
        <label className="hx-notice" data-tone="warn" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} style={{ inlineSize: 22, blockSize: 22 }} />
          <p>{t('bigChange', { n: big.length })}</p>
        </label>
      )}
      {error && <p role="alert" className="hx-err"><AlertTriangle size={14} aria-hidden />{t('x.saveFailed')}</p>}
      <div className="hx-bar">
        <p className="hx-muted">{t('x.submitHint')}</p>
        <div className="hx-actions"><button type="button" className="hx-btn hx-btn--primary hx-btn--lg" disabled={blocked || pending} onClick={onSubmit}>{pending ? t('submitting') : t('submit')}</button></div>
      </div>
    </div>
  )
}

function Done() {
  const { t } = useTranslation('hospital')
  return (
    <div className="hx-page" style={{ maxInlineSize: '40rem' }}>
      <div className="hx-panel hx-pad" role="status" style={{ display: 'grid', gap: 12, justifyItems: 'start' }}>
        <CircleCheck size={28} aria-hidden style={{ color: 'var(--hx-ok)' }} />
        <h1 style={{ fontSize: '1.5rem', fontWeight: 650 }}>{t('saved')}</h1>
        <p className="hx-muted">{t('x.savedBody')}</p>
        <Link to="/hospital" className="hx-btn hx-btn--primary">{t('x.nav.today')}</Link>
      </div>
    </div>
  )
}
