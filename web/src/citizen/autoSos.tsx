import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Phone, Send, Siren } from 'lucide-react'
import { homePoint, kmBetween, postSos, type Household } from './data'
import { useCareAccess } from './CareAccess'
import './autoSos.css'


const SECONDS = 10

/** Nearest hospital to the household's home (care-access list, haversine distance). */
export function useNearestHospital(household: Household) {
  const q = useCareAccess(household.householdId)
  const home = homePoint(household)
  const hs = q.data?.hospitals ?? []
  return hs.length ? hs.reduce((a, b) => (kmBetween(home, b) < kmBetween(home, a) ? b : a)) : null
}

/** Counts down from 10 s once mounted, then sends the same POST /sos as the manual flow and opens its status page. */
export function useAutoSos(household: Household, memberId: string, type: string) {
  const nav = useNavigate()
  const nearest = useNearestHospital(household)
  const [left, setLeft] = useState(SECONDS)
  const [cancelled, setCancelled] = useState(false)
  const fired = useRef(false)  // an SOS must never go twice
  const send = useMutation({
    mutationFn: () => postSos(household, memberId, type, nearest?.hospitalId),
    onSuccess: (s) => nav(`/citizen/sos/${s.sosId}`),
  })
  const fire = () => {
    if (fired.current) return
    fired.current = true
    send.mutate()
  }
  useEffect(() => {
    if (cancelled || fired.current) return
    if (left === 0) { fire(); return }
    const id = setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => clearTimeout(id)
  })
  return { left, total: SECONDS, nearest, cancelled, cancel: () => setCancelled(true), sendNow: fire, send }
}

/** Full-width countdown dialog for a high-risk member with danger signs. After Cancel it becomes a plain Send SOS panel. */
export function AutoSosCountdown({ household, memberId, type, name }: { household: Household; memberId: string; type: string; name: string }) {
  const { t } = useTranslation('citizen')
  const a = useAutoSos(household, memberId, type)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const sendRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { cancelRef.current?.focus() }, [])
  const hospital = a.nearest?.name

  if (a.send.isError) return (
    <div role="alert" className="hx-panel hx-pad uc-auto-inline" data-tone="crit">
      <p><b>{t('uc.auto.error')}</b></p>
      <div className="hx-actions">
        <a href="tel:112" className="hx-btn hx-btn--crit"><Phone size={18} aria-hidden />112</a>
        <a href="tel:108" className="hx-btn hx-btn--crit"><Phone size={18} aria-hidden />108</a>
        <button type="button" className="hx-btn" onClick={() => { a.send.reset(); a.send.mutate() }}>{t('retry')}</button>
      </div>
    </div>
  )
  if (a.cancelled) return (
    <div className="hx-panel hx-pad uc-auto-inline" data-tone="crit">
      <p role="status">{t('uc.auto.cancelled')}</p>
      <button type="button" className="hx-btn hx-btn--crit hx-btn--lg hx-btn--block" disabled={a.send.isPending} onClick={a.sendNow}>
        <Send size={18} aria-hidden />{a.send.isPending ? t('uc.auto.sending') : t('uc.auto.manualSend')}
      </button>
    </div>
  )
  // Tab stays on the two buttons; Escape cancels.
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); a.cancel() }
    if (e.key === 'Tab') {
      e.preventDefault()
      ;(document.activeElement === cancelRef.current ? sendRef : cancelRef).current?.focus()
    }
  }
  const say = a.left === SECONDS || a.left === 5 || a.left === 3  // polite, not every second
  return (
    <div className="uc-auto-back">
      <div role="alertdialog" aria-modal="true" aria-labelledby="uc-auto-t" aria-describedby="uc-auto-d" className="uc-auto" onKeyDown={keys}>
        <Siren size={28} aria-hidden className="uc-auto-icon" />
        <h2 id="uc-auto-t">
          {a.send.isPending ? t('uc.auto.sending')
            : hospital ? t('uc.auto.title', { hospital, s: a.left }) : t('uc.auto.titleAny', { s: a.left })}
        </h2>
        <p id="uc-auto-d">{t('uc.auto.body', { name })}</p>
        <div className="uc-auto-bar" aria-hidden><span style={{ inlineSize: `${(a.left / SECONDS) * 100}%` }} /></div>
        <p className="hx-sr" aria-live="polite">{say ? t('uc.auto.left', { count: a.left }) : ''}</p>
        <div className="uc-auto-act">
          <button ref={cancelRef} type="button" className="hx-btn hx-btn--lg" onClick={a.cancel} disabled={a.send.isPending}>{t('uc.auto.cancel')}</button>
          <button ref={sendRef} type="button" className="hx-btn hx-btn--crit hx-btn--lg" onClick={a.sendNow} disabled={a.send.isPending}>
            <Send size={18} aria-hidden />{t('uc.auto.sendNow')}
          </button>
        </div>
      </div>
    </div>
  )
}
