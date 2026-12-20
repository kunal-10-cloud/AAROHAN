import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../shared/api'
import { btnGhost, useSetHousehold, type Household, type Member, type MemberInput } from './data'
import { HouseholdForm, MemberForm } from './forms'
import MemberDocuments from './Documents'

export default function HouseholdPage({ household: h }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const set = useSetHousehold()
  const [editing, setEditing] = useState<string | null>(null)
  const base = `/households/${h.householdId}`
  const patchHh = useMutation({
    mutationFn: (v: { name: string; districtId: string; heating: Household['heating'] }) => api<Household>(base, { method: 'PATCH', body: JSON.stringify({ ...v, name: v.name || undefined }) }),
    onSuccess: (r, v) => set((x) => ({ ...x, ...r, ...v, members: x.members })),
  })
  const add = useMutation({
    mutationFn: (m: MemberInput) => api<Member>(`${base}/members`, { method: 'POST', body: JSON.stringify(m) }),
    onSuccess: (m, v) => set((x) => ({ ...x, members: [...x.members, { ...m, ...v, memberId: x.members.some((y) => y.memberId === m.memberId) ? `${m.memberId}_${Date.now()}` : m.memberId }] })),
  })
  const update = useMutation({
    mutationFn: ({ id, m }: { id: string; m: MemberInput }) => api<Member>(`${base}/members/${id}`, { method: 'PATCH', body: JSON.stringify(m) }),
    onSuccess: (_r, { id, m }) => { setEditing(null); set((x) => ({ ...x, members: x.members.map((y) => (y.memberId === id ? { ...y, ...m } : y)) })) },
  })
  const remove = useMutation({
    mutationFn: (id: string) => api(`${base}/members/${id}`, { method: 'DELETE' }),
    onSuccess: (_r, id) => set((x) => ({ ...x, members: x.members.filter((y) => y.memberId !== id) })),
  })
  const err = [patchHh, add, update, remove].some((m) => m.isError)
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-bold">{t('household.title')}</h1>
      <div>
        <h2 className="mb-2 text-lg font-bold">{t('household.members')}</h2>
        <ul className="space-y-2">
          {h.members.map((m) => (
            <li key={m.memberId} className="rounded-xl border border-amber-200 bg-white p-3">
              {editing === m.memberId ? (
                <MemberForm initial={m} submitLabel={t('save')} busy={update.isPending} onCancel={() => setEditing(null)}
                  onSubmit={(v) => update.mutate({ id: m.memberId, m: v })} />
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="mr-auto">
                    <p className="font-bold">{m.nickname}</p>
                    <p className="text-sm text-stone-600">
                      {t(`relation.${m.relation}`, { defaultValue: m.relation })} · {t(`age.${m.ageBand}`)}
                      {m.conditions.length > 0 && ' · ' + m.conditions.map((c) => t(`condition.${c}`)).join(', ')}
                    </p>
                  </div>
                  <button className={btnGhost} onClick={() => setEditing(m.memberId)} aria-label={`${t('edit')} ${m.nickname}`}>{t('edit')}</button>
                  <button className={btnGhost} disabled={h.members.length <= 1 || remove.isPending} aria-label={`${t('remove')} ${m.nickname}`}
                    onClick={() => confirm(t('confirmRemove', { name: m.nickname })) && remove.mutate(m.memberId)}>{t('remove')}</button>
                </div>
              )}
              <MemberDocuments householdId={h.householdId} member={m} />
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className="mb-2 text-lg font-bold">{t('household.addMember')}</h2>
        {h.members.length >= 8 ? <p>{t('household.max')}</p> :
          <MemberForm submitLabel={t('onboarding.add')} busy={add.isPending} onSubmit={(v) => add.mutate(v)} />}
      </div>
      <div>
        <h2 className="mb-2 text-lg font-bold">{t('household.settings')}</h2>
        <HouseholdForm initial={h} submitLabel={t('save')} busy={patchHh.isPending} onSubmit={(v) => patchHh.mutate(v)} />
        {patchHh.isSuccess && <p role="status" className="mt-2 text-green-800">{t('household.saved')}</p>}
      </div>
      {err && <p role="alert" className="text-red-800">{t('error')}</p>}
    </section>
  )
}
