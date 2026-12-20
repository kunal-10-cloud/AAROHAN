import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { api } from '../shared/api'
import { LEVEL_STYLE, btnGhost, focus, hhmm, useRisk, type Hazards, type Household, type Level, type MemberRisk } from './data'
import { reasonText } from './i18n'
import { Status } from './forms'
import CareBanner from './CareAccess'
import { RisingCard, TimeMachineTeaser } from './Insights'
import { AreaToday, HistoryLine } from './SaathiAdvice'

const RANK: Record<Level, number> = { safe: 0, caution: 1, high: 2, danger: 3 }
const dayHour = (ts: string, lang: string) =>
  new Date(ts).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', hour: 'numeric', timeZone: 'Asia/Kolkata' })

export function LevelBadge({ level }: { level: Level }) {
  const { t } = useTranslation('citizen')
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border-2 px-3 py-1 text-sm font-bold ${LEVEL_STYLE[level].box}`}>
      <span aria-hidden="true">{LEVEL_STYLE[level].icon}</span>{t(`level.${level}`)}
    </span>
  )
}

// 8a CO night guard: warn when any member's CO hazard is raised between 20:00 and 06:00 in the next 24 h.
function TonightCard({ members }: { members: MemberRisk[] }) {
  const { t } = useTranslation('citizen')
  const night = (ts: string) => { const h = Number(ts.slice(11, 13)); return h >= 20 || h < 6 }
  const co = Math.max(0, ...members.flatMap((m) => m.timeline.slice(0, 24).filter((p) => night(p.ts)).map((p) => p.hazards.co)))
  if (co < 50) return null
  return (
    <section aria-labelledby="tonight" className={`rounded-2xl border-2 p-4 ${co >= 100 ? 'border-red-700 bg-red-50' : 'border-amber-600 bg-amber-50'}`}>
      <p className="text-xs font-bold uppercase tracking-wide text-stone-700">{t('tonight.kicker')}</p>
      <h2 id="tonight" className="mt-1 text-lg font-bold">{co >= 100 ? '⚠ ' : ''}{t(co >= 100 ? 'tonight.titleDanger' : 'tonight.title')}</h2>
      <p className="mt-1 text-stone-800">{t('tonight.body')}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {(t('tonight.steps', { returnObjects: true }) as string[]).map((x) => <li key={x}>{x}</li>)}
      </ul>
    </section>
  )
}

export default function Home({ household }: { household: Household }) {
  const { t, i18n } = useTranslation('citizen')
  const risk = useRisk(household.householdId)
  // R-05 plain-language advice; the card still works without it.
  const advice = useQuery({
    queryKey: ['advice', household.householdId, i18n.language],
    queryFn: () => api<{ members: { memberId: string; advice: string[] }[] }>(`/households/${household.householdId}/advice?lang=${i18n.language}`),
  })
  if (!risk.data) return <Status q={risk} />
  const ms = risk.data.members
  const atRisk = ms.filter((m) => m.now.level === 'high' || m.now.level === 'danger').length
  return (
    <section className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{t('home.title')}</h1>
          <p className="font-medium text-stone-800">{t('home.summary', { count: atRisk, total: ms.length })}</p>
          <p className="text-sm text-stone-600">{t('home.updated', { time: hhmm(risk.data.generatedAt) })}</p>
        </div>
        <button className={btnGhost} onClick={() => risk.refetch()} disabled={risk.isFetching}>{t('home.refresh')}</button>
      </div>
      <AreaToday districtId={household.districtId} />
      <CareBanner household={household} />
      <RisingCard household={household} />
      <TonightCard members={ms} />
      <Link to="triage" className={`${btnGhost} w-full`}>{t('triage.entry')}</Link>
      {ms.length === 0 && <p>{t('home.noMembers')}</p>}
      {ms.map((m) => (
        <article key={m.memberId} className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm" aria-labelledby={`m-${m.memberId}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id={`m-${m.memberId}`} className="text-xl font-bold">{m.nickname}</h2>
            <LevelBadge level={m.now.level} />
          </div>
          <HistoryLine member={household.members.find((x) => x.memberId === m.memberId)} />
          <p className="mt-1 text-sm text-stone-700">{t('home.score', { score: m.now.score })}{!(m.peak.level && RANK[m.peak.level] > RANK[m.now.level]) && <> · {t('home.top', { hazard: t(`hazard.${m.now.top}`) })}</>}</p>
          {m.peak.level && m.peak.top && RANK[m.peak.level] > RANK[m.now.level] && (
            <p className={`mt-2 rounded-lg border-2 px-3 py-2 font-semibold ${LEVEL_STYLE[m.peak.level].box}`}>
              {t('home.peakAhead', { level: t(`level.${m.peak.level}`), when: dayHour(m.peak.ts, i18n.language), hazard: t(`hazard.${m.peak.top}`) })}
            </p>
          )}
          {advice.data?.members.find((a) => a.memberId === m.memberId)?.advice.map((a) => <p key={a} className="mt-2 text-stone-800">{a}</p>)}
          {m.actions.length > 0 && (
            <>
              <h3 className="mt-3 font-semibold">{t('home.actions')}</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {[...m.actions].sort((a, b) => a.priority - b.priority).slice(0, 3).map((a) => <li key={a.id}>{a.text}</li>)}
              </ul>
            </>
          )}
          {m.why.length > 0 && (
            <details className="mt-3">
              <summary className={`inline-flex min-h-11 cursor-pointer items-center font-semibold text-amber-800 ${focus}`}>{t('home.why')}</summary>
              <ul className="list-disc space-y-1 pl-5 text-stone-700">{m.why.map((w) => <li key={w}>{reasonText(t, w)}</li>)}</ul>
            </details>
          )}
          <Link to={`member/${m.memberId}`} className={`${btnGhost} mt-3 w-full`}>{t('home.timeline')}</Link>
          {CHILD_BANDS.has(household.members.find((x) => x.memberId === m.memberId)?.ageBand ?? '') && (
            <Link to={`triage/${m.memberId}`} className={`${btnGhost} mt-2 w-full`}>{t('triage.entryFor', { name: m.nickname })}</Link>
          )}
        </article>
      ))}
      <TimeMachineTeaser />
    </section>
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
