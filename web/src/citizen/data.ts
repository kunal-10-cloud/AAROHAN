import i18n from 'i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../shared/api'
import districtsFile from '../../../contracts/districts.json'

export type Level = 'safe' | 'caution' | 'high' | 'danger'
export type Heating = 'angithi' | 'gasGeyser' | 'electric' | 'none'
export type MedicalHistory = {
  answered: boolean; sources?: ('questions' | 'records')[]; smokerAtHome?: boolean; outdoorWork?: boolean
  recentHospitalStay?: boolean; otherNote?: string; updatedAt?: string
  ageYears?: number; heightCm?: number; weightKg?: number; bloodGroup?: string
  injuryHistory?: boolean; regularMedicines?: boolean; allergies?: boolean; notes?: Record<string, string>
}
export type MemberInput = { nickname: string; relation: string; ageBand: string; conditions: string[]; history?: MedicalHistory }
export type Member = MemberInput & { memberId: string; linkedUserId?: string | null; recordCount?: number }
export type Household = { householdId: string; ownerUserId: string; districtId: string; heating: Heating; name?: string; placeName?: string; lat?: number; lon?: number; members: Member[] }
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

// Global classes from theme/tokens.css; kept as strings so older screens need no change.
export const focus = ''
export const btn = 'ui-btn'
export const btnPrimary = 'ui-btn ui-btn-primary'
export const btnGhost = 'ui-btn ui-btn-ghost'
export const input = 'ui-input'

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
  return useQuery({
    queryKey: ['risk', householdId, i18n.language],
    queryFn: () => api<HouseholdRisk>(`/households/${householdId}/risk?lang=${i18n.language}`),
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

export type Pos = { lat: number; lon: number }
export type Place = { source: 'home' | 'district'; lat: number; lon: number; aqiNow?: number | null }
export type MedicalRecord = {
  recordId: string; fileName: string; contentType: string; uploadedAt: string; status: 'stored' | 'readyForReview' | 'unreadable'
  suggestions: { conditions: string[]; evidence: { condition: string; quote: string }[] } | null
}
export type Recommendations = {
  generatedAt: string; place: Place; general: string[]
  members: { memberId: string; nickname: string; personalised: boolean; items: { text: string; basis: string[]; priority: number }[] }[]
}
export type AirAtPoint = { lat: number; lon: number; fetchedAt: string; source: string
  hours: { ts: string; aqiIn: number | null; pm25?: number | null; tempC?: number | null; windChillC?: number | null; visibilityM?: number | null }[] }

/** Rounded to 2 decimals (~1 km) before it leaves the browser. */
export const round1km = (p: Pos): Pos => ({ lat: Math.round(p.lat * 100) / 100, lon: Math.round(p.lon * 100) / 100 })
export const districtOf = (id?: string) => DISTRICTS.find((d) => d.districtId === id)
/** The household's home point, or its district headquarters. */
export function homePoint(h: Household): Pos & { source: 'home' | 'district' } {
  if (h.lat != null && h.lon != null) return { lat: h.lat, lon: h.lon, source: 'home' }
  const d = districtOf(h.districtId)
  return { lat: d?.lat ?? 26.45, lon: d?.lon ?? 80.33, source: 'district' }
}
/** Nearest district to a point, so a picked spot always has one. */
export function nearestDistrict(p: Pos) {
  return [...DISTRICTS].sort((a, b) => (a.lat - p.lat) ** 2 + (a.lon - p.lon) ** 2 - ((b.lat - p.lat) ** 2 + (b.lon - p.lon) ** 2))[0]
}

export function useAir(p: Pos | null) {
  return useQuery({ queryKey: ['air', p?.lat, p?.lon], queryFn: () => api<AirAtPoint>(`/air?lat=${p!.lat}&lon=${p!.lon}`), enabled: !!p })
}
export function useRecommendations(householdId: string, lang: string) {
  return useQuery({ queryKey: ['recs', householdId, lang], queryFn: () => api<Recommendations>(`/households/${householdId}/recommendations?lang=${lang}`) })
}
export function useRecords(householdId: string, memberId: string) {
  return useQuery({ queryKey: ['records', householdId, memberId], queryFn: () => api<{ items: MedicalRecord[] }>(`/households/${householdId}/members/${memberId}/records`) })
}

/** Indian AQI band -> our four status tones. */
export function aqiTone(aqi: number | null | undefined): Level | null {
  if (aqi == null) return null
  return aqi <= 100 ? 'safe' : aqi <= 200 ? 'caution' : aqi <= 300 ? 'high' : 'danger'
}

/** POST /sos for a member. GPS for yourself, or when near home; a family member far away is raising the alert for someone at home. */
export async function postSos(household: Household, memberId: string, type: string, hospitalId?: string) {
  const home = homePoint(household)
  const gps = await getPosition()
  const self = household.members.find((m) => m.memberId === memberId)?.relation === 'self'
  const p = gps && (self || kmBetween(gps, home) <= 50) ? gps : { lat: home.lat, lon: home.lon }
  return api<Sos>('/sos', { method: 'POST', body: JSON.stringify({ memberId, type, ...p, preciseLocation: false, ...(hospitalId ? { hospitalId } : {}) }) })
}
