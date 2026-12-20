import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUp, Building2, Flame, HeartPulse, Hospital as HospitalIcon, Info, MessageCircle, Mic, MicOff, Phone, RotateCcw, ShieldCheck, Siren, SlidersHorizontal, Sparkles, Thermometer, TriangleAlert, Users, Zap } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'
import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import { cx, icon } from '@/theme/kit'
import { api } from '../shared/api'
import { ago, hhmm, type Hospital, type Household } from './data'
import { useViewPoint } from './Place'
import c from './Saathi.module.css'
import PageAbout from '../shared/PageAbout'

type Lang = 'en' | 'hi' | 'hinglish'
type Tool = 'get_my_risk' | 'find_hospitals' | 'start_sos'
type Hosp = Hospital & { status?: 'ok' | 'filling' | 'nearFull' | 'stale' }
type ChatReply = {
  reply: string; lang: Lang; emergency: boolean; toolsUsed: Tool[]
  hospitals: Hosp[]; sosDraft: { memberId: string; nickname: string; type: string } | null; audioUrl: string | null
}
type Msg = { role: 'user' | 'assistant'; text: string; at: string; r?: ChatReply }

const speechLang = (l: string) => (l === 'en' ? 'en-IN' : 'hi-IN')
const small = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const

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

function HospitalCard({ h }: { h: Hosp }) {
  const { t, i18n } = useTranslation('citizen')
  const cap = h.capacity
  const stale = h.status === 'stale'
  return (
    <li className={c.hosp}>
      <div className={c.hospHead}>
        <p className={c.hospName}>{h.name}</p>
        {h.distanceKm != null && <span className={c.km}>{t('help.km', { km: h.distanceKm.toFixed(1) })}</span>}
      </div>
      <p className={c.cap}>{cap
        ? <>{t('saathi.beds', { n: cap.bedsFree })} · {t('saathi.icu', { n: cap.icuFree })} · {t(`saathi.oxygen.${cap.oxygenStatus}`)}</>
        : t('help.noCapacity')}</p>
      {cap && <p className={cx(c.fresh, stale && c.stale)}>{stale && <TriangleAlert {...small} />}{t(stale ? 'saathi.staleAt' : 'saathi.updated', { ago: ago(cap.lastShiftUpdate, i18n.language) })}</p>}
      <a href={`tel:${h.phone ?? h.emergencyPhone}`} className={c.call}><Phone {...small} />{t('help.call')}</a>
    </li>
  )
}

function Emergency({ r }: { r: ChatReply }) {
  const { t } = useTranslation('citizen')
  const sos = r.sosDraft ? `/citizen/sos?member=${r.sosDraft.memberId}&type=${r.sosDraft.type}` : '/citizen/sos'
  return (
    <div role="alert" className={c.emergency}>
      <p className={c.emTitle}><Siren {...icon} />{t('saathi.emergencyTitle')}</p>
      <p>{t('saathi.emergencyText')}</p>
      <div className={c.emRow}>
        <a href="tel:108" className={c.emCall}><Phone {...icon} />{t('sos.call108')}</a>
        <a href="tel:112" className={c.emGhost}>{t('sos.call112')}</a>
      </div>
      <Link to={sos} className={c.emGhost}><Siren {...small} />{t('saathi.alertHospital')}</Link>
    </div>
  )
}

