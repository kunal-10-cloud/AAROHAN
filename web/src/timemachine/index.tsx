import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import './i18n'
import { api } from '../shared/api'

type Level = 'safe' | 'caution' | 'high' | 'danger'
type Hour = { ts: string; score: number; level: Level; top: string; aqiIn: number | null; windChillC: number; visibilityM: number | null }
type DistrictReplay = { districtId: string; peakAt: string; peakScore: number; warnedAt: string | null; leadHours: number | null; status?: 'warned' | 'missed'; dangerHours?: number; hours: Hour[] }
type ReplayEvent = { eventId: string; title: string; from: string; to: string; whatHappened: string; sourceUrl: string; verified: boolean; districtIds: string[] }
type Replay = { event: ReplayEvent; coreVersion: string; districts: DistrictReplay[] }

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand'
const btn = `inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-semibold ${focus}`
const BAR: Record<Level, string> = { safe: 'bg-emerald-600', caution: 'bg-amber-400', high: 'bg-orange-600', danger: 'bg-red-700' }
const fmt = (iso: string, lng: string) => new Date(iso).toLocaleString(lng === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })

export default function TimeMachine() {
  const { t, i18n } = useTranslation('timemachine')
  const evq = useQuery({ queryKey: ['replayEvents'], queryFn: () => api<{ events: ReplayEvent[] }>('/replay/events') })
  const [eventId, setEventId] = useState('')
  const id = eventId || (evq.data?.events.find((e) => e.eventId.includes('coldwave')) ?? evq.data?.events[0])?.eventId || ''
  const rq = useQuery({ queryKey: ['replay', id], queryFn: () => api<Replay>(`/replay?eventId=${id}`), enabled: !!id })
  const [di, setDi] = useState(0)
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const d = rq.data?.districts[di] ?? rq.data?.districts[0]
  const n = d?.hours.length ?? 0

  useEffect(() => { setI(0); setPlaying(false) }, [id, di])
  useEffect(() => {
    if (!playing) return
    const h = setInterval(() => setI((x) => (x + 1 < n ? x + 1 : (setPlaying(false), x))), 60)
    return () => clearInterval(h)
  }, [playing, n])

  const q = rq.isFetched ? rq : evq
  if (q.isLoading) return <p role="status">{t('loading')}</p>
  if (q.isError) return <p role="alert" className="text-red-800">{t('error')} <button className={`${btn} underline`} onClick={() => q.refetch()}>{t('retry')}</button></p>

  const h = d?.hours[Math.min(i, n - 1)]
  const idx = (ts: string | null) => (ts ? d!.hours.findIndex((x) => x.ts === ts) : -1)
  const warnI = d ? idx(d.warnedAt) : -1
  const peakI = d ? idx(d.peakAt) : -1
  const ev = rq.data?.event

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col text-sm font-medium">{t('event')}
          <select value={id} onChange={(e) => { setEventId(e.target.value); setDi(0) }} className={`min-h-11 rounded-lg border border-stone-300 bg-white px-2 text-base ${focus}`}>
            {evq.data?.events.map((e) => <option key={e.eventId} value={e.eventId}>{e.title}</option>)}
          </select>
        </label>
        {rq.data && (
          <div role="group" aria-label={t('district')} className="flex flex-wrap items-end gap-2">
            {rq.data.districts.map((x, k) => (
              <button key={x.districtId} type="button" aria-pressed={k === di} onClick={() => setDi(k)}
                className={`${btn} border-2 border-amber-700 ${k === di ? 'bg-amber-700 text-white' : 'text-amber-900'}`}>{x.districtId}</button>
            ))}
          </div>
        )}
      </div>

      {ev && (
        <section className="rounded-card border border-line bg-white shadow-card p-4">
          <p>{ev.whatHappened}</p>
          <p className="mt-1 text-sm"><a href={ev.sourceUrl} target="_blank" rel="noreferrer" className="text-amber-900 underline">{t('source')}</a> · {ev.verified ? t('verified') : t('unverified')}</p>
        </section>
      )}

      {d && h && (
        <>
          <p className={`rounded-2xl p-4 text-lg font-bold ${d.warnedAt ? 'bg-red-50 text-red-900' : 'bg-stone-100'}`} role="status">
            {d.warnedAt ? t('warned', { time: fmt(d.warnedAt, i18n.language), hours: d.leadHours }) : t('notWarned')}
            <span className="block text-sm font-normal">{t('peak', { score: d.peakScore, time: fmt(d.peakAt, i18n.language) })}</span>
            {d.warnedAt && d.dangerHours != null && <span className="block text-sm font-normal">{t('alarmLoad', { n: d.dangerHours })}</span>}
          </p>

          <div className="relative flex h-28 items-end gap-px rounded-card border border-line bg-white p-1" aria-hidden="true">
            {d.hours.map((x, k) => (
              <div key={x.ts} onClick={() => setI(k)} title={x.ts}
                className={`flex-1 cursor-pointer ${BAR[x.level]} ${k === i ? 'outline-2 outline-stone-900' : ''} ${k === warnI || k === peakI ? 'ring-2 ring-sky-500' : ''}`}
                style={{ height: `${Math.max(x.score, 2)}%` }} />
            ))}
          </div>
          <div className="flex items-center gap-3">
            <button type="button" className={`${btn} bg-amber-700 text-white`} onClick={() => { if (i >= n - 1) setI(0); setPlaying((p) => !p) }}>{playing ? t('pause') : t('play')}</button>
            <label className="flex-1 text-sm">
              <span className="sr-only">{t('timeline')}</span>
              <input type="range" min={0} max={n - 1} value={i} onChange={(e) => { setPlaying(false); setI(Number(e.target.value)) }}
                aria-valuetext={fmt(h.ts, i18n.language)} className={`w-full accent-amber-700 ${focus}`} />
            </label>
          </div>
          <p className="text-sm text-stone-600">
            {warnI >= 0 && <button type="button" className="mr-3 underline" onClick={() => setI(warnI)}>{t('warnMark')}</button>}
            {peakI >= 0 && <button type="button" className="underline" onClick={() => setI(peakI)}>{t('peakMark')}</button>}
          </p>

          <dl className="grid grid-cols-2 gap-2 rounded-card border border-line bg-white shadow-card p-4 sm:grid-cols-3">
            <div className="col-span-2 sm:col-span-3 font-semibold">{fmt(h.ts, i18n.language)}</div>
            <div><dt className="text-sm">{t('score')}</dt><dd className="text-2xl font-bold">{h.score}</dd></div>
            <div><dt className="text-sm">{t('level')}</dt><dd className="text-xl font-bold">{t(h.level)}</dd></div>
            <div><dt className="text-sm">{t('top')}</dt><dd className="text-xl">{t(h.top)}</dd></div>
            <div><dt className="text-sm">{t('aqi')}</dt><dd>{h.aqiIn ?? '–'}</dd></div>
            <div><dt className="text-sm">{t('chill')}</dt><dd>{h.windChillC}</dd></div>
            <div><dt className="text-sm">{t('vis')}</dt><dd>{h.visibilityM ?? '–'}</dd></div>
          </dl>
          <p className="text-sm text-stone-600">{t('limitation', { version: rq.data!.coreVersion })}</p>
        </>
      )}
    </div>
  )
}
