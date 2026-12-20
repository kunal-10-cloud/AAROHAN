import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../shared/api'
import districtsFile from '../../../contracts/districts.json'

export type Level = 'safe' | 'caution' | 'high' | 'danger'
export type Heating = 'angithi' | 'gasGeyser' | 'electric' | 'none'
export type MemberInput = { nickname: string; relation: string; ageBand: string; conditions: string[] }
export type Member = MemberInput & { memberId: string; linkedUserId?: string | null }
export type Household = { householdId: string; ownerUserId: string; districtId: string; heating: Heating; name?: string; lat?: number; lon?: number; members: Member[] }
export type Hazards = Record<'air' | 'cold' | 'fog' | 'co' | 'infection', number>
export type MemberRisk = {
  memberId: string; nickname: string
  now: { score: number; level: Level; top: keyof Hazards }
  timeline: { ts: string; score: number; level: Level; hazards: Hazards }[]
  peak: { ts: string; score: number; level?: Level; top?: keyof Hazards }
  actions: { id: string; text: string; priority: number }[]
  why: string[]
}
export type HouseholdRisk = { householdId: string; districtId: string; generatedAt: string; members: MemberRisk[] }
export type Hospital = {
  hospitalId: string; name: string; type: string; address?: string; lat: number; lon: number
  phone?: string; emergencyPhone: string; distanceKm?: number; isDemoData: boolean
  capacity: { bedsFree: number; icuFree: number; paedsFree?: number; oxygenStatus: 'ok' | 'low' | 'critical'; lastShiftUpdate: string } | null
}
export type Sos = {
  sosId: string; memberId: string; type: string; status: 'sent' | 'routed' | 'acknowledged' | 'escalated' | 'closed'
  routedHospitalId?: string | null; routedHospitalName?: string | null; note?: string | null; createdAt: string
  history: { status: string; ts: string; by?: string; note?: string }[]
}

export const DISTRICTS = districtsFile.districts
export const STATES = districtsFile.states
export const HEATING: Heating[] = ['angithi', 'gasGeyser', 'electric', 'none']
export const AGE_BANDS = ['0-4', '5-17', '18-59', '60-74', '75+']
export const CONDITIONS = ['asthma', 'copd', 'cardiac', 'hypertension', 'diabetes', 'pregnant']
export const RELATIONS = ['self', 'parent', 'spouse', 'child', 'grandparent', 'other']
export const SOS_TYPES = ['chestPain', 'unconscious', 'childUnwell', 'cold', 'co', 'other']

export const LEVEL_STYLE: Record<Level, { box: string; icon: string }> = {
  safe: { box: 'bg-green-100 text-green-900 border-green-600', icon: '✓' },
  caution: { box: 'bg-yellow-100 text-yellow-900 border-yellow-600', icon: '!' },
  high: { box: 'bg-orange-200 text-orange-950 border-orange-700', icon: '!!' },
  danger: { box: 'bg-red-700 text-white border-red-900', icon: '⚠' },
}

export const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber-600'
export const btn = `inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-semibold ${focus}`
export const btnPrimary = `${btn} bg-amber-700 text-white hover:bg-amber-800 disabled:opacity-50`
export const btnGhost = `${btn} border border-stone-300 bg-white text-stone-800 hover:bg-stone-100`
export const input = `mt-1 block min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 ${focus}`

export const is404 = (e: unknown) => e instanceof Error && e.message.startsWith('404')

export function useHousehold() {
  return useQuery({
    queryKey: ['household'],
    queryFn: async () => {
      try {
        return await api<Household>('/households/me')
      } catch (e) {
        if (is404(e)) return null
        throw e
      }
    },
  })
}

export function useRisk(householdId?: string) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  return useQuery({
    queryKey: ['risk', householdId, lang],
    queryFn: () => api<HouseholdRisk>(`/households/${householdId}/risk?lang=${encodeURIComponent(lang)}`),
    enabled: !!householdId,
  })
}

export function useSetHousehold() {
  const qc = useQueryClient()
  return (f: (h: Household) => Household) => {
    qc.setQueryData<Household | null>(['household'], (h) => (h ? f(h) : h))
    qc.invalidateQueries({ queryKey: ['risk'] })
    qc.invalidateQueries({ queryKey: ['advice'] })  // advice follows members' health history
  }
}

/** Browser position, or null if denied/unavailable. */
/** Great-circle distance in km (haversine). */
export function kmBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = (x: number) => (x * Math.PI) / 180
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

export function getPosition(): Promise<{ lat: number; lon: number } | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => resolve(null),
      { timeout: 8000, maximumAge: 300000 },
    )
  })
}

export const hhmm = (ts: string) => new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })

/** "2 h ago" in the current language. */
export function ago(ts: string, lang: string) {
  const min = Math.round((Date.now() - new Date(ts).getTime()) / 60000)
  const f = new Intl.RelativeTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { numeric: 'auto', style: 'short' })
  return min < 60 ? f.format(-min, 'minute') : min < 2880 ? f.format(-Math.round(min / 60), 'hour') : f.format(-Math.round(min / 1440), 'day')
}

/** Mirror of aarohan_core.care_access.needs: which kind of care each member may need. */
export function memberNeeds(m: Member): ('icu' | 'oxygen' | 'paeds')[] {
  const c = new Set(m.conditions)
  return [
    ...(c.has('cardiac') || c.has('copd') ? ['icu' as const] : []),
    ...(c.has('asthma') || c.has('copd') ? ['oxygen' as const] : []),
    ...(['0-4', '5-17'].includes(m.ageBand) ? ['paeds' as const] : []),
  ]
}