export default function Saathi({ household }: { household: Household }) {
  const { t, i18n } = useTranslation('citizen')
  const vp = useViewPoint(household)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [voice, setVoice] = useState(false)
  const [listening, setListening] = useState(false)
  const [about, setAbout] = useState(false)
  const rec = useRef<Recognizer | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLOListElement>(null)

  const send = useMutation({
    // The server always uses home; lat/lon only goes when the family is looking at another area.
    mutationFn: (q: string) => api<ChatReply>('/saathi/chat', {
      method: 'POST',
      body: JSON.stringify({ text: q, lang: i18n.language, voice, history: msgs.slice(-10).map(({ role, text }) => ({ role, text })),
        ...(vp.isHome ? {} : { lat: vp.lat, lon: vp.lon }) }),
    }),
    onSuccess: (r) => {
      setMsgs((m) => [...m, { role: 'assistant', text: r.reply, at: new Date().toISOString(), r }])
      if (voice || r.emergency) say(r)
    },
  })
  // A new answer scrolls to its start (an emergency card must be seen first); anything else to the bottom.
  useEffect(() => {
    const lastLi = list.current?.lastElementChild
    if (msgs.at(-1)?.role === 'assistant' && lastLi) lastLi.scrollIntoView?.({ block: 'start' })
    else end.current?.scrollIntoView?.({ block: 'end' })
  }, [msgs, send.isPending, send.isError])

  const ask = (q: string) => {
    q = q.trim()
    if (!q || send.isPending) return
    setMsgs((m) => [...m, { role: 'user', text: q, at: new Date().toISOString() }])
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
  const caps = [
    { I: MessageCircle, k: 'guide' }, { I: Building2, k: 'care' }, { I: Users, k: 'family' }, { I: ShieldCheck, k: 'safe' },
  ] as const
  const cards = [
    { I: HeartPulse, k: 'breath' }, { I: Thermometer, k: 'fever' }, { I: Flame, k: 'smoke' }, { I: HospitalIcon, k: 'hosp' },
  ] as const
  const tries = t('ub.saathi.try', { returnObjects: true }) as string[]
  const last = msgs.at(-1)
  const follow = last?.r && !last.r.emergency
    ? t(last.r.toolsUsed.includes('find_hospitals') ? 'saathi.follow.hospitals' : 'saathi.follow.risk', { returnObjects: true }) as string[]
    : []
  const started = msgs.length > 0

  return (
    <section className={c.page}>
      <div className={c.topbar}>
        <DropdownMenu label={t('saathi.settings')} icon={<SlidersHorizontal size={16} strokeWidth={1.75} />} items={[
          { label: t('saathi.about'), onSelect: () => setAbout(true) },
          { label: t(voice ? 'saathi.speakOff' : 'saathi.speakOn'), onSelect: () => setVoice((v) => !v) },
          ...(started ? [{ label: t('saathi.clear'), onSelect: () => { setMsgs([]); send.reset() }, separatorBefore: true }] : []),
        ]} />
        <Link to="/citizen/sos" className={c.sosPill}><Siren {...small} />{t('sos.button')}</Link>
      </div>

      <header className={cx(c.hero, started && c.heroSmall)}>
        <span className={c.avatar} aria-hidden="true"><Sparkles size={started ? 20 : 28} strokeWidth={1.75} /></span>
        <div className={c.titleRow}>
          <h1 className={c.title}>{t('ub.saathi.title')}</h1>
          <span className={c.beta}>{t('ub.saathi.beta')}</span>
          <PageAbout />
        </div>
        <p className={c.sub}>{started ? t(vp.isHome ? 'saathi.home' : 'saathi.away', { place: vp.name }) : t('ub.saathi.sub')}</p>
        {!started && (
          <ul className={c.caps}>
            {caps.map(({ I, k }) => <li key={k}><I size={20} strokeWidth={1.75} aria-hidden="true" />{t(`ub.saathi.caps.${k}`)}</li>)}
          </ul>
        )}
      </header>

      <Dialog open={about} onOpenChange={setAbout}>
        <DialogContent title={t('saathi.about')} description={t('saathi.aboutText')}>
          <p className={c.note}>{t('saathi.notAdvice')}</p>
        </DialogContent>
      </Dialog>

      <div className={c.thread}>
        {!started && (
          <div className={c.welcome}>
            <div className={c.greet}>
              <span className={c.greetAvatar} aria-hidden="true"><Sparkles size={22} strokeWidth={1.75} /></span>
              <div className={c.greetBubble}>
                <p className={c.hello}>{t('ub.saathi.hello')}</p>
                <p className={c.helloSub}>{t('ub.saathi.helloSub')}</p>
              </div>
            </div>
            <ul className={c.cards}>
              {cards.map(({ I, k }) => (
                <li key={k}>
                  <button type="button" className={c.card} data-k={k} onClick={() => ask(t(`ub.saathi.cards.${k}.ask`))}>
                    <span className={c.cardIc} aria-hidden="true"><I size={22} strokeWidth={1.75} /></span>
                    <span className={c.cardTitle}>{t(`ub.saathi.cards.${k}.title`)}<ArrowRight {...small} /></span>
                    <span className={c.cardText}>{t(`ub.saathi.cards.${k}.text`)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <h2 className={c.tryHead}><Zap size={20} strokeWidth={1.75} aria-hidden="true" />{t('ub.saathi.tryTitle')}</h2>
            <ul className={c.topics} aria-label={t('saathi.topicsLabel')}>
              {tries.map((q) => <li key={q}><button type="button" className={c.chip} onClick={() => ask(q)}>“{q}”</button></li>)}
            </ul>
          </div>
        )}

        <ol ref={list} aria-live="polite" className={c.list}>
          {msgs.map((m, i) => (
            <li key={i} className={m.role === 'user' ? c.rowUser : c.rowBot}>
              {m.role === 'assistant' && <span className={c.miniAvatar} aria-hidden="true"><Sparkles size={14} strokeWidth={1.75} /></span>}
              <div className={c.stack}>
                {m.r?.emergency && <Emergency r={m.r} />}
                <div className={m.role === 'user' ? c.bubbleUser : c.bubbleBot}>
                  <span className={c.srOnly}>{m.role === 'user' ? t('saathi.you') : t('saathi.bot')}: </span>
                  <p className={c.msgText}>{m.text}</p>
                </div>
                {m.r?.sosDraft && !m.r.emergency && <Link to={`/citizen/sos?member=${m.r.sosDraft.memberId}&type=${m.r.sosDraft.type}`} className={c.sosAction}><Siren {...small} />{t('saathi.alertHospital')}</Link>}
                {m.r && m.r.hospitals.length > 0 && <ul className={c.hosps}>{m.r.hospitals.map((h) => <HospitalCard key={h.hospitalId} h={h} />)}</ul>}
                <time className={c.time} dateTime={m.at}>{hhmm(m.at)}</time>
              </div>
            </li>
          ))}
          {send.isPending && (
            <li className={c.rowBot}>
              <span className={c.miniAvatar} aria-hidden="true"><Sparkles size={14} strokeWidth={1.75} /></span>
              <div role="status" className={c.typing}><span className={c.srOnly}>{t('saathi.sending')}</span><i /><i /><i /></div>
            </li>
          )}
        </ol>

        {send.isError && (
          <div role="alert" className={c.error}>
            <p>{t('saathi.failed')}</p>
            <button type="button" className={c.retry} onClick={() => send.variables && send.mutate(send.variables)}><RotateCcw {...small} />{t('retry')}</button>
          </div>
        )}
        {follow.length > 0 && !send.isPending && (
          <ul className={c.follow} aria-label={t('saathi.topicsLabel')}>
            {follow.map((q) => <li key={q}><button type="button" className={c.chip} onClick={() => ask(q)}>{q}</button></li>)}
          </ul>
        )}
        <div ref={end} />
      </div>

      <form className={c.composer} onSubmit={(e) => { e.preventDefault(); ask(text) }}>
        {listening && <p role="status" className={c.listening}>{t('saathi.listening')}</p>}
        <div className={c.field}>
          <label className={c.srOnly} htmlFor="saathi-input">{t('ub.saathi.placeholder')}</label>
          <textarea id="saathi-input" className={c.input} rows={1} maxLength={500} value={text} placeholder={t('ub.saathi.placeholder')}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(text) } }} />
          {RecognitionCtor && (
            <button type="button" className={c.iconBtn} aria-pressed={listening} aria-label={t(listening ? 'saathi.micStop' : 'saathi.micStart')} onClick={toggleMic}>
              {listening ? <MicOff {...icon} /> : <Mic {...icon} />}
            </button>
          )}
          <button type="submit" className={c.sendBtn} aria-label={t('saathi.send')} disabled={send.isPending}><ArrowUp {...icon} /></button>
        </div>
        <p className={c.disclaimer}><Info size={14} strokeWidth={1.75} aria-hidden="true" />{t('ub.saathi.disclaimer')} <Link to="/citizen/sos" className={c.discSos}>{t('sos.button')}</Link>.</p>
      </form>
    </section>
  )
}
