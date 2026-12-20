import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { BatteryFull, Signal, Wifi } from 'lucide-react'
import { THEME_KEY } from '@/theme/kit'
import f from './PhoneFrame.module.css'

// iPhone Pro logical screen (pt). shortcut: iPhone 18 Pro size assumed equal to 17 Pro (402 x 874), adjust when Apple publishes it.
const SCREEN = { w: 402, h: 874 }
const BEZEL = 12

/** Demo-only: /phone/<path> shows the real app at phone width inside a centred device frame, for screen recordings. */
export default function PhoneFrame() {
  const { pathname, search } = useLocation()
  const src = (pathname.replace(/^\/phone/, '') || '/') + search
  const [scale, setScale] = useState(1)
  const [now, setNow] = useState(() => new Date())
  const [dark, setDark] = useState(() => localStorage.getItem(THEME_KEY) === 'dark')

  useEffect(() => {
    const fit = () => setScale(Math.min(1, (window.innerHeight - 32) / (SCREEN.h + BEZEL * 2), (window.innerWidth - 32) / (SCREEN.w + BEZEL * 2)))
    fit()
    window.addEventListener('resize', fit)
    const tick = setInterval(() => setNow(new Date()), 15_000)
    const theme = (e: StorageEvent) => e.key === THEME_KEY && setDark(e.newValue === 'dark')
    window.addEventListener('storage', theme) // the app inside the frame writes the theme; same origin, so we hear it
    return () => { window.removeEventListener('resize', fit); window.removeEventListener('storage', theme); clearInterval(tick) }
  }, [])

  const time = now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })
  return (
    <div className={f.stage}>
      <div className={f.device} data-dark={dark || undefined}
        style={{ width: SCREEN.w + BEZEL * 2, height: SCREEN.h + BEZEL * 2, padding: BEZEL, transform: `scale(${scale})` }}>
        <div className={f.screen}>
          <div className={f.status} aria-hidden="true">
            <span className={f.time}>{time}</span>
            <span className={f.island} />
            <span className={f.icons}><Signal size={16} strokeWidth={2.5} /><Wifi size={16} strokeWidth={2.5} /><BatteryFull size={22} strokeWidth={2} /></span>
          </div>
          <iframe className={f.app} src={src} title="Aarohan" />
          <div className={f.home} aria-hidden="true"><span /></div>
        </div>
      </div>
    </div>
  )
}
