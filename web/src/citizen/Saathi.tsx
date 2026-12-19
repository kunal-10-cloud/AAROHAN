import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { api } from '../shared/api'
import { btnGhost, btnPrimary, focus, getPosition, input, type Hospital } from './data'

type Lang = 'en' | 'hi' | 'hinglish'
type ChatReply = {
  reply: string; lang: Lang; emergency: boolean; toolsUsed: string[]
  hospitals: Hospital[]; sosDraft: { memberId: string; nickname: string; type: string } | null; audioUrl: string | null
}
type Msg = { role: 'user' | 'assistant'; text: string; r?: ChatReply }

const speechLang = (l: string) => (l === 'en' ? 'en-IN' : 'hi-IN')

/* Web Speech API recogniser; not in TS's DOM lib, so typed loosely. */
type Recognizer = { lang: string; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null }
const Recognition = (window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer })
const RecognitionCtor = Recognition.SpeechRecognition ?? Recognition.webkitSpeechRecognition

function say(r: ChatReply) {
  if (r.audioUrl) { new Audio(r.audioUrl).play().catch(() => {}); return }
  if (!('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(r.reply)
  u.lang = speechLang(r.lang)
  speechSynthesis.cancel()
  speechSynthesis.speak(u)
}

function HospitalCard({ h }: { h: Hospital }) {
  const { t } = useTranslation('citizen')
  return (
    <li className="rounded-xl border border-amber-200 bg-white p-3">
      <p className="font-bold">{h.name}</p>
      <p className="text-sm text-stone-700">
        {h.distanceKm != null && <>{t('help.km', { km: h.distanceKm.toFixed(1) })} · </>}
        {h.capacity ? t('saathi.icu', { n: h.capacity.icuFree }) : t('help.noCapacity')}
      </p>
      <a href={`tel:${h.phone ?? h.emergencyPhone}`} className={`${btnPrimary} mt-2 w-full`}>{t('help.call')}</a>
    </li>
  )
}

export default function Saathi() {
  const { t, i18n } = useTranslation('citizen')
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [voice, setVoice] = useState(false)
  const [listening, setListening] = useState(false)
  const [pos, setPos] = useState<{ lat: number; lon: number } | null>(null)
  const rec = useRef<Recognizer | null>(null)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { getPosition().then(setPos) }, [])
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'end' }) }, [msgs])

  const send = useMutation({
    mutationFn: (q: string) => api<ChatReply>('/saathi/chat', {
      method: 'POST',
      body: JSON.stringify({ text: q, lang: i18n.language, voice, history: msgs.slice(-10).map(({ role, text }) => ({ role, text })), ...(pos ?? {}) }),
    }),
    onSuccess: (r) => {
      setMsgs((m) => [...m, { role: 'assistant', text: r.reply, r }])
      if (voice || r.emergency) say(r)
    },
  })
  const ask = (q: string) => {
    q = q.trim()
    if (!q || send.isPending) return
    setMsgs((m) => [...m, { role: 'user', text: q }])
    setText('')
    send.mutate(q)
  }
  const toggleMic = () => {
    if (listening) { rec.current?.stop(); return }
    if (!RecognitionCtor) return
    const r = new RecognitionCtor()
    r.lang = speechLang(i18n.language)
    r.interimResults = true
    r.onresult = (e) => setText(Array.from(e.results).map((x) => x[0].transcript).join(' '))
    r.onend = () => setListening(false)
    rec.current = r
    r.start()
    setListening(true)
  }
  const chips = t('saathi.chips', { returnObjects: true }) as string[]

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">{t('saathi.title')}</h1>
      <p className="text-stone-700">{t('saathi.intro')}</p>
      <ol aria-live="polite" className="space-y-3">
        {msgs.map((m, i) => (
          <li key={i} className={m.role === 'user' ? 'ml-8 rounded-2xl bg-amber-100 p-3' : 'mr-4 space-y-2 rounded-2xl border border-amber-200 bg-white p-3'}>
            <span className="sr-only">{m.role === 'user' ? t('saathi.you') : t('saathi.bot')}: </span>
            {m.r?.emergency && (
              <div role="alert" className="space-y-2 rounded-xl bg-red-700 p-3 text-white">
                <p className="text-lg font-extrabold">{t('saathi.emergencyTitle')}</p>
                <div className="flex flex-wrap gap-2">
                  <a href="tel:112" className={`${btn112} flex-1`}>{t('sos.call112')}</a>
                  <a href="tel:108" className={`${btn112} flex-1`}>{t('sos.call108')}</a>
                </div>
                <Link to="/citizen/sos" className={`${btn112} w-full`}>{t('saathi.alertHospital')}</Link>
              </div>
            )}
            <p className="whitespace-pre-line">{m.text}</p>
            {m.r?.sosDraft && <Link to={`/citizen/sos?member=${m.r.sosDraft.memberId}&type=${m.r.sosDraft.type}`} className={`${btnPrimary} w-full`}>{t('saathi.alertHospital')}</Link>}
            {m.r && m.r.hospitals.length > 0 && <ul className="space-y-2">{m.r.hospitals.map((h) => <HospitalCard key={h.hospitalId} h={h} />)}</ul>}
          </li>
        ))}
      </ol>
      {send.isPending && <p role="status" className="text-stone-600">{t('saathi.sending')}</p>}
      {send.isError && <p role="alert" className="text-red-800">{t('error')}</p>}
      <div ref={end} />
      <div className="flex flex-wrap gap-2">
        {chips.map((c) => <button key={c} type="button" className={btnGhost} onClick={() => ask(c)}>{c}</button>)}
      </div>
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); ask(text) }}>
        <label className="block">
          <span className="sr-only">{t('saathi.placeholder')}</span>
          <textarea className={`${input} min-h-20 py-2`} rows={2} maxLength={500} value={text} placeholder={t('saathi.placeholder')}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(text) } }} />
        </label>
        {listening && <p role="status" className="text-sm text-stone-700">{t('saathi.listening')}</p>}
        <div className="flex gap-2">
          {RecognitionCtor
            ? <button type="button" aria-pressed={listening} className={`${btnGhost} flex-1`} onClick={toggleMic}>
                <span aria-hidden="true">🎤 </span>{listening ? t('saathi.micStop') : t('saathi.micStart')}
              </button>
            : <p className="flex-1 text-sm text-stone-600">{t('saathi.noMic')}</p>}
          <button type="submit" className={`${btnPrimary} flex-1`} disabled={!text.trim() || send.isPending}>{t('saathi.send')}</button>
        </div>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className={`size-5 ${focus}`} checked={voice} onChange={(e) => setVoice(e.target.checked)} />
          {t('saathi.speak')}
        </label>
      </form>
      <p className="text-xs text-stone-600">{t('saathi.notAdvice')}</p>
    </section>
  )
}

const btn112 = `inline-flex min-h-11 items-center justify-center rounded-xl bg-white px-4 font-bold text-red-800 ${focus}`
