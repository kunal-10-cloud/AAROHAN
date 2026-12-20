import { http, HttpResponse } from 'msw'

const b64url = (o: object) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o))))
    .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')

export const handlers = [
  http.get('*/dev/login', ({ request }) => {
    const q = new URL(request.url).searchParams
    const claims = { role: q.get('role'), scopeId: q.get('scopeId') ?? '', sub: q.get('sub') ?? 'dev-user' }
    return HttpResponse.json({ token: `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url(claims)}.` })
  }),
]

// Contract fixtures (contracts/fixtures) answer every C1 endpoint when mocks are on.
import ackSos from '../../../contracts/fixtures/ackSos.json'
import addMember from '../../../contracts/fixtures/addMember.json'
import createHousehold from '../../../contracts/fixtures/createHousehold.json'
import createSos from '../../../contracts/fixtures/createSos.json'
import uploadMedicalRecord from '../../../contracts/fixtures/uploadMedicalRecord.json'
import listMedicalRecords from '../../../contracts/fixtures/listMedicalRecords.json'
import getAirAtPoint from '../../../contracts/fixtures/getAirAtPoint.json'
import getRecommendations from '../../../contracts/fixtures/getRecommendations.json'
import getNearby from '../../../contracts/fixtures/getNearby.json'
import getCareAccess from '../../../contracts/fixtures/getCareAccess.json'
import getHouseholdRisk from '../../../contracts/fixtures/getHouseholdRisk.json'
import getMyHousehold from '../../../contracts/fixtures/getMyHousehold.json'
import getSos from '../../../contracts/fixtures/getSos.json'
import getSosInbox from '../../../contracts/fixtures/getSosInbox.json'
import listHospitals from '../../../contracts/fixtures/listHospitals.json'
import listReplayEvents from '../../../contracts/fixtures/listReplayEvents.json'
import postShiftUpdate from '../../../contracts/fixtures/postShiftUpdate.json'
import postTriage from '../../../contracts/fixtures/postTriage.json'
import getReplay from '../../../contracts/fixtures/getReplay.json'
import getDistrictOverview from '../../../contracts/fixtures/getDistrictOverview.json'
import getDistrictTrend from '../../../contracts/fixtures/getDistrictTrend.json'
import getDistrictForecast from '../../../contracts/fixtures/getDistrictForecast.json'
import getHospitalForecast from '../../../contracts/fixtures/getHospitalForecast.json'
import getHospitalCatchment from '../../../contracts/fixtures/getHospitalCatchment.json'
import listShiftUpdates from '../../../contracts/fixtures/listShiftUpdates.json'
import updateHousehold from '../../../contracts/fixtures/updateHousehold.json'
import updateMember from '../../../contracts/fixtures/updateMember.json'

import acceptTransfer from '../../../contracts/fixtures/acceptTransfer.json'
import createTransfer from '../../../contracts/fixtures/createTransfer.json'
import getHospitalSnapshot from '../../../contracts/fixtures/getHospitalSnapshot.json'
import getTransferCandidates from '../../../contracts/fixtures/getTransferCandidates.json'
import listAmbulances from '../../../contracts/fixtures/listAmbulances.json'
import listTransfers from '../../../contracts/fixtures/listTransfers.json'
import putAmbulance from '../../../contracts/fixtures/putAmbulance.json'
import rejectTransfer from '../../../contracts/fixtures/rejectTransfer.json'
import updateTransferStatus from '../../../contracts/fixtures/updateTransferStatus.json'

const json = (body: unknown, status = 200) => () => HttpResponse.json(body as object, { status })

handlers.push(
  http.post('*/households', json(createHousehold, 201)),
  http.get('*/households/me', json(getMyHousehold)),
  http.patch('*/households/:householdId', json(updateHousehold)),
  http.post('*/households/:householdId/members', json(addMember, 201)),
  http.patch('*/households/:householdId/members/:memberId', json(updateMember)),
  http.delete('*/households/:householdId/members/:memberId', () => new HttpResponse(null, { status: 204 })),
  http.get('*/households/:householdId/risk', json(getHouseholdRisk)),
  http.get('*/households/:householdId/care-access', json(getCareAccess)),
  http.get('*/households/:householdId/members/:memberId/records', json(listMedicalRecords)),
  http.post('*/households/:householdId/members/:memberId/records', () => HttpResponse.json(uploadMedicalRecord, { status: 201 })),
  http.delete('*/households/:householdId/members/:memberId/records/:recordId', () => new HttpResponse(null, { status: 204 })),
  http.get('*/households/:householdId/recommendations', json(getRecommendations)),
  http.get('*/households/:householdId/nearby', json(getNearby)),
  http.get('*/air', json(getAirAtPoint)),
  http.get('*/hospitals', json(listHospitals)),
  http.post('*/hospitals/:hospitalId/updates', json(postShiftUpdate)),
  http.get('*/hospitals/:hospitalId/sos', json(getSosInbox)),
  http.post('*/sos', json(createSos, 201)),
  http.get('*/sos/:sosId', json(getSos)),
  http.post('*/sos/:sosId/ack', json(ackSos)),
)

