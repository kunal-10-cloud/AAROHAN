// Landing page: light editorial ground, product-proof hero, motion via `motion/react`.
import './i18n'
import 'lenis/dist/lenis.css'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Lenis from 'lenis'
import { MotionConfig, motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react'
import { Bento, Districts, Faq, Final, Hospitals, How, Stats, Statement, TimeMachine } from './sections'
import { EASE, cx, FamilyMock, LangPills, Phone, PillLink, Wordmark } from './bits'

export default function Landing() {
  const reduced = useReducedMotion()
  // One smooth-scroll engine for the landing only; motion's useScroll reads the native scroll it drives.
  useEffect(() => {
    if (reduced) return
    const lenis = new Lenis({ autoRaf: true, lerp: 0.1, anchors: { offset: -96 } })
    return () => lenis.destroy()
  }, [reduced])

  return (
    <MotionConfig reducedMotion="user" transition={{ ease: EASE, duration: 0.8 }}>
      <div className="min-h-dvh bg-cream font-display text-coal antialiased selection:bg-coal selection:text-cream">
        <Nav />
        <main id="main">
          <Hero />
          <Districts />
          <Statement />
          <Bento />
          <How />
          <Stats />
          <Hospitals />
          <TimeMachine />
          <Faq />
          <Final />
        </main>
        <Footer />
      </div>
    </MotionConfig>
  )
}

/* ---------- nav: a floating pill ---------- */

function Nav() {
  const { t } = useTranslation('landing')
  const { scrollY } = useScroll()
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => scrollY.on('change', (y) => setScrolled(y > 40)), [scrollY])
  const links = [['#product', t('nav.product')], ['#how', t('nav.how')], ['#hospitals', t('nav.hospitals')], ['#faq', t('nav.faq')]]
  return (
    <motion.header initial={{ y: -24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.9, delay: 0.1 }} className="fixed inset-x-0 top-3 z-50 px-3 sm:top-4">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:rounded-full focus:bg-coal focus:px-4 focus:py-2 focus:text-cream">{t('skip')}</a>
      <div className={cx('mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-3 rounded-full pr-2 pl-5 transition-[background-color,box-shadow] duration-500',
        scrolled ? 'bg-white/75 shadow-[0_8px_30px_-12px_rgb(14_15_17/.25)] ring-1 ring-coal/5 backdrop-blur-xl' : 'bg-transparent')}>
        <Link to="/" aria-label={t('home')}><Wordmark /></Link>
        <nav aria-label={t('nav.label')} className="hidden items-center gap-1 lg:flex">
          {links.map(([href, label]) => (
            <a key={href} href={href} className="rounded-full px-3.5 py-2 text-[14px] text-coal-2 transition-colors hover:bg-coal/5 hover:text-coal">{label}</a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <div className="hidden md:block"><LangPills /></div>
          <Link to="/login" className="hidden h-10 items-center rounded-full px-4 text-[14px] font-medium text-coal hover:bg-coal/5 sm:inline-flex">{t('nav.signIn')}</Link>
          <Link to="/login?for=family" className="inline-flex h-10 items-center rounded-full bg-coal px-4 text-[14px] font-medium text-cream transition-colors hover:bg-coal-2">{t('nav.start')}</Link>
        </div>
      </div>
    </motion.header>
  )
}

/* ---------- hero ---------- */

// shortcut: GET /districts/{id}/trend needs a token, so signed-out visitors see a labelled snapshot
// taken from the local API on 19 Nov 2026; upgrade by making that read public if the demo needs live numbers.
const EXAMPLE = [
  { id: 'UP-KNP', name: 'Kanpur Nagar', aqi: 250, minTempC: 14.6, visM: 5100 },
  { id: 'DL-NDL', name: 'New Delhi', aqi: 221, minTempC: 14.4, visM: 6300 },
  { id: 'UP-LKO', name: 'Lucknow', aqi: 294, minTempC: 14.9, visM: 4920 },
]

function Hero() {
  const { t, i18n } = useTranslation('landing')
  // Instrument Serif has no Devanagari; a synthetic italic looks broken, so Hindi takes a lighter weight instead.
  const accentClass = i18n.language === 'hi' ? 'font-normal text-coal-2' : 'font-serif font-normal tracking-[-0.02em] italic'
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const p = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 })
  const rotateX = useTransform(p, [0, 0.45], [18, 0])
  const scale = useTransform(p, [0, 0.45], [0.92, 1])
  const leftY = useTransform(p, [0, 1], [0, -140])
  const rightY = useTransform(p, [0, 1], [0, -220])
  const glowY = useTransform(p, [0, 1], [0, 160])

  const words = [...t('hero.pre').split(' ').filter(Boolean).map((w) => ({ w, accent: false })),
    ...t('hero.accent').split(' ').map((w) => ({ w, accent: true })),
    ...t('hero.post').split(' ').filter(Boolean).map((w) => ({ w, accent: false }))]

  return (
    <section ref={ref} className="relative overflow-hidden pt-32 pb-24 sm:pt-40">
      {/* the air: two slow colour fields and grain */}
      <motion.div aria-hidden style={{ y: glowY }} className="pointer-events-none absolute inset-0">
        <div className="lp-blob-a absolute -top-40 left-[8%] size-[620px] rounded-full bg-mist opacity-70 blur-[110px]" />
        <div className="lp-blob-b absolute top-10 right-[2%] size-[560px] rounded-full bg-peach opacity-60 blur-[120px]" />
      </motion.div>
      <div aria-hidden className="lp-grain pointer-events-none absolute inset-0 opacity-[.18] mix-blend-multiply" />

      <div className="relative mx-auto max-w-[1120px] px-5 text-center">
        <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
          className="inline-flex items-center gap-2 rounded-full bg-white/70 py-1.5 pr-4 pl-2 text-[13px] font-medium text-coal-2 ring-1 ring-coal/5 backdrop-blur">
          <span className="relative ml-1 size-2 rounded-full bg-ember lp-dot" />
          {t('hero.badge')}
        </motion.p>

        <h1 aria-label={`${t('hero.pre')} ${t('hero.accent')} ${t('hero.post')}`.trim()}
          className="mx-auto mt-7 max-w-[15ch] text-[44px] leading-[0.98] font-semibold tracking-[-0.045em] text-balance sm:text-[72px] lg:text-[92px]">
          {words.map(({ w, accent }, i) => (
            <span key={i} aria-hidden className="inline-block overflow-hidden pb-[0.12em] align-bottom">
              <motion.span className={cx('inline-block', accent && accentClass)}
                initial={{ y: '105%' }} animate={{ y: 0 }} transition={{ duration: 1, delay: 0.25 + Math.pow(i, 0.8) * 0.06 }}>
                {w}&nbsp;
              </motion.span>
            </span>
          ))}
        </h1>

        <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75 }}
          className="mx-auto mt-6 max-w-[44rem] text-[17px] leading-relaxed text-coal-2 sm:text-[19px]">
          {t('hero.sub')}
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} className="mt-9 flex flex-wrap justify-center gap-3">
          <PillLink to="/login?for=family">{t('hero.ctaFamily')}</PillLink>
          <PillLink to="/login?for=hospital" variant="ghost">{t('hero.ctaHospital')}</PillLink>
        </motion.div>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }} className="mt-4 text-[13px] text-stone">{t('hero.note')}</motion.p>
      </div>

      {/* product proof: the phone tilts flat as you scroll, cards drift at their own depth */}
      <div className="relative mx-auto mt-16 max-w-[1120px] px-5 [perspective:1400px] sm:mt-20">
        <motion.div initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.2, delay: 0.6 }}>
          <motion.div style={{ rotateX, scale, transformOrigin: '50% 0%' }} className="relative mx-auto w-[300px] sm:w-[340px]">
            <Phone><FamilyMock /></Phone>
          </motion.div>
        </motion.div>

        <motion.div style={{ y: leftY }} className="absolute top-16 left-5 hidden w-[300px] lg:block">
          <motion.div initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 1, delay: 1.1 }}><LiveCard /></motion.div>
        </motion.div>
        <motion.div style={{ y: rightY }} className="absolute top-28 right-5 hidden w-[290px] space-y-4 lg:block">
          <motion.div initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 1, delay: 1.25 }}><HospitalChip /></motion.div>
          <motion.div initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 1, delay: 1.4 }} className="ml-10"><FogChip /></motion.div>
        </motion.div>
        <div className="mx-auto mt-8 max-w-[340px] lg:hidden"><LiveCard /></div>
      </div>
    </section>
  )
}

