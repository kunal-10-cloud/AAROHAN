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
