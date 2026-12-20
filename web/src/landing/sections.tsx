// Landing sections below the hero. Entrances use whileInView once; scroll-linked parts use useScroll.
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, animate, motion, useInView, useMotionValueEvent, useScroll, useTransform, type MotionValue } from 'motion/react'
import { Languages, Lock, MapPin, Minus, Plus, Siren } from 'lucide-react'
import { DISTRICTS } from '../citizen/data'
import { EASE, cx, Eyebrow, FamilyMock, FormMock, HoursMock, LangPills, Phone, PillLink, RISK_BG, Rise, type Risk } from './bits'

// From GET /replay?eventId=north-india-coldwave-jan-2024, UP-KNP leadHours (the value main's landing has always shown).
const KANPUR_LEAD_HOURS = 47
const wrap = 'mx-auto max-w-[1120px] px-5'
const h2 = 'text-[36px] leading-[1.02] font-semibold tracking-[-0.04em] text-balance sm:text-[56px]'

/* ---------- districts marquee ---------- */

export function Districts() {
  const { t } = useTranslation('landing')
  const names = DISTRICTS.map((d) => d.name)
  return (
    <section aria-label={t('districts')} className="py-14">
      <p className="text-center text-[13px] font-medium text-stone">{t('districts')}</p>
      <div className="lp-marquee-wrap relative mt-6 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
        <div className="lp-marquee flex w-max gap-12">
          {[...names, ...names].map((n, i) => (
            <span key={i} aria-hidden={i >= names.length} className="text-[22px] font-semibold tracking-[-0.03em] whitespace-nowrap text-coal/35 transition-colors hover:text-coal">{n}</span>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------- statement: words light up with scroll ---------- */

export function Statement() {
  const { t } = useTranslation('landing')
  const ref = useRef<HTMLParagraphElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.85', 'end 0.45'] })
  const words = t('statement').split(' ')
  return (
    <section className={cx(wrap, 'py-24 sm:py-36')}>
      <p ref={ref} aria-label={t('statement')} className="max-w-[24ch] text-[32px] leading-[1.12] font-semibold tracking-[-0.035em] sm:text-[52px]">
        {words.map((w, i) => <Word key={i} p={scrollYProgress} range={[i / words.length, (i + 1.5) / words.length]}>{w}</Word>)}
      </p>
    </section>
  )
}

function Word({ p, range, children }: { p: MotionValue<number>; range: [number, number]; children: string }) {
  const opacity = useTransform(p, range, [0.14, 1])
  return <motion.span aria-hidden style={{ opacity }}>{children} </motion.span>
}

/* ---------- product bento ---------- */

function Card({ className, children, i = 0 }: { className?: string; children: React.ReactNode; i?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <motion.article ref={ref}
      initial={{ opacity: 0, y: 32 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -10% 0px' }} transition={{ duration: 0.9, delay: i * 0.08 }}
      onPointerMove={(e) => {
        const r = ref.current!.getBoundingClientRect()
        ref.current!.style.setProperty('--mx', `${e.clientX - r.left}px`)
        ref.current!.style.setProperty('--my', `${e.clientY - r.top}px`)
      }}
      className={cx('group relative overflow-hidden rounded-[28px] bg-white p-7 ring-1 ring-coal/5 transition-shadow duration-500 hover:shadow-[0_30px_60px_-30px_rgb(14_15_17/.3)]', className)}>
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{ background: 'radial-gradient(420px circle at var(--mx) var(--my), rgb(185 211 238 / .35), transparent 60%)' }} />
      <div className="relative flex h-full flex-col">{children}</div>
    </motion.article>
  )
}

function CardText({ title, body }: { title: string; body: string }) {
  return (
    <div className="mt-auto pt-6">
      <h3 className="text-[21px] leading-tight font-semibold tracking-[-0.025em]">{title}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-coal-2">{body}</p>
    </div>
  )
}

const ROWS: { id: string; cells: Risk[] }[] = [
  { id: 'dadi', cells: ['caution', 'high', 'high', 'danger', 'danger', 'danger', 'high', 'high', 'danger', 'danger', 'high', 'caution'] },
  { id: 'riya', cells: ['safe', 'caution', 'caution', 'high', 'high', 'high', 'caution', 'caution', 'high', 'high', 'caution', 'safe'] },
  { id: 'papa', cells: ['safe', 'safe', 'caution', 'caution', 'caution', 'high', 'caution', 'safe', 'caution', 'caution', 'safe', 'safe'] },
]

export function Bento() {
  const { t } = useTranslation('landing')
  const actions = t('product.actions', { returnObjects: true }) as string[]
  return (
    <section id="product" className={cx(wrap, 'py-20 sm:py-28')}>
      <Rise><Eyebrow>{t('product.label')}</Eyebrow></Rise>
      <Rise delay={0.05}><h2 className={cx(h2, 'mt-4 max-w-[20ch]')}>{t('product.title')}</h2></Rise>

      <div className="mt-12 grid gap-4 md:grid-cols-6">
        <Card className="md:col-span-4 md:min-h-[420px]">
          <div className="space-y-4">
            {ROWS.map((r, ri) => (
              <div key={r.id} className="grid grid-cols-[64px_1fr] items-center gap-3">
                <span className="text-[14px] font-semibold">{t(`mock.${r.id}`)}</span>
                <div className="flex h-10 gap-1">
                  {r.cells.map((c, i) => (
                    <motion.span key={i} className={cx('flex-1 origin-bottom rounded-lg', RISK_BG[c])}
                      initial={{ scaleY: 0.2, opacity: 0 }} whileInView={{ scaleY: 1, opacity: 1 }} viewport={{ once: true }}
                      transition={{ duration: 0.6, delay: 0.2 + ri * 0.1 + i * 0.04 }} />
                  ))}
                </div>
              </div>
            ))}
            <div className="grid grid-cols-[64px_1fr] gap-3 text-[11px] text-stone tabular-nums"><span /><div className="flex justify-between"><span>{t('how.now')}</span><span>+24 h</span><span>+48 h</span><span>+72 h</span></div></div>
          </div>
          <CardText title={t('product.forecastT')} body={t('product.forecastB')} />
        </Card>

        <Card className="md:col-span-2" i={1}>
          <ul className="space-y-2.5">
            {actions.map((a, i) => (
              <motion.li key={a} initial={{ opacity: 0, x: 16 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: 0.3 + i * 0.12 }}
                className="flex items-center gap-3 rounded-2xl bg-cream px-4 py-3 text-[14px] font-medium">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-coal text-[11px] text-cream">{i + 1}</span>{a}
              </motion.li>
            ))}
          </ul>
          <CardText title={t('product.actionsT')} body={t('product.actionsB')} />
        </Card>

        <Card className="md:col-span-2" i={0}>
          <ul className="space-y-2">
            {[['District Hospital', 24], ['Medical College', 11], ['Community Health Centre', 6]].map(([n, b], i) => (
              <li key={n} className="flex items-center justify-between rounded-2xl bg-cream px-4 py-2.5">
                <span className="flex items-center gap-2 text-[14px] font-medium"><MapPin className="size-4 text-stone" aria-hidden />{n}</span>
                <span className="text-[14px] font-semibold tabular-nums"><Counter to={b as number} delay={0.2 + i * 0.1} /> <span className="font-normal text-stone">{t('product.beds')}</span></span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-stone">{t('product.demo')}</p>
          <CardText title={t('product.nearbyT')} body={t('product.nearbyB')} />
        </Card>

        <Card className="md:col-span-2" i={1}>
          <div className="grid flex-1 place-items-center py-4">
            <div className="relative grid size-32 place-items-center">
              <span className="absolute inset-0 rounded-full bg-ember/15 transition-transform duration-700 group-hover:scale-110" />
              <span className="absolute inset-4 rounded-full bg-ember/25 transition-transform duration-700 group-hover:scale-110" />
              <span className="relative grid size-20 place-items-center rounded-full bg-ember text-[18px] font-bold tracking-wide text-white shadow-[0_12px_30px_-8px_rgb(255_90_31/.7)]">
                <Siren className="size-7" aria-hidden />
              </span>
            </div>
          </div>
          <CardText title={t('product.sosT')} body={t('product.sosB')} />
        </Card>

        <Card className="md:col-span-2" i={2}>
          <div className="flex flex-1 flex-col items-start justify-center gap-3">
            <Languages className="size-6 text-stone" aria-hidden />
            <LangPills />
          </div>
          <CardText title={t('product.langT')} body={t('product.langB')} />
        </Card>

        <Card className="md:col-span-6" i={0}>
          <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <div>
              <Lock className="size-6 text-stone" aria-hidden />
              <h3 className="mt-6 text-[26px] leading-tight font-semibold tracking-[-0.03em]">{t('product.privacyT')}</h3>
              <p className="mt-2 max-w-[42ch] text-[15px] leading-relaxed text-coal-2">{t('product.privacyB')}</p>
            </div>
            <SnapGrid />
          </div>
        </Card>
      </div>
    </section>
  )
}

/** A precise point snapping to its ~1 km grid cell: what location rounding means. */
function SnapGrid() {
  const cols = 14
  const rows = 6
  return (
    <div className="relative aspect-[14/6] w-full" aria-hidden>
      <div className="grid size-full gap-1" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {Array.from({ length: cols * rows }).map((_, i) => (
          <motion.span key={i} className={cx('rounded-md', i === 2 * cols + 8 ? 'bg-mist' : 'bg-cream')}
            initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.4, delay: (i % cols) * 0.02 + Math.floor(i / cols) * 0.03 }} />
        ))}
      </div>
      <motion.span className="absolute size-3 rounded-full bg-ember ring-4 ring-ember/20"
        initial={{ left: '63.2%', top: '44%' }} whileInView={{ left: `${((8 + 0.5) / cols) * 100 - 0.9}%`, top: `${((2 + 0.5) / rows) * 100 - 2.4}%` }}
        viewport={{ once: true }} transition={{ duration: 1.2, delay: 0.9, ease: EASE }} />
    </div>
  )
}

/** Counts from 0 when first in view. */
function Counter({ to, delay = 0, className }: { to: number; delay?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '0px 0px -10% 0px' })
  useEffect(() => {
    if (!inView || !ref.current) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { ref.current.textContent = String(to); return }
    const c = animate(0, to, { duration: 1.6, delay, ease: EASE, onUpdate: (v) => { if (ref.current) ref.current.textContent = String(Math.round(v)) } })
    return () => c.stop()
  }, [inView, to, delay])
  return <span ref={ref} className={className}>0</span>
}

/* ---------- how it works: the phone stays, the steps scroll ---------- */

const SCREENS = [FormMock, HoursMock, () => <FamilyMock stagger={0.1} />]

export function How() {
  const { t } = useTranslation('landing')
  const [active, setActive] = useState(0)
  const steps = [1, 2, 3].map((n) => ({ title: t(`how.s${n}t`), body: t(`how.s${n}b`) }))
  const Screen = SCREENS[active]
  return (
    <section id="how" className="bg-cream-2/60 py-20 sm:py-28">
      <div className={wrap}>
        <Rise><Eyebrow>{t('how.label')}</Eyebrow></Rise>
        <Rise delay={0.05}><h2 className={cx(h2, 'mt-4')}>{t('how.title')}</h2></Rise>

        <div className="mt-10 grid gap-10 lg:mt-0 lg:grid-cols-2 lg:gap-20">
          <div className="sticky top-0 hidden h-[100svh] items-center justify-center lg:flex">
            <div className="relative w-[320px]">
              <Phone>
                <div className="h-[520px]">
                  <AnimatePresence mode="wait">
                    <motion.div key={active} initial={{ opacity: 0, y: 16, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.5 }}>
                      <Screen />
                    </motion.div>
                  </AnimatePresence>
                </div>
              </Phone>
              <div className="absolute top-1/2 -left-14 flex -translate-y-1/2 flex-col gap-2">
                {steps.map((_, i) => <span key={i} className={cx('h-8 w-1 rounded-full transition-colors duration-500', i === active ? 'bg-coal' : 'bg-coal/15')} />)}
              </div>
            </div>
          </div>
          <ol>
            {steps.map((s, i) => <Step key={i} i={i} {...s} onActive={setActive} active={active === i} />)}
          </ol>
        </div>
      </div>
    </section>
  )
}

function Step({ i, title, body, active, onActive }: { i: number; title: string; body: string; active: boolean; onActive: (i: number) => void }) {
  const ref = useRef<HTMLLIElement>(null)
  const inView = useInView(ref, { amount: 0.6 })
  useEffect(() => { if (inView) onActive(i) }, [inView, i, onActive])
  const Screen = SCREENS[i]
  return (
    <li ref={ref} className="flex flex-col justify-center py-10 lg:min-h-[85svh] lg:py-0">
      <motion.div animate={{ opacity: active ? 1 : 0.35 }} transition={{ duration: 0.5 }} className="max-lg:!opacity-100">
        <span className="grid size-10 place-items-center rounded-full bg-coal text-[15px] font-semibold text-cream tabular-nums">{i + 1}</span>
        <h3 className="mt-6 text-[30px] leading-[1.08] font-semibold tracking-[-0.035em] sm:text-[40px]">{title}</h3>
        <p className="mt-4 max-w-[36ch] text-[17px] leading-relaxed text-coal-2">{body}</p>
      </motion.div>
      <Rise className="mt-8 lg:hidden"><Phone className="mx-auto w-[290px]"><div className="h-[470px]"><Screen /></div></Phone></Rise>
    </li>
  )
}

/* ---------- stats ---------- */

export function Stats() {
  const { t } = useTranslation('landing')
  const items: [number, string][] = [[72, t('stats.h72')], [KANPUR_LEAD_HOURS, t('stats.h43')], [3, t('stats.l3')], [1, t('stats.km1')]]
  return (
    <section className={cx(wrap, 'py-20 sm:py-28')} aria-label={t('stats.label')}>
      <Rise><Eyebrow>{t('stats.label')}</Eyebrow></Rise>
      <dl className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([n, label], i) => (
          <Rise key={label} delay={i * 0.08} className="border-t border-coal/15 pt-6">
            <dt className="sr-only">{label}</dt>
            <dd>
              <p className="text-[72px] leading-none font-semibold tracking-[-0.06em] tabular-nums sm:text-[88px]"><Counter to={n} delay={0.1 + i * 0.1} /></p>
              <p className="mt-4 max-w-[24ch] text-[15px] leading-relaxed text-coal-2">{label}</p>
            </dd>
          </Rise>
        ))}
      </dl>
    </section>
  )
}

/* ---------- hospitals: the dark inset band ---------- */

export function Hospitals() {
  const { t, i18n } = useTranslation('landing')
  const items = t('hosp.items', { returnObjects: true }) as string[]
  const days = [62, 71, 88, 104, 97, 80, 66]
  const cap = 90
  const fmt = new Intl.DateTimeFormat(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' })
  return (
    <section id="hospitals" className="px-3 py-6 sm:px-4">
      <div className="relative overflow-hidden rounded-[40px] bg-coal px-6 py-20 text-cream sm:px-12 sm:py-28">
        <div aria-hidden className="lp-blob-a pointer-events-none absolute -right-40 -bottom-60 size-[620px] rounded-full bg-[#2b4a6b] opacity-60 blur-[140px]" />
        <div className="relative mx-auto grid max-w-[1060px] items-center gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div>
            <Rise><Eyebrow dark>{t('hosp.label')}</Eyebrow></Rise>
            <Rise delay={0.05}><h2 className={cx(h2, 'mt-4')}>{t('hosp.title')}</h2></Rise>
            <ul className="mt-8 space-y-3">
              {items.map((x, i) => (
                <Rise key={x} delay={0.1 + i * 0.06} y={12}>
                  <li className="flex gap-3 text-[16px] text-cream/80"><span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-ember" />{x}</li>
                </Rise>
              ))}
            </ul>
            <Rise delay={0.4} className="mt-10"><PillLink to="/login?for=hospital" variant="light">{t('hosp.cta')}</PillLink></Rise>
          </div>

          <Rise delay={0.1}>
            <div className="rounded-[28px] bg-white/[.06] p-6 ring-1 ring-white/10 backdrop-blur sm:p-8">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[15px] font-semibold">{t('mock.hospital')}</p>
                <span className="text-[11px] text-cream/50">{t('product.demo')}</span>
              </div>
              <p className="mt-1 text-[13px] text-cream/60">{t('hosp.chart')}</p>
              <div className="relative mt-8 flex h-[200px] items-end gap-2.5">
                <div className="absolute inset-x-0 z-10 border-t border-dashed border-cream/40" style={{ bottom: `${(cap / 110) * 100}%` }}>
                  <span className="absolute -top-6 right-0 text-[11px] text-cream/60">{t('hosp.capacity')}</span>
                </div>
                {days.map((v, i) => (
                  <motion.div key={i} className={cx('flex-1 origin-bottom rounded-t-xl', v > cap ? 'bg-ember' : 'bg-cream/20')} style={{ height: `${(v / 110) * 100}%` }}
                    initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true, margin: '0px 0px -15% 0px' }} transition={{ duration: 1, delay: 0.2 + i * 0.07 }} />
                ))}
              </div>
              <div className="mt-3 flex gap-2.5 text-[11px] text-cream/50">
                {days.map((_, i) => <span key={i} className="flex-1 text-center">{fmt.format(new Date(Date.UTC(2024, 0, 15 + i, 6)))}</span>)}
              </div>
              <div className="mt-6 grid grid-cols-3 gap-2 text-center">
                {[['24', t('product.beds')], ['6', 'ICU'], ['✓', t('product.oxygen')]].map(([v, l]) => (
                  <div key={l} className="rounded-2xl bg-white/[.06] px-2 py-3">
                    <p className="text-[22px] font-semibold tabular-nums">{v}</p>
                    <p className="text-[11px] text-cream/60">{l}</p>
                  </div>
                ))}
              </div>
            </div>
          </Rise>
        </div>
      </div>
    </section>
  )
}

/* ---------- time machine: the warning slides back from the worst night ---------- */

export function TimeMachine() {
  const { t } = useTranslation('landing')
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.9', 'center 0.45'] })
  const lead = useTransform(scrollYProgress, [0, 1], [0, KANPUR_LEAD_HOURS])
  const width = useTransform(scrollYProgress, [0, 1], ['0%', `${(KANPUR_LEAD_HOURS / 72) * 100}%`])
  const num = useRef<HTMLSpanElement>(null)
  useMotionValueEvent(lead, 'change', (v) => { if (num.current) num.current.textContent = String(Math.round(v)) })
  return (
    <section className={cx(wrap, 'py-24 sm:py-36')}>
      <div className="grid items-end gap-10 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <Rise><Eyebrow>{t('tm.label')}</Eyebrow></Rise>
          <Rise delay={0.05}><h2 className={cx(h2, 'mt-4')}>{t('tm.title')}</h2></Rise>
          <Rise delay={0.1}><p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed text-coal-2">{t('tm.body', { hours: KANPUR_LEAD_HOURS })}</p></Rise>
          <Rise delay={0.15} className="mt-8"><PillLink to="/timemachine">{t('tm.cta')}</PillLink></Rise>
        </div>
        <div className="lg:text-right">
          <p className="text-[120px] leading-[.8] font-semibold tracking-[-0.07em] tabular-nums sm:text-[200px]">
            <span ref={num}>0</span><span className="font-serif text-[.45em] font-normal tracking-normal text-stone italic">h</span>
          </p>
          <p className="mt-3 text-[14px] text-stone">{t('tm.unit')}</p>
        </div>
      </div>

      <div ref={ref} className="relative mt-16 h-16" aria-hidden>
        <div className="absolute inset-x-0 top-7 h-2 rounded-full bg-coal/[.07]" />
        <motion.div className="absolute top-7 right-0 h-2 rounded-full bg-gradient-to-r from-peach to-ember" style={{ width }} />
        <span className="absolute top-5 right-0 size-6 rounded-full border-4 border-cream bg-ember" />
        <div className="absolute inset-x-0 top-12 flex justify-between text-[11px] text-stone tabular-nums"><span>−72 h</span><span>−48 h</span><span>−24 h</span><span className="text-ember">0</span></div>
      </div>
    </section>
  )
}

/* ---------- faq ---------- */

export function Faq() {
  const { t } = useTranslation('landing')
  const items = t('faq.items', { returnObjects: true }) as [string, string][]
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section id="faq" className={cx(wrap, 'py-20 sm:py-28')}>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div>
          <Rise><Eyebrow>{t('faq.label')}</Eyebrow></Rise>
          <Rise delay={0.05}><h2 className={cx(h2, 'mt-4')}>{t('faq.title')}</h2></Rise>
        </div>
        <ul className="divide-y divide-coal/10 border-y border-coal/10">
          {items.map(([q, a], i) => {
            const on = open === i
            return (
              <li key={q}>
                <h3>
                  <button type="button" aria-expanded={on} aria-controls={`faq-${i}`} onClick={() => setOpen(on ? null : i)}
                    className="flex w-full items-center justify-between gap-6 py-6 text-left text-[18px] font-semibold tracking-[-0.02em] transition-colors hover:text-coal-2 sm:text-[20px]">
                    {q}
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-coal/5">{on ? <Minus className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}</span>
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {on && (
                    <motion.div id={`faq-${i}`} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.45 }} className="overflow-hidden">
                      <p className="max-w-[60ch] pb-6 text-[16px] leading-relaxed text-coal-2">{a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

/* ---------- final call ---------- */

export function Final() {
  const { t } = useTranslation('landing')
  return (
    <section className="px-3 pt-6 pb-4 sm:px-4">
      <div className="relative overflow-hidden rounded-[40px] bg-[#dfe9f3] px-6 py-28 text-center sm:py-40">
        <div aria-hidden className="lp-blob-a pointer-events-none absolute -top-32 -left-20 size-[520px] rounded-full bg-mist blur-[100px]" />
        <div aria-hidden className="lp-blob-b pointer-events-none absolute -right-24 -bottom-40 size-[560px] rounded-full bg-peach blur-[110px]" />
        <div aria-hidden className="lp-grain pointer-events-none absolute inset-0 opacity-[.2] mix-blend-multiply" />
        <div className="relative">
          <Rise><h2 className="mx-auto max-w-[14ch] text-[48px] leading-[.95] font-semibold tracking-[-0.05em] sm:text-[96px]">{t('final.title')}</h2></Rise>
          <Rise delay={0.1}><p className="mt-6 text-[17px] text-coal-2 sm:text-[19px]">{t('final.body')}</p></Rise>
          <Rise delay={0.2} className="mt-10 flex flex-wrap justify-center gap-3">
            <PillLink to="/login?for=family">{t('hero.ctaFamily')}</PillLink>
            <PillLink to="/login?for=hospital" variant="ghost">{t('hero.ctaHospital')}</PillLink>
          </Rise>
        </div>
      </div>
    </section>
  )
}
