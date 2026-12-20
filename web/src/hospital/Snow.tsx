import { useEffect, useRef } from 'react'

/** Slow snowfall behind the console. Decorative only: sits under every panel, never takes input,
 *  stops when the tab is hidden and does not run at all for people who ask for reduced motion. */
export default function Snow() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    let w = 0, h = 0, raf = 0, last = performance.now()
    const resize = () => { w = innerWidth; h = innerHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0) }
    resize()
    // Density scales with screen area, capped so a 4K monitor stays cheap.
    const n = Math.min(70, Math.round((w * h) / 26000))
    const flakes = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, r: .8 + Math.random() * 2.2, v: 10 + Math.random() * 22, p: Math.random() * 6.28 }))
    const color = () => getComputedStyle(cv).getPropertyValue('--hx-flake').trim() || 'rgba(150,190,220,.5)'
    let fill = color()
    const theme = new MutationObserver(() => { fill = color() })
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    const tick = (now: number) => {
      const dt = Math.min(.05, (now - last) / 1000); last = now
      ctx.clearRect(0, 0, w, h); ctx.fillStyle = fill; ctx.beginPath()
      for (const f of flakes) {
        f.p += dt * .8; f.y += f.v * dt; f.x += Math.sin(f.p) * f.r * 6 * dt
        if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w }
        ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, 6.283)
      }
      ctx.fill(); raf = requestAnimationFrame(tick)
    }
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick) } }
    vis()
    addEventListener('resize', resize); document.addEventListener('visibilitychange', vis)
    return () => { cancelAnimationFrame(raf); theme.disconnect(); removeEventListener('resize', resize); document.removeEventListener('visibilitychange', vis) }
  }, [])
  return <canvas ref={ref} className="hx-snow" aria-hidden />
}
