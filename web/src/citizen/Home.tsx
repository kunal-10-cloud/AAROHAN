import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, BarChart3, Building2, CalendarDays, ChevronRight, ClipboardList, CloudFog, FileUp, Flame, ListChecks, MapPin, OctagonAlert, RefreshCw, ShieldAlert, Snowflake, Stethoscope, Users, Wind } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Alert } from '@/components/arc/alert/alert'
import { InfoTip, QueryView, StatusMark, cx, s, icon, type Tone } from '@/theme/kit'
import n from './Nearby.module.css'
import h from './Home.module.css'
import { LEVEL_STYLE, aqiTone, btnGhost, focus, hhmm, useAir, useRecommendations, useRisk, type Hazards, type Household, type Level } from './data'
import { reasonText } from './i18n'
import { Status } from './forms'
import { useCareAccess } from './CareAccess'
import { PlaceSwitcher, useViewPoint } from './Place'
import { HistoryMark } from './Onboarding'
import PageAbout from '../shared/PageAbout'

export function LevelBadge({ level }: { level: Level }) {
  const { t } = useTranslation('citizen')
  return <StatusMark tone={level}>{t(`level.${level}`)}</StatusMark>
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

const ORDER: Level[] = ['safe', 'caution', 'high', 'danger']
const worse = (a: Level, b: Level) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a)

/** Soft winter hills and snow; decorative only. */
function HeroArt() {
  return (
    <svg className={h.heroArt} viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true">
      <path className={h.far} d="M0 70 L120 30 L230 62 L360 18 L480 60 L600 26 L720 64 L860 22 L980 58 L1100 28 L1200 50 V120 H0 Z" />
      <path className={h.near} d="M0 96 Q150 60 300 90 T600 88 T900 84 T1200 80 V120 H0 Z" />
      {[[80, 20], [260, 44], [420, 14], [540, 50], [700, 30], [880, 12], [1010, 40], [1150, 18]].map(([x, y]) => <circle key={x} className={h.snow} cx={x} cy={y} r="3" />)}
    </svg>
  )
}

function greeting(t: (k: string) => string) {
  const hr = new Date().getHours()
  return t(hr < 12 ? 'home2.morning' : hr < 17 ? 'home2.afternoon' : 'home2.evening')
}

function Gauge({ aqi, tone }: { aqi: number; tone: Level }) {
  const r = 36, c = Math.PI * r * 1.5, f = Math.min(aqi, 500) / 500
  return (
    <svg className={cx(h.gauge, s[tone])} viewBox="0 0 88 88" aria-hidden="true">
      <circle className={h.track} cx="44" cy="44" r={r} fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${c} 999`} transform="rotate(135 44 44)" />
      <circle className={h.fill} cx="44" cy="44" r={r} fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${c * f} 999`} transform="rotate(135 44 44)" />
    </svg>
  )
}