// C2: accounts, approvals, notifications.
import approveAccount from '../../../contracts/fixtures/approveAccount.json'
import getMe from '../../../contracts/fixtures/getMe.json'
import listNotifications from '../../../contracts/fixtures/listNotifications.json'
import listPendingAccounts from '../../../contracts/fixtures/listPendingAccounts.json'
import listDecidedAccounts from '../../../contracts/fixtures/listDecidedAccounts.json'
import rejectAccount from '../../../contracts/fixtures/rejectAccount.json'
import signUp from '../../../contracts/fixtures/signUp.json'

handlers.push(
  http.post('*/accounts/signup', json(signUp, 201)),
  http.get('*/me', json(getMe)),
  http.get('*/accounts/pending', json(listPendingAccounts)),
  http.get('*/accounts/decided', json(listDecidedAccounts)),
  http.post('*/accounts/:userId/approve', json(approveAccount)),
  http.post('*/accounts/:userId/reject', json(rejectAccount)),
  http.get('*/notifications', json(listNotifications)),
  http.post('*/notifications/:notificationId/read', () => new HttpResponse(null, { status: 204 })),
  http.post('*/me/push-subscriptions', () => new HttpResponse(null, { status: 204 })),
)

handlers.push(
  http.get('*/replay/events', json(listReplayEvents)),
  http.get('*/replay', json(getReplay)),
  http.get('*/district/:districtId/overview', json(getDistrictOverview)),
  http.post('*/triage', json(postTriage)),
  http.get('*/forecast/hospitals/:hospitalId', json(getHospitalForecast)),
  http.get('*/forecast/districts/:districtId', json(getDistrictForecast)),
  http.get('*/districts/:districtId/trend', json(getDistrictTrend)),
)

handlers.push(
  http.get('*/hospitals/:hospitalId/snapshot', json(getHospitalSnapshot)),
  http.get('*/hospitals/:hospitalId/ambulances', json(listAmbulances)),
  http.put('*/hospitals/:hospitalId/ambulances/:ambulanceId', json(putAmbulance)),
  http.get('*/hospitals/:hospitalId/transfer-candidates', json(getTransferCandidates)),
  http.get('*/hospitals/:hospitalId/transfers', ({ request, params }) => {
    const incoming = new URL(request.url).searchParams.get('direction') !== 'outgoing'
    return HttpResponse.json({ items: listTransfers.items.filter((x) => (incoming ? x.toHospitalId : x.fromHospitalId) === params.hospitalId) })
  }),
  http.post('*/transfers', json(createTransfer, 201)),
  http.post('*/transfers/:transferId/accept', json(acceptTransfer)),
  http.post('*/transfers/:transferId/reject', json(rejectTransfer)),
  http.post('*/transfers/:transferId/status', json(updateTransferStatus)),
  http.get('*/hospitals/:hospitalId/catchment', json(getHospitalCatchment)),
  http.get('*/hospitals/:hospitalId/updates', json(listShiftUpdates)),
)

// C2 Saathi + R-05 advice (contracts/fixtures).
import getHouseholdAdvice from '../../../contracts/fixtures/getHouseholdAdvice.json'
import saathiChat from '../../../contracts/fixtures/saathiChat.json'