const glass = 'rounded-3xl bg-white/80 p-5 text-left ring-1 ring-coal/5 shadow-[0_24px_60px_-28px_rgb(14_15_17/.35)] backdrop-blur-xl'

/** A labelled snapshot (see EXAMPLE). */
function LiveCard() {
  const { t } = useTranslation('landing')
  const [d, setD] = useState(EXAMPLE[0])
  return (
    <div className={glass}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-coal-2">{t('live.label')}</span>
        <label className="sr-only" htmlFor="lp-district">{t('live.district')}</label>
        <select id="lp-district" value={d.id} onChange={(e) => setD(EXAMPLE.find((x) => x.id === e.target.value)!)}
          className="max-w-[160px] cursor-pointer truncate rounded-full bg-coal/5 px-3 py-1 text-[12px] font-medium text-coal focus:outline-none focus-visible:ring-2 focus-visible:ring-coal">
          {EXAMPLE.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </div>
      <div className="mt-4 flex items-end justify-between">
        <div>
          <p className="text-[12px] text-stone">{t('live.aqi')}</p>
          <p className="mt-1 text-[48px] leading-none font-semibold tracking-[-0.04em] tabular-nums">{d.aqi}</p>
        </div>
        <div className="text-right">
          <p className="text-[12px] text-stone">{t('live.coldest')}</p>
          <p className="mt-1 text-[22px] leading-none font-semibold tabular-nums">{Math.round(d.minTempC)}<span className="text-[14px] text-stone">°C</span></p>
          <p className="mt-2 text-[12px] text-stone">{t('live.vis')} <span className="font-semibold text-coal tabular-nums">{(d.visM / 1000).toFixed(1)} km</span></p>
        </div>
      </div>
      <p className="mt-4 text-[11px] text-stone">{t('live.source')}</p>
    </div>
  )
}

function HospitalChip() {
  const { t } = useTranslation('landing')
  return (
    <div className={glass}>
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-mist/60 text-[18px] font-semibold text-coal">+</span>
        <div>
          <p className="text-[14px] font-semibold">{t('mock.hospital')}</p>
          <p className="text-[13px] text-coal-2">{t('mock.hospitalDo')}</p>
        </div>
      </div>
    </div>
  )
}

function FogChip() {
  const { t } = useTranslation('landing')
  return (
    <div className={cx(glass, 'flex items-center justify-between gap-4 py-4')}>
      <div>
        <p className="text-[14px] font-semibold">{t('mock.fog')}</p>
        <p className="text-[13px] text-coal-2">{t('mock.fogWhen')}</p>
      </div>
      <span className="rounded-full bg-ember/10 px-2.5 py-1 text-[12px] font-semibold text-ember">{t('level.high')}</span>
    </div>
  )
}

/* ---------- footer ---------- */

function Footer() {
  const { t } = useTranslation('landing')
  const { t: tc } = useTranslation()
  return (
    <footer className="px-5 pt-10 pb-12">
      <div className="mx-auto flex max-w-[1120px] flex-wrap items-start justify-between gap-8 border-t border-coal/10 pt-10">
        <div className="max-w-[46ch]">
          <Wordmark />
          <p className="mt-4 text-[13px] leading-relaxed text-stone">{tc('footer.sources')}</p>
        </div>
        <div className="flex flex-col items-start gap-4 sm:items-end">
          <LangPills />
          <div className="flex gap-5 text-[14px] text-coal-2">
            <a href="#product" className="hover:text-coal">{t('nav.product')}</a>
            <Link to="/timemachine" className="hover:text-coal">{t('tm.label')}</Link>
            <Link to="/login" className="hover:text-coal">{t('nav.signIn')}</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