/** Air, cold, PM2.5 and fog at the chosen place, right now. */
function NowStrip({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const vp = useViewPoint(household)
  const air = useAir(vp)
  return (
    <section className={h.strip} aria-labelledby="now-h">
      <div className={h.stripHead}>
        <h2 id="now-h" className={s.h3}>{t('cond.title')}</h2>
        <span className={s.row} style={{ gap: 'var(--gap-1)' }}>
          <a href="#fc-h" className={s.link}>{t('home2.next72')}<ArrowRight {...icon} /></a>
          <InfoTip label={t('cond.about')}><p>{t('air.sourceNote', { time: air.data ? hhmm(air.data.fetchedAt) : '' })}</p></InfoTip>
        </span>
      </div>
      <QueryView q={air} lines={2} empty={!air.data?.hours.some((x) => x.aqiIn != null)} emptyTitle={t('air.emptyTitle')} emptyText={t('air.emptyText')}>{() => {
        const now = air.data!.hours.find((x) => x.aqiIn != null)!
        const at = aqiTone(now.aqiIn)!
        const chill = now.windChillC ?? now.tempC
        const vis = now.visibilityM
        const coldTone: Level = chill == null ? 'safe' : chill <= 4 ? 'danger' : chill <= 8 ? 'high' : chill <= 12 ? 'caution' : 'safe'
        const fogTone: Level = vis == null ? 'safe' : vis < 200 ? 'danger' : vis < 500 ? 'high' : vis < 1000 ? 'caution' : 'safe'
        return (
          <dl className={h.cells}>
            <div className={cx(h.cell, h.aqi)}>
              <Gauge aqi={now.aqiIn!} tone={at} />
              <span className={s.stackSm} style={{ gap: 'var(--gap-1)' }}>
                <dt className={s.small}>{t('cond.aqi')}</dt>
                <dd style={{ margin: 0, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--gap-2)' }}>
                  <span className={h.bigValue}>{now.aqiIn}<span className={h.unit}>AQI</span></span>
                  <StatusMark tone={at}>{t(`air.band.${at}`)}</StatusMark>
                </dd>
                <span className={cx(s.small, s.row)} style={{ gap: 'var(--gap-1)' }}><MapPin size={16} aria-hidden="true" />{vp.name} · {hhmm(now.ts)}</span>
              </span>
            </div>
            <div className={h.cell}>
              <dt><Snowflake size={16} aria-hidden="true" />{t('cond.feels')}</dt>
              <dd><span className={h.value}>{chill == null ? '–' : `${Math.round(chill)}°C`}</span><StatusMark tone={coldTone}>{t(`cond.cold.${coldTone}`)}</StatusMark></dd>
            </div>
            <div className={h.cell}>
              <dt><Wind size={16} aria-hidden="true" />PM2.5</dt>
              <dd><span className={h.value}>{now.pm25 == null ? '–' : Math.round(now.pm25)}<span className={h.unit}>µg/m³</span></span></dd>
            </div>
            <div className={h.cell}>
              <dt><CloudFog size={16} aria-hidden="true" />{t('home2.fog')}</dt>
              <dd><span className={h.value}>{vis == null ? '–' : `${(vis / 1000).toFixed(1)} km`}</span><StatusMark tone={fogTone}>{t(`cond.fog.${fogTone}`)}</StatusMark></dd>
            </div>
          </dl>
        )
      }}</QueryView>
    </section>
  )
}

/** Worst family level per day for the next 3 days, from the risk timelines, with the day's air range. */
function Forecast({ household }: { household: Household }) {
  const { t, i18n } = useTranslation('citizen')
  const risk = useRisk(household.householdId)
  const air = useAir(useViewPoint(household))
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'
  const ms = risk.data?.members ?? []
  const key = (ts: string) => new Date(ts).toLocaleDateString('en-CA')
  const days = new Map<string, { ts: string; level: Level; score: number; lo?: number; hi?: number }>()
  ms.forEach((m) => m.timeline.forEach((x) => {
    const k = key(x.ts), d = days.get(k)
    days.set(k, d ? { ...d, level: worse(d.level, x.level), score: Math.max(d.score, x.score) } : { ts: x.ts, level: x.level, score: x.score })
  }))
  air.data?.hours.forEach((x) => {
    const d = days.get(key(x.ts))
    if (d && x.aqiIn != null) { d.lo = Math.min(d.lo ?? x.aqiIn, x.aqiIn); d.hi = Math.max(d.hi ?? x.aqiIn, x.aqiIn) }
  })
  const list = [...days.values()].slice(0, 3)
  const pts = list.map((d, i) => [((i + 0.5) / list.length) * 300, 40 - (d.score / 100) * 32] as const)
  return (
    <section className={s.card} aria-labelledby="fc-h">
      <div className={cx(s.row, s.between)}>
        <h2 id="fc-h" className={cx(s.h2, s.row)}><BarChart3 {...icon} color="var(--accent)" />{t('home2.fcTitle')}</h2>
        <InfoTip label={t('home2.fcAbout')}><p>{t('home2.fcNote')}</p></InfoTip>
      </div>
      <QueryView q={risk} lines={4} empty={list.length === 0} emptyTitle={t('home.noMembers')}>{() => (
        <div className={s.stackSm}>
          <ol className={h.days}>
            {list.map((d, i) => (
              <li key={d.ts} className={h.day}>
                <span className={s.small}>{i === 0 ? t('home2.today') : new Date(d.ts).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <LevelBadge level={d.level} />
                {d.hi != null && <span className={cx(s.small, s.num)}>AQI {d.lo === d.hi ? d.hi : `${d.lo}–${d.hi}`}</span>}
              </li>
            ))}
          </ol>
          {pts.length > 1 && (
            <svg className={h.line} viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={pts.map((p) => p.join(',')).join(' ')} />
              {pts.map(([x, y], i) => <circle key={x} className={cx(h.dot, s[list[i].level])} cx={x} cy={y} r="5" />)}
            </svg>
          )}
          {ms[0] && <Link to={`member/${ms[0].memberId}`} className={s.link}>{t('home.timeline')}<ChevronRight {...icon} /></Link>}
        </div>
      )}</QueryView>
    </section>
  )
}

/** General winter advice for everyone at home, from the recommendations service. */
function Advisory({ household }: { household: Household }) {
  const { t, i18n } = useTranslation('citizen')
  const q = useRecommendations(household.householdId, i18n.language)
  return (
    <section className={cx(s.card, h.advisory)} aria-labelledby="adv-h">
      <h2 id="adv-h" className={cx(s.h2, s.row)}><ShieldAlert {...icon} color="var(--accent)" />{t('home2.advTitle')}</h2>
      <QueryView q={q} lines={3} empty={!!q.data && q.data.general.length === 0} emptyTitle={t('recs.emptyTitle')} emptyText={t('recs.emptyText')}>{() => (
        <ul className={s.bullets}>{q.data!.general.slice(0, 3).map((g) => <li key={g} className={s.body}>{g}</li>)}</ul>
      )}</QueryView>
      <Link to="saathi" className={s.link}>{t('recs.ask')}<ArrowRight {...icon} /></Link>
    </section>
  )
}

function QuickAccess({ planTo }: { planTo: string }) {
  const { t } = useTranslation('citizen')
  const items = [
    { to: 'household', I: Users, k: 'family' },
    { to: 'help', I: Building2, k: 'hosp' },
    { to: planTo, I: CalendarDays, k: 'plan' },
    { to: 'sos', I: OctagonAlert, k: 'sos' },
  ]
  return (
    <section className={s.stack} aria-labelledby="qa-h">
      <h2 id="qa-h" className={s.h2}>{t('home2.qaTitle')}</h2>
      <ul className={h.quick}>
        {items.map(({ to, I, k }) => (
          <li key={k}>
            <Link to={to} className={cx(h.qa, k === 'sos' && h.qaSos)}>
              <I className={h.qaIcon} size={24} strokeWidth={1.75} aria-hidden="true" />
              <span className={h.qaTitle}>{t(`home2.qa.${k}`)}</span>
              <ArrowRight className={h.qaArrow} {...icon} />
              <span className={s.small}>{t(`home2.qa.${k}Text`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function Home({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const risk = useRisk(household.householdId)
  const vp = useViewPoint(household)
  const ms = risk.data?.members ?? []
  const coPeak = Math.max(0, ...ms.flatMap((m) => m.timeline.slice(0, 12).map((x) => x.hazards.co)))
  const lv = ms.length ? ms.map((m) => m.now.level).reduce(worse) : null
  return (
    <div className={s.page} style={{ gap: 'var(--gap-6)' }}>
      <div>
        <section className={h.hero} aria-labelledby="home-h">
          <HeroArt />
          <div className={h.heroText}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 id="home-h" className={h.title}>{household.name ? `${greeting(t)}, ${household.name}` : greeting(t)}</h1><PageAbout /></div>
            <p className={h.sub}>{t('home2.sub')}</p>
            {lv && (
              <span className={s.row} role="status" style={{ gap: 'var(--gap-2)', flexWrap: 'wrap' }}>
                <LevelBadge level={lv} /><span className={s.body}>{t(`hero.${lv}`)}</span>
                {risk.data && <span className={s.small}>{t('home.updated', { time: hhmm(risk.data.generatedAt) })}</span>}
                <Button variant="ghost" size="sm" onClick={() => risk.refetch()} loading={risk.isFetching} aria-label={t('home.refresh')}><RefreshCw {...icon} /></Button>
              </span>
            )}
          </div>
          <div className={h.heroBtns}>
            <a href="#fc-h" className={h.primary}>{t('home2.viewForecast')}<ArrowRight {...icon} /></a>
            <Link to="help" className={h.secondary}>{t('home2.nearby')}</Link>
          </div>
        </section>
        <NowStrip household={household} />
      </div>
      <Warnings household={household} />
      <TonightCo household={household} coPeak={coPeak} />
      <HistoryPrompt household={household} />
      <PlaceSwitcher household={household} />
      {!vp.isHome && <p className={s.small} role="note">{t('place.awayNote')}</p>}
      <div className={h.row2}>
        <Forecast household={household} />
        <Advisory household={household} />
      </div>
      <QuickAccess planTo={ms[0] ? `member/${ms[0].memberId}` : 'household'} />
      <section className={s.stack} aria-labelledby="fam-h">
        <div className={cx(s.row, s.between)}>
          <h2 id="fam-h" className={s.h2}>{t('home.family')}</h2>
          <Link to="household" className={s.link}>{t('home.editFamily')}<ChevronRight {...icon} /></Link>
        </div>
        <QueryView q={risk} lines={4} empty={ms.length === 0} emptyTitle={t('home.noMembers')}>
          {() => (
            <ul className={n.family} style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 20rem), 1fr))' }}>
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
        <Link to="triage" className={s.btnLink} style={{ justifySelf: 'start' }}><Stethoscope {...icon} />{t('triage.entry')}</Link>
      </section>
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
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 className="text-2xl font-bold">{t('timeline.title', { name: m.nickname })}</h1><PageAbout /></div>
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
