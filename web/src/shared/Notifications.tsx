import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import PageAbout from './PageAbout'

type Note = { notificationId: string; type: string; title: string; body: string; link?: string; read: boolean; createdAt: string }
type NoteList = { items: Note[]; unread: number }

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber-600'
const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
const useNotes = () => useQuery({ queryKey: ['notifications'], queryFn: () => api<NoteList>('/notifications'), refetchInterval: 30_000 })

export function useNoteCount(enabled: boolean) {
  return useQuery({ queryKey: ['notifications'], queryFn: () => api<NoteList>('/notifications'), refetchInterval: 30_000, enabled }).data?.unread ?? 0
}

export function Bell() {
  const { t } = useTranslation()
  const n = useNotes().data?.unread ?? 0
  return (
    <Link to="/notifications" className={`relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-amber-100 ${focus}`}
      aria-label={n ? t('notificationsUnread', { count: n }) : t('notifications')}>
      <span aria-hidden="true">🔔</span>
      {n > 0 && <span aria-hidden="true" className="absolute right-0 top-0 rounded-full bg-red-700 px-1.5 text-xs font-bold text-white">{n}</span>}
    </Link>
  )
}

async function enablePush() {
  const reg = await navigator.serviceWorker.register('/sw.js')
  const key = Uint8Array.from(atob(VAPID!.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  await api('/me/push-subscriptions', { method: 'POST', body: JSON.stringify(sub.toJSON()) })
}

export default function NotificationsPage() {
  const { t, i18n } = useTranslation()
  const qc = useQueryClient()
  const q = useNotes()
  const [push, setPush] = useState<'idle' | 'on' | 'failed'>('idle')
  const read = useMutation({
    mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
  const lng = i18n.language === 'hi' ? 'hi-IN' : 'en-IN'

  return (
    <section className="space-y-4">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 className="text-2xl font-bold">{t('notifications')}</h1><PageAbout /></div>
      {VAPID && 'PushManager' in window && push !== 'on' && (
        <button type="button" className={`min-h-11 rounded-xl border border-amber-700 px-4 font-semibold text-amber-900 ${focus}`}
          onClick={() => enablePush().then(() => setPush('on'), () => setPush('failed'))}>{t('pushOn')}</button>
      )}
      {push === 'on' && <p role="status">{t('pushEnabled')}</p>}
      {push === 'failed' && <p role="alert" className="text-red-800">{t('pushFailed')}</p>}
      {q.isLoading && <p role="status">{t('loadingNotes')}</p>}
      {q.isError && <p role="alert" className="text-red-800">{t('notesError')}</p>}
      {q.data?.items.length === 0 && <p>{t('noNotes')}</p>}
      <ul className="space-y-2">
        {q.data?.items.map((n) => (
          <li key={n.notificationId} className={`rounded-2xl border p-4 ${n.read ? 'border-stone-200 bg-white' : 'border-amber-400 bg-amber-100'}`}>
            <p className="font-semibold">{n.title}</p>
            <p>{n.body}</p>
            <p className="text-sm text-stone-600">{new Date(n.createdAt).toLocaleString(lng, { dateStyle: 'medium', timeStyle: 'short' })}</p>
            <div className="mt-2 flex gap-2">
              {n.link && <Link to={n.link} className={`inline-flex min-h-11 items-center underline ${focus}`}>{t('openNote')}</Link>}
              {!n.read && (
                <button type="button" onClick={() => read.mutate(n.notificationId)} className={`min-h-11 rounded-lg px-3 underline ${focus}`}>
                  {t('markRead')}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
