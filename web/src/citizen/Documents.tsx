import { useState, type ChangeEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../shared/api'
import { btnGhost, type Member } from './data'

type Doc = { documentId: string; memberId: string; name: string; contentType: string; size: number; uploadedAt: string }
const MAX = 290_000 // matches the API limit
const TYPES = ['application/pdf', 'image/jpeg', 'image/png']

/** Phone photos are several MB: shrink to 1600 px JPEG so a report photo fits the limit and stays readable. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const k = Math.min(1, 1600 / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * k)
  canvas.height = Math.round(img.height * k)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('encode'))), 'image/jpeg', 0.8))
}

const base64 = (b: Blob) => new Promise<string>((ok, fail) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result).split(',')[1])
  r.onerror = () => fail(r.error)
  r.readAsDataURL(b)
})

function useDocuments(householdId: string) {
  return useQuery({ queryKey: ['documents', householdId], queryFn: () => api<{ items: Doc[] }>(`/households/${householdId}/documents`) })
}

/** One person's reports and prescriptions, kept for their records. Saathi's advice uses the health questions, not these. */
export default function MemberDocuments({ householdId, member }: { householdId: string; member: Member }) {
  const { t, i18n } = useTranslation('citizen')
  const qc = useQueryClient()
  const docs = useDocuments(householdId)
  const [error, setError] = useState('')
  const base = `/households/${householdId}/documents`
  const refresh = () => qc.invalidateQueries({ queryKey: ['documents', householdId] })
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const blob = file.type.startsWith('image/') && file.size > MAX ? await shrink(file) : file
      if (blob.size > MAX) throw new Error('tooBig')
      const body = { memberId: member.memberId, name: file.name.slice(0, 100), contentType: blob.type, data: await base64(blob) }
      return api<Doc>(base, { method: 'POST', body: JSON.stringify(body) })
    },
    onSuccess: refresh,
    onError: (e) => setError(t((e as Error).message === 'tooBig' ? 'docs.tooBig' : 'docs.failed')),
  })
  const remove = useMutation({ mutationFn: (id: string) => api(`${base}/${id}`, { method: 'DELETE' }), onSuccess: refresh,
    onError: () => setError(t('docs.failed')) })
  async function view(d: Doc) {
    const w = window.open('', '_blank')  // opened inside the tap, or iOS Safari and Firefox block it after the fetch
    setError('')
    try {
      const full = await api<Doc & { data: string }>(`${base}/${d.documentId}`)
      const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(full.data), (c) => c.charCodeAt(0))], { type: d.contentType }))
      if (w) w.location.href = url
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch {
      w?.close()
      setError(t('docs.failed'))
    }
  }
  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    setError('')
    if (!file) return
    if (!TYPES.includes(file.type)) return setError(t('docs.badType'))
    upload.mutate(file)
  }
  const mine = docs.data?.items.filter((d) => d.memberId === member.memberId) ?? []
  const id = `docs-${member.memberId}`
  return (
    <div className="mt-3 rounded-xl bg-stone-50 p-3">
      <p id={id} className="font-semibold">{t('docs.title', { name: member.nickname })}</p>
      <p className="text-sm text-stone-700">{t('docs.help')}</p>
      {mine.length > 0 && (
        <ul aria-labelledby={id} className="mt-2 space-y-1">
          {mine.map((d) => (
            <li key={d.documentId} className="flex flex-wrap items-center gap-2">
              <span className="mr-auto">📄 {d.name} <span className="text-sm text-stone-600">· {Math.ceil(d.size / 1000)} KB · {new Date(d.uploadedAt).toLocaleDateString(i18n.language === 'hi' ? 'hi-IN' : 'en-IN')}</span></span>
              <button type="button" className={btnGhost} onClick={() => view(d)}>{t('docs.view')}</button>
              <button type="button" className={btnGhost} disabled={remove.isPending} aria-label={`${t('remove')} ${d.name}`}
                onClick={() => confirm(t('docs.confirmRemove', { name: d.name })) && remove.mutate(d.documentId)}>{t('remove')}</button>
            </li>
          ))}
        </ul>
      )}
      <label className={`${btnGhost} mt-2 cursor-pointer has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-amber-600`}>
        {upload.isPending ? t('docs.uploading') : t('docs.add')}
        <input type="file" accept={TYPES.join(',')} className="sr-only" onChange={pick} disabled={upload.isPending} />
      </label>
      {error && <p role="alert" className="mt-1 text-red-800">{error}</p>}
    </div>
  )
}
