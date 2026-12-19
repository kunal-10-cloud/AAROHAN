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
import getHouseholdRisk from '../../../contracts/fixtures/getHouseholdRisk.json'
import getMyHousehold from '../../../contracts/fixtures/getMyHousehold.json'
import getSos from '../../../contracts/fixtures/getSos.json'
import getSosInbox from '../../../contracts/fixtures/getSosInbox.json'
import listHospitals from '../../../contracts/fixtures/listHospitals.json'
import postShiftUpdate from '../../../contracts/fixtures/postShiftUpdate.json'
import updateHousehold from '../../../contracts/fixtures/updateHousehold.json'
import updateMember from '../../../contracts/fixtures/updateMember.json'

const json = (body: unknown, status = 200) => () => HttpResponse.json(body as object, { status })

handlers.push(
  http.post('*/households', json(createHousehold, 201)),
  http.get('*/households/me', json(getMyHousehold)),
  http.patch('*/households/:householdId', json(updateHousehold)),
  http.post('*/households/:householdId/members', json(addMember, 201)),
  http.patch('*/households/:householdId/members/:memberId', json(updateMember)),
  http.delete('*/households/:householdId/members/:memberId', () => new HttpResponse(null, { status: 204 })),
  http.get('*/households/:householdId/risk', json(getHouseholdRisk)),
  http.get('*/hospitals', json(listHospitals)),
  http.post('*/hospitals/:hospitalId/updates', json(postShiftUpdate)),
  http.get('*/hospitals/:hospitalId/sos', json(getSosInbox)),
  http.post('*/sos', json(createSos, 201)),
  http.get('*/sos/:sosId', json(getSos)),
  http.post('*/sos/:sosId/ack', json(ackSos)),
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
    const base = { ...saathiChat, lang: hi ? 'hi' : 'en', emergency: false }
    if (/sos|alert|अलर्ट/i.test(text)) return HttpResponse.json({ ...base, toolsUsed: ['start_sos'], hospitals: [],
      reply: hi ? "Papa के लिए SOS भेजें? पक्का करने के लिए 'अस्पताल को अलर्ट' दबाएँ।" : "Send an SOS for Papa? Tap 'Alert hospital' to confirm.",
      sosDraft: { memberId: 'm_01', nickname: 'Papa', type: 'other' } })
    if (/hospital|aspatal|अस्पताल/i.test(text)) return HttpResponse.json({ ...base, toolsUsed: ['find_hospitals'],
      reply: hi ? 'सबसे पास के अस्पताल:' : 'Nearest hospitals:' })
    return HttpResponse.json({ ...base, toolsUsed: ['get_my_risk'], hospitals: [],
      reply: hi ? 'Papa: बहुत खतरा (80/100)। सुबह और रात को बहुत ठंड है।' : 'Papa: danger (80/100). It is very cold, especially early morning and night.' })
  }),
  http.get('*/households/:householdId/advice', json(getHouseholdAdvice)),
)