handlers.push(
  // The fixture is the red-flag reply; plain questions reuse its hospitals so the tool cards render.
  http.post('*/saathi/chat', async ({ request }) => {
    const { text } = (await request.json()) as { text: string }
    const hi = /[\u0900-\u097F]/.test(text)
    if (/seen|chest|dard|दर्द|breathe|behosh|बेहोश/i.test(text)) return HttpResponse.json(saathiChat)
    const hospitals = saathiChat.hospitals.map((h, i) => ({ ...h, status: i === 1 ? 'stale' : 'ok' }))
    const base = { ...saathiChat, hospitals, lang: hi ? 'hi' : 'en', emergency: false }
    if (/sos|alert|अलर्ट/i.test(text)) return HttpResponse.json({ ...base, toolsUsed: ['start_sos'], hospitals: [],
      reply: hi ? "Papa के लिए SOS भेजें? पक्का करने के लिए 'अस्पताल को अलर्ट' दबाएँ।" : "Send an SOS for Papa? Tap 'Alert hospital' to confirm.",
      sosDraft: { memberId: 'm_01', nickname: 'Papa', type: 'other' } })
    if (/hospital|aspatal|अस्पताल|icu|bed/i.test(text)) return HttpResponse.json({ ...base, toolsUsed: ['find_hospitals'],
      reply: hi ? 'सबसे पास के अस्पताल:' : 'Nearest hospitals:' })
    return HttpResponse.json({ ...base, toolsUsed: ['get_my_risk'], hospitals: [],
      reply: hi ? 'Papa: बहुत खतरा (80/100)। सुबह और रात को बहुत ठंड है।' : 'Papa: danger (80/100). It is very cold, especially early morning and night.' })
  }),
  http.get('*/households/:householdId/advice', json(getHouseholdAdvice)),
)

// Stateful family for "new family" sign-ins (sub demo-new-*), so onboarding can be walked end to end with mocks.
// Seeded demo families keep the fixture. Prepended so these win over the fixture handlers above.
type MockHh = Omit<typeof createHousehold, 'members'> & { lat?: number; lon?: number; members: Record<string, unknown>[] }
const families = new Map<string, MockHh>()
const subOf = (r: Request) => {
  try { return JSON.parse(atob((r.headers.get('Authorization') ?? '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub as string } catch { return '' }
}
const fresh = (r: Request) => subOf(r).startsWith('demo-new-')
handlers.unshift(
  http.get('*/households/me', ({ request }) => {
    if (!fresh(request)) return HttpResponse.json(getMyHousehold)
    const h = families.get(subOf(request))
    return h ? HttpResponse.json(h) : HttpResponse.json({ error: { code: 'notFound', message: 'No household' } }, { status: 404 })
  }),
  http.post('*/households', async ({ request }) => {
    const h = { ...createHousehold, ...(await request.json() as object), members: [] } as MockHh
    if (fresh(request)) families.set(subOf(request), h)
    return HttpResponse.json(h, { status: 201 })
  }),
  http.patch('*/households/:householdId', async ({ request }) => {
    const h = families.get(subOf(request))
    const body = await request.json() as object
    if (h) Object.assign(h, body)
    return HttpResponse.json(h ?? { ...getMyHousehold, ...body })
  }),
  http.post('*/households/:householdId/members', async ({ request }) => {
    const m = { ...(await request.json() as object), memberId: `m_${Math.random().toString(36).slice(2, 8)}`, linkedUserId: null }
    families.get(subOf(request))?.members.push(m)
    return HttpResponse.json(m, { status: 201 })
  }),
  http.patch('*/households/:householdId/members/:memberId', async ({ request, params }) => {
    const body = await request.json() as object
    const h = families.get(subOf(request))
    const m = h?.members.find((x) => x.memberId === params.memberId)
    if (m) Object.assign(m, body)
    return HttpResponse.json(m ?? { ...updateMember, ...body, memberId: params.memberId })
  }),
  http.delete('*/households/:householdId/members/:memberId', ({ request, params }) => {
    const h = families.get(subOf(request))
    if (h) h.members = h.members.filter((x) => x.memberId !== params.memberId)
    return new HttpResponse(null, { status: 204 })
  }),
  // Air varies a little with the point, so switching area visibly changes the reading.
  http.get('*/air', ({ request }) => {
    const q = new URL(request.url).searchParams
    const lat = Number(q.get('lat')), lon = Number(q.get('lon'))
    const d = Math.round((lat - 26.5) * 25 + (lon - 80.3) * 6)
    return HttpResponse.json({ ...getAirAtPoint, lat: Math.round(lat * 10) / 10, lon: Math.round(lon * 10) / 10,
      hours: getAirAtPoint.hours.map((h) => ({ ...h, aqiIn: h.aqiIn == null ? null : Math.max(20, h.aqiIn + d) })) })
  }),
  // A file named with "scan" stays stored (no AI), to show the questions fallback.
  http.post('*/households/:householdId/members/:memberId/records', async ({ request }) => {
    const { fileName, contentType } = await request.json() as { fileName: string; contentType: string }
    const stored = /scan/i.test(fileName)
    return HttpResponse.json({ ...uploadMedicalRecord, recordId: `rec_${Date.now()}`, fileName, contentType,
      status: stored ? 'stored' : 'readyForReview', suggestions: stored ? null : uploadMedicalRecord.suggestions }, { status: 201 })
  }),
)
