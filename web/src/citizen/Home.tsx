import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { AlertTriangle, Building2, ChevronRight, CircleAlert, ClipboardList, FileUp, Flame, ListChecks, Navigation, OctagonAlert, Phone, RefreshCw, ShieldCheck, Sparkles, Stethoscope } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Alert } from '@/components/arc/alert/alert'
import { InfoTip, QueryView, StatusMark, cx, s, icon, type Tone } from '@/theme/kit'
import { Conditions, NearbyCard } from './Nearby'
import n from './Nearby.module.css'
import { LEVEL_STYLE, btnGhost, focus, hhmm, useRecommendations, useRisk, type Hazards, type Household, type Level } from './data'
import { reasonText } from './i18n'
import { Status } from './forms'
import { useCareAccess, type CareHospital, type CareStatus } from './CareAccess'
import { PlaceSwitcher, useViewPoint } from './Place'
import { HistoryMark } from './Onboarding'

export function LevelBadge({ level }: { level: Level }) {
  const { t } = useTranslation('citizen')
  return <StatusMark tone={level}>{t(`level.${level}`)}</StatusMark>
}

const CARE_TONE: Record<CareStatus, Tone> = { ok: 'safe', filling: 'caution', nearFull: 'danger', stale: 'stale' }

function RecsCard({ household }: { household: Household }) {
  const { t, i18n } = useTranslation('citizen')
  const q = useRecommendations(household.householdId, i18n.language)
  return (
    <section className={s.card} aria-labelledby="recs-h">
      <div className={cx(s.row, s.between)}>
        <h2 id="recs-h" className={cx(s.h2, s.row)}><Sparkles {...icon} color="var(--accent)" />{t('recs.title')}</h2>
        <Link to="saathi" className={s.link}>{t('recs.ask')}<ChevronRight {...icon} /></Link>
      </div>
      <QueryView q={q} lines={5} empty={!!q.data && q.data.general.length === 0 && q.data.members.every((m) => m.items.length === 0)} emptyTitle={t('recs.emptyTitle')} emptyText={t('recs.emptyText')}>
        {() => {
          const r = q.data!
          return (
            <div className={s.stack}>
              {r.general.length > 0 && (
                <div className={s.stackSm}>
                  <h3 className={s.h3}>{t('recs.everyone')}</h3>
                  <ul className={s.bullets}>{r.general.map((g) => <li key={g} className={s.body}>{g}</li>)}</ul>
                </div>
              )}
              {r.members.map((m) => {
                const mem = household.members.find((x) => x.memberId === m.memberId)
                return (
                  <div key={m.memberId} className={s.stackSm} style={{ paddingBlockStart: 'var(--gap-3)', borderTop: '1px solid var(--border-subtle)' }}>
                    <div className={cx(s.row, s.between)}>
                      <h3 className={s.h3}>{m.nickname}</h3>
                      <span className={s.chip} style={m.personalised ? { color: 'var(--accent-strong)', borderColor: 'var(--accent)' } : undefined}>
                        {m.personalised ? t('recs.personalised') : t('recs.general')}
                      </span>
                    </div>
                    <ul className={s.stackSm} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                      {[...m.items].sort((a, b) => a.priority - b.priority).map((it) => (
                        <li key={it.text} className={s.stackSm} style={{ gap: 'var(--gap-1)' }}>
                          <span className={s.body}>{it.text}</span>
                          <span className={s.row} style={{ gap: 'var(--gap-1)' }} aria-label={t('recs.basis')}>
                            {it.basis.map((b) => <span key={b} className={s.chip}>{b}</span>)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {!m.personalised && mem && <Link to="household" className={s.link}>{t('recs.addHistory', { name: m.nickname })}</Link>}
                  </div>
                )
              })}
              <p className={s.small}>{t('recs.disclaimer')}</p>
            </div>
          )
        }}
      </QueryView>
    </section>
  )
}

function HospitalRow({ h }: { h: CareHospital }) {
  const { t } = useTranslation('citizen')
  const c = h.capacity
  return (
    <li className={s.stackSm}>
      <div className={cx(s.row, s.between)} style={{ alignItems: 'flex-start' }}>
        <span className={s.stackSm} style={{ gap: 2, minInlineSize: 0, flex: 1 }}>
          <Link to={`hospitals/${h.hospitalId}`} className={s.link} style={{ minBlockSize: 0, textDecoration: 'none', color: 'var(--foreground)' }}>{h.name}</Link>
          <span className={s.small}>{h.distanceKm != null ? t('help.km', { km: h.distanceKm.toFixed(1) }) : h.address}{h.isDemoData ? ` · ${t('help.demo')}` : ''}</span>
        </span>
        <StatusMark tone={CARE_TONE[h.status]}>{t(`care.status.${h.status}`)}</StatusMark>
      </div>
      {c ? (
        <dl className={s.stats} style={{ margin: 0 }}>
          <div className={s.stat}><dt className={s.small}>{t('help.beds')}</dt><dd className={s.num} style={{ margin: 0, fontWeight: 500 }}>{c.bedsFree}</dd></div>
          <div className={s.stat}><dt className={s.small}>{t('help.icu')}</dt><dd className={s.num} style={{ margin: 0, fontWeight: 500 }}>{c.icuFree}</dd></div>
          <div className={s.stat}><dt className={s.small}>{t('help.oxygen')}</dt><dd style={{ margin: 0, fontWeight: 500, color: c.oxygenStatus === 'ok' ? undefined : 'var(--danger)' }}>{t(`help.oxygenStatus.${c.oxygenStatus}`)}</dd></div>
        </dl>
      ) : <p className={s.small}>{t('help.noCapacity')}</p>}
      <div className={s.row}>
        <a href={`tel:${h.phone ?? h.emergencyPhone}`} className={s.btnLink} aria-label={`${t('help.call')} ${h.name}`}><Phone {...icon} />{t('help.call')}</a>
        <a href={`https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lon}`} target="_blank" rel="noreferrer" className={s.btnLink} aria-label={`${t('help.directions')}: ${h.name}`}><Navigation {...icon} />{t('help.directions')}</a>
      </div>
    </li>
  )
}

function HospitalsCard({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const vp = useViewPoint(household)
  const q = useCareAccess(household.householdId, { lat: vp.lat, lon: vp.lon })
  return (
    <section className={s.card} aria-labelledby="hosp-h">
      <div className={cx(s.row, s.between)}>
        <h2 id="hosp-h" className={cx(s.h2, s.row)}><Building2 {...icon} color="var(--accent)" />{t('hosp.title')}</h2>
        <Link to="help" className={s.link}>{t('hosp.all')}<ChevronRight {...icon} /></Link>
      </div>
      <QueryView q={q} lines={6} empty={q.data?.hospitals.length === 0} emptyTitle={t('hosp.emptyTitle')} emptyText={t('hosp.emptyText')}>
        {() => <ul className={s.list}>{q.data!.hospitals.slice(0, 3).map((h) => <HospitalRow key={h.hospitalId} h={h} />)}</ul>}
      </QueryView>
    </section>
  )
}

function Warnings({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const vp = useViewPoint(household)
  const q = useCareAccess(household.householdId, { lat: vp.lat, lon: vp.lon })
  const ws = q.data?.warnings ?? []
  if (!ws.length) return null
  const names = (ids: string[]) => ids.map((id) => household.members.find((m) => m.memberId === id)?.nickname ?? id).join(', ')
  return (
    <Alert tone="danger" title={t('care.title')}>
      {ws.map((w) => (
        <span key={w.need + w.hospitalId} style={{ display: 'block' }}>
          <strong style={{ fontWeight: 500 }}>{t(`care.need.${w.need}`, { members: names(w.memberIds) })}</strong>{' '}
          {t(`care.reason.${w.reason}`, { hospital: w.hospitalName, pct: Math.round((w.peakRatio ?? 0) * 100), date: w.peakDate })}{' '}
          {w.alternative ? t('care.alt', { name: w.alternative.name, km: w.alternative.distanceKm.toFixed(1) }) : t('care.noAlt')}
        </span>
      ))}
    </Alert>
  )
}

/** Tonight's carbon monoxide risk from heating; only when the home burns fuel or the model flags CO. */
function TonightCo({ household, coPeak }: { household: Household; coPeak: number }) {
  const { t } = useTranslation('citizen')
  const burns = household.heating === 'angithi' || household.heating === 'gasGeyser'
  if (!burns && coPeak < 40) return null
  const tone: Tone = coPeak >= 70 ? 'danger' : coPeak >= 40 ? 'high' : 'caution'
  return (
    <section className={cx(s.card, s.edge, s[tone])} aria-labelledby="co-h">
      <div className={cx(s.row, s.between)}>
        <h2 id="co-h" className={cx(s.h2, s.row)}><Flame {...icon} color="var(--status-high)" />{t('co.title')}</h2>
        <StatusMark tone={tone}>{t(`co.level.${tone}`)}</StatusMark>
      </div>
      <p className={s.body}>{t(`co.text.${burns ? household.heating : 'other'}`)}</p>
      <ul className={s.bullets}>
        {(t('co.tips', { returnObjects: true }) as string[]).map((x) => <li key={x} className={s.body}>{x}</li>)}
      </ul>
    </section>
  )
}

const HERO_ICON = { safe: ShieldCheck, caution: CircleAlert, high: AlertTriangle, danger: OctagonAlert } as const

/** One sentence for the whole family: the worst level today and why. */
function StatusHero({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const risk = useRisk(household.householdId)
  const ms = risk.data?.members ?? []
  if (!risk.data || !ms.length) return <QueryView q={risk} lines={2}>{() => null}</QueryView>
  const order: Level[] = ['safe', 'caution', 'high', 'danger']
  const worst = ms.reduce((a, b) => (order.indexOf(b.now.level) > order.indexOf(a.now.level) ? b : a))
  const lv = worst.now.level
  const I = HERO_ICON[lv]
  const atRisk = ms.filter((m) => m.now.level === 'high' || m.now.level === 'danger').length
  return (
    <section className={cx(n.hero, s[lv])} aria-labelledby="hero-h" role="status">
      <span className={n.heroIcon}><I size={24} strokeWidth={1.75} aria-hidden="true" /></span>
      <span className={s.stackSm} style={{ gap: 'var(--gap-1)' }}>
        <h2 id="hero-h" className={n.heroTitle}>{t(`hero.${lv}`)}</h2>
        <p className={n.heroWhy}>{t('home.summary', { count: atRisk, total: ms.length })} · {t('hero.main', { name: worst.nickname, hazard: t(`hazard.${worst.now.top}`) })}</p>
      </span>
      <span className={n.heroAct}>
        <a href="#recs-h" className={s.btnLink}><Sparkles {...icon} />{t('hero.what')}</a>
      </span>
    </section>
  )
}

/** Asks for health history until every member has it: personal advice depends on it. */
function HistoryPrompt({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const missing = household.members.filter((m) => !m.history?.answered)
  if (!missing.length) return null
  return (
    <section className={cx(s.card, s.edge, s.caution, s.stackSm)} aria-labelledby="hp-h">
      <h2 id="hp-h" className={cx(s.h3, s.row)}><ClipboardList {...icon} color="var(--status-caution)" />{t('hp.title', { names: missing.map((m) => m.nickname).join(', ') })}</h2>
      <p className={s.body}>{t('hp.text')}</p>
      <div className={s.row}>
        <Link to="household#hist-h" className={s.btnLink}><FileUp {...icon} />{t('hp.upload')}</Link>
        <Link to="household#hist-h" className={s.btnLink}><ListChecks {...icon} />{t('hp.questions')}</Link>
      </div>
    </section>
  )
}

export default function Home({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const risk = useRisk(household.householdId)
  const vp = useViewPoint(household)
  const ms = risk.data?.members ?? []
  // Next 12 hours of CO sub-score, worst member.
  const coPeak = Math.max(0, ...ms.flatMap((m) => m.timeline.slice(0, 12).map((h) => h.hazards.co)))
  return (
    <div className={s.page} style={{ gap: 'var(--gap-4)' }}>
      <header className={cx(s.row, s.between)}>
        <span className={s.stackSm} style={{ gap: 0 }}>
          <h1 className={s.h1}>{household.name ? t('home.hello', { name: household.name }) : t('home.title')}</h1>
          {risk.data && <span className={s.small}>{t('home.updated', { time: hhmm(risk.data.generatedAt) })}</span>}
        </span>
        <Button variant="ghost" size="sm" onClick={() => risk.refetch()} loading={risk.isFetching} aria-label={t('home.refresh')}><RefreshCw {...icon} /></Button>
      </header>
      <StatusHero household={household} />
      <Warnings household={household} />
      <HistoryPrompt household={household} />
      <PlaceSwitcher household={household} />
      {!vp.isHome && <p className={s.small} role="note">{t('place.awayNote')}</p>}

      <div className={s.dash}>
        <div className={s.stack} style={{ gap: 'var(--gap-6)' }}>
          <NearbyCard household={household} />
          <Conditions household={household} />
          <RecsCard household={household} />
        </div>
        <div className={s.stack} style={{ gap: 'var(--gap-6)' }}>
          <TonightCo household={household} coPeak={coPeak} />
          <section className={s.stack} aria-labelledby="fam-h">
            <div className={cx(s.row, s.between)}>
              <h2 id="fam-h" className={s.h3}>{t('home.family')}</h2>
              <Link to="household" className={s.link}>{t('home.editFamily')}<ChevronRight {...icon} /></Link>
            </div>
            <QueryView q={risk} lines={4} empty={ms.length === 0} emptyTitle={t('home.noMembers')}>
              {() => (
                <ul className={n.family}>
                  {ms.map((m) => {
                    const mem = household.members.find((x) => x.memberId === m.memberId)
                    const act = [...m.actions].sort((a, b) => a.priority - b.priority)[0]
                    return (
                      <li key={m.memberId} className={cx(s.card, s.edge, s[m.now.level], s.stackSm)} aria-labelledby={`m-${m.memberId}`}>
                        <div className={cx(s.row, s.between)}>
                          <h3 id={`m-${m.memberId}`} className={s.h3}>{m.nickname}</h3>
                          <span className={s.row} style={{ gap: 'var(--gap-1)' }}>
                            <LevelBadge level={m.now.level} />
                            {m.why.length > 0 && (
                              <InfoTip label={t('home.why')}>
                                <p>{t('home.score', { score: m.now.score })} · {t('home.top', { hazard: t(`hazard.${m.now.top}`) })}</p>
                                <ul className={s.bullets}>{m.why.map((w) => <li key={w}>{reasonText(t, w)}</li>)}</ul>
                              </InfoTip>
                            )}
                          </span>
                        </div>
                        {act && <p className={s.body}>{act.text}</p>}
                        <div className={cx(s.row, s.between)}>
                          {mem && <HistoryMark m={mem} />}
                          <Link to={`member/${m.memberId}`} className={s.link}>{t('home.timeline')}<ChevronRight {...icon} /></Link>
                        </div>
                        {CHILD_BANDS.has(mem?.ageBand ?? '') && <Link to={`triage/${m.memberId}`} className={s.btnLink}><Stethoscope {...icon} />{t('triage.entryFor', { name: m.nickname })}</Link>}
                      </li>
                    )
                  })}
                </ul>
              )}
            </QueryView>
          </section>
          <HospitalsCard household={household} />
          <Link to="triage" className={s.btnLink}><Stethoscope {...icon} />{t('triage.entry')}</Link>
        </div>
      </div>
    </div>
  )
}

const CHILD_BANDS = new Set(['0-4', '5-17'])

const HAZARDS: (keyof Hazards)[] = ['cold', 'air', 'fog', 'co', 'infection']

export function Timeline({ household }: { household: Household }) {
  const { t, i18n } = useTranslation('citizen')
  const { memberId } = useParams()
  const risk = useRisk(household.householdId)
  const [sel, setSel] = useState<number | null>(null)
  if (!risk.data) return <Status q={risk} />
  const m = risk.data.members.find((x) => x.memberId === memberId)
  if (!m) return <p>{t('timeline.notFound')}</p>
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  const days = new Map<string, number[]>()
  m.timeline.forEach((h, i) => {
    const d = new Date(h.ts).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short' })
    days.set(d, [...(days.get(d) ?? []), i])
  })
  const cur = sel != null ? m.timeline[sel] : null
  return (
    <section className="space-y-4">
      <Link to="/citizen" className={`${btnGhost}`}>← {t('back')}</Link>
      <h1 className="text-2xl font-bold">{t('timeline.title', { name: m.nickname })}</h1>
      <p className="font-medium">{t('timeline.peak', { time: hhmm(m.peak.ts), score: m.peak.score })}</p>
      <p className="text-sm text-stone-600">{t('timeline.hint')}</p>
      {[...days].map(([day, idx]) => (
        <div key={day}>
          <h2 className="mb-1 font-semibold">{day}</h2>
          <ol className="grid grid-cols-6 gap-1">
            {idx.map((i) => {
              const h = m.timeline[i]
              const peak = h.ts === m.peak.ts
              return (
                <li key={h.ts}>
                  <button type="button" onClick={() => setSel(i)} aria-pressed={sel === i}
                    aria-label={t('timeline.hour', { time: hhmm(h.ts), level: t(`level.${h.level}`), score: h.score }) + (peak ? ` (${t('timeline.peakMark')})` : '')}
                    className={`flex min-h-11 w-full flex-col items-center justify-center rounded-md border-2 text-xs ${LEVEL_STYLE[h.level].box} ${sel === i ? 'ring-3 ring-stone-900' : ''} ${focus}`}>
                    <span className="font-semibold">{hhmm(h.ts).slice(0, 2)}</span>
                    <span aria-hidden="true">{peak ? '▲' : LEVEL_STYLE[h.level].icon}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      ))}
      <div className="flex flex-wrap gap-2" aria-hidden="true">
        {(['safe', 'caution', 'high', 'danger'] as Level[]).map((l) => <LevelBadge key={l} level={l} />)}
      </div>
      {cur && (
        <div className="rounded-xl border border-amber-200 bg-white p-4" aria-live="polite">
          <h2 className="font-semibold">{t('timeline.hazardsAt', { time: hhmm(cur.ts) })} · <LevelBadge level={cur.level} /></h2>
          <ul className="mt-2 space-y-2">
            {HAZARDS.map((k) => (
              <li key={k}>
                <div className="flex justify-between text-sm"><span>{t(`hazard.${k}`)}</span><span>{cur.hazards[k]}/100</span></div>
                <div className="h-3 rounded bg-stone-200"><div className="h-3 rounded bg-amber-700" style={{ width: `${cur.hazards[k]}%` }} /></div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
