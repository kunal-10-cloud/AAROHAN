export const ROLES = ['citizen', 'hospital_staff', 'hospital_admin', 'ambulance_crew', 'district_officer', 'health_authority', 'super_admin'] as const
export type Role = (typeof ROLES)[number]
export type Area = 'citizen' | 'hospital' | 'district' | 'authority' | 'admin'
export type Session = { token: string; role: Role; scopeId: string; sub: string }

export const AREA_OF: Record<Role, Area> = {
  citizen: 'citizen',
  hospital_staff: 'hospital',
  hospital_admin: 'hospital',
  ambulance_crew: 'hospital', // shortcut: role kept only until web/src/admin drops it; the API rejects ambulance_crew tokens
  district_officer: 'district',
  health_authority: 'authority',
  super_admin: 'admin',
}

const KEY = 'aarohan.session'

export function decodeClaims(token: string): Omit<Session, 'token'> {
  const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  const json = decodeURIComponent(
    [...atob(b64)].map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
  )
  const { role, scopeId, sub } = JSON.parse(json)
  return { role, scopeId, sub }
}

export function getSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}

export function saveSession(token: string): Session {
  const s = { token, ...decodeClaims(token) }
  localStorage.setItem(KEY, JSON.stringify(s))
  return s
}

export function clearSession() {
  localStorage.removeItem(KEY)
}
