import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowRight, CheckCircle2, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { Stepper } from '@/components/arc/stepper/stepper'
import { Select } from '@/components/arc/select/select'
import { StatusMark, cx, s, icon } from '@/theme/kit'
import { api } from '../shared/api'
import { districtOf, useSetHousehold, type Heating, type Household, type Member, type MemberInput } from './data'
import { HeatingField, MemberForm } from './forms'
import HistoryEditor from './History'
import LocationPicker, { type Spot } from './LocationPicker'
import PageAbout from '../shared/PageAbout'

export function useMemberMutations(h: Household | null) {
  const set = useSetHousehold()
  const base = `/households/${h?.householdId}/members`
  return {
    add: useMutation({
      mutationFn: (m: MemberInput) => api<Member>(base, { method: 'POST', body: JSON.stringify(m) }),
      onSuccess: (m, v) => set((x) => ({ ...x, members: [...x.members, { ...v, ...m }] })),
    }),
    update: useMutation({
      mutationFn: ({ id, m }: { id: string; m: MemberInput }) => api<Member>(`${base}/${id}`, { method: 'PATCH', body: JSON.stringify(m) }),
      onSuccess: (_r, { id, m }) => set((x) => ({ ...x, members: x.members.map((y) => (y.memberId === id ? { ...y, ...m } : y)) })),
    }),
    remove: useMutation({
      mutationFn: (id: string) => api(`${base}/${id}`, { method: 'DELETE' }),
      onSuccess: (_r, id) => set((x) => ({ ...x, members: x.members.filter((y) => y.memberId !== id) })),
    }),
  }
}

/** Members list with edit and remove in place; the add form sits under it. */
export function MembersEditor({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const { add, update, remove } = useMemberMutations(household)
  const [editing, setEditing] = useState<string | null>(null)
  const full = household.members.length >= 8
  return (
    <div className={s.stack}>
      {household.members.length > 0 && (
        <ul className={s.list} aria-label={t('household.members')}>
          {household.members.map((m) => (
            <li key={m.memberId} className={s.stackSm}>
              {editing === m.memberId ? (
                <MemberForm initial={m} submitLabel={t('save')} busy={update.isPending} onCancel={() => setEditing(null)}
                  onSubmit={(v) => update.mutateAsync({ id: m.memberId, m: { ...v, history: m.history } }).then(() => setEditing(null))} />
              ) : (
                <div className={cx(s.row, s.between)}>
                  <span className={s.stackSm} style={{ gap: 2 }}>
                    <span className={s.h3}>{m.nickname}</span>
                    <span className={s.small}>{t(`relation.${m.relation}`, { defaultValue: m.relation })} · {t(`age.${m.ageBand}`)}</span>
                  </span>
                  <span className={s.row}>
                    <Button size="sm" variant="ghost" aria-label={t('editName', { name: m.nickname })} onClick={() => setEditing(m.memberId)}><Pencil {...icon} />{t('edit')}</Button>
                    <Button size="sm" variant="ghost" aria-label={t('removeName', { name: m.nickname })} loading={remove.isPending && remove.variables === m.memberId}
                      onClick={() => { if (confirm(t('confirmRemove', { name: m.nickname }))) remove.mutate(m.memberId) }}><Trash2 {...icon} />{t('remove')}</Button>
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {full ? <p className={s.small}>{t('household.max')}</p> : (
        <section className={cx(s.card, s.muted)} aria-labelledby="add-h">
          <h3 id="add-h" className={s.h3}>{t('household.addMember')}</h3>
          <MemberForm submitLabel={t('onboarding.add')} busy={add.isPending} onSubmit={(m) => add.mutateAsync(m)} />
        </section>
      )}
      {[add, update, remove].some((x) => x.isError) && <p role="alert" style={{ color: 'var(--danger)' }}>{t('error')}</p>}
    </div>
  )
}

/** Answered / not answered, as words and an icon. */
export function HistoryMark({ m }: { m: Member }) {
  const { t } = useTranslation('citizen')
  return m.history?.answered
    ? <StatusMark tone="safe">{t('hist.done')}</StatusMark>
    : <StatusMark tone="stale">{t('hist.notYet')}</StatusMark>
}

export default function Onboarding({ household, onDone }: { household: Household | null; onDone: () => void }) {
  const { t } = useTranslation('citizen')
  const qc = useQueryClient()
  const [step, setStep] = useState(household ? 1 : 0)
  const [spot, setSpot] = useState<Spot>({ districtId: household?.districtId ?? '', lat: household?.lat, lon: household?.lon, placeName: household?.placeName })
  const [heating, setHeating] = useState<Heating>(household?.heating ?? 'none')
  const [name, setName] = useState(household?.name ?? '')
  const [who, setWho] = useState('')
  const create = useMutation({
    mutationFn: () => api<Household>(household ? `/households/${household.householdId}` : '/households', {
      method: household ? 'PATCH' : 'POST',
      body: JSON.stringify({ districtId: spot.districtId, heating, name: name.trim() || undefined, lat: spot.lat, lon: spot.lon, placeName: spot.placeName }),
    }),
    onSuccess: (h) => { qc.setQueryData<Household | null>(['household'], (x) => ({ ...h, members: x?.members ?? h.members ?? [] })); setStep(1) },
  })
  const members = household?.members ?? []
  const current = members.find((m) => m.memberId === who) ?? members[0]
  const steps = [
    { id: 'loc', label: t('ob.stepLocation') }, { id: 'fam', label: t('ob.stepFamily') },
    { id: 'hist', label: t('ob.stepHistory') }, { id: 'rev', label: t('ob.stepReview') },
  ]
  const titles = [t('ob.locTitle'), t('ob.famTitle'), t('ob.histTitle'), t('ob.revTitle'), t('ob.doneTitle')]
  const intros = [t('ob.locIntro'), t('ob.famIntro'), t('ob.histIntro'), t('ob.revIntro'), t('ob.doneIntro')]
  const back = step > 0 && step < 4 && <Button variant="ghost" onClick={() => setStep(step - 1)}><ArrowLeft {...icon} />{t('wizard.back')}</Button>

  return (
    <section className={cx(s.page, s.narrow)} aria-labelledby="ob-h">
      {step < 4 && <Stepper steps={steps} current={step} compact label={t('ob.progress')} onStepSelect={(i) => (i === 0 || household) && setStep(i)} />}
      <header className={s.stackSm}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 id="ob-h" className={s.h1} tabIndex={-1}>{titles[step]}</h1><PageAbout page="onboarding" /></div>
        <p className={s.body} style={{ color: 'var(--text-secondary)' }}>{intros[step]}</p>
      </header>

      {step === 0 && (
        <form className={s.card} onSubmit={(e) => { e.preventDefault(); create.mutate() }}>
          <LocationPicker value={spot} onChange={setSpot} />
          <HeatingField value={heating} onChange={setHeating} />
          <Input label={t('household.name')} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          {create.isError && <p role="alert" style={{ color: 'var(--danger)', margin: 0 }}>{t('error')}</p>}
          <Button type="submit" size="lg" disabled={!spot.districtId} loading={create.isPending}>{t('wizard.next')}<ArrowRight {...icon} /></Button>
          {!spot.districtId && <p className={s.small}>{t('ob.needPlace')}</p>}
        </form>
      )}

      {step === 1 && household && (
        <div className={s.stack}>
          <div className={s.card}><MembersEditor household={household} /></div>
          <div className={cx(s.row, s.between)}>
            {back}
            <Button size="lg" disabled={members.length === 0} onClick={() => setStep(2)}>{t('wizard.next')}<ArrowRight {...icon} /></Button>
          </div>
        </div>
      )}

      {step === 2 && household && current && (
        <div className={s.stack}>
          {members.length > 1 && (
            <Select label={t('ob.whichMember')} value={current.memberId} onValueChange={setWho}
              options={members.map((m) => ({ value: m.memberId, label: m.nickname }))} />
          )}
          <div className={s.card}>
            <div className={cx(s.row, s.between)}><h2 className={s.h2}>{current.nickname}</h2><HistoryMark m={current} /></div>
            <HistoryEditor key={current.memberId} household={household} member={current} />
          </div>
          <p className={s.small}>{t('ob.histLater')}</p>
          <div className={cx(s.row, s.between)}>
            {back}
            <Button size="lg" onClick={() => setStep(3)}>{t('wizard.next')}<ArrowRight {...icon} /></Button>
          </div>
        </div>
      )}

      {step === 3 && household && (
        <div className={s.stack}>
          <div className={s.card}>
            <div className={cx(s.row, s.between)}>
              <h2 className={s.h3}>{t('ob.stepLocation')}</h2>
              <Button size="sm" variant="ghost" onClick={() => setStep(0)}><Pencil {...icon} />{t('edit')}</Button>
            </div>
            <p className={s.body}>{household.lat != null ? t('ob.revHome', { district: districtOf(household.districtId)?.name }) : t('ob.revDistrict', { district: districtOf(household.districtId)?.name })}</p>
            <p className={s.small}>{t('household.heating')}: {t(`heating.${household.heating}`)}</p>
          </div>
          <div className={s.card}>
            <div className={cx(s.row, s.between)}>
              <h2 className={s.h3}>{t('ob.stepFamily')}</h2>
              <Button size="sm" variant="ghost" onClick={() => setStep(1)}><Pencil {...icon} />{t('edit')}</Button>
            </div>
            <ul className={s.list}>
              {members.map((m) => (
                <li key={m.memberId} className={cx(s.row, s.between)}>
                  <span className={s.stackSm} style={{ gap: 2 }}>
                    <span style={{ fontWeight: 500 }}>{m.nickname} · <span className={s.small}>{t(`age.${m.ageBand}`)}</span></span>
                    <span className={s.small}>{m.conditions.length ? m.conditions.map((c) => t(`condition.${c}`)).join(', ') : m.history?.answered ? t('hist.noneShort') : t('hist.unknown')}</span>
                  </span>
                  <button type="button" className={s.link} style={{ background: 'none', border: 0, padding: 0, font: 'inherit', cursor: 'pointer' }}
                    onClick={() => { setWho(m.memberId); setStep(2) }}><HistoryMark m={m} /></button>
                </li>
              ))}
            </ul>
          </div>
          <div className={cx(s.row, s.between)}>
            {back}
            <Button size="lg" onClick={() => setStep(4)}>{t('ob.finish')}<CheckCircle2 {...icon} /></Button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className={s.card} style={{ justifyItems: 'start' }}>
          <CheckCircle2 size={32} strokeWidth={1.75} color="var(--success)" aria-hidden="true" />
          <ul className={s.bullets}>
            {(t('ob.doneList', { returnObjects: true }) as string[]).map((x) => <li key={x} className={s.body}>{x}</li>)}
          </ul>
          <Button size="lg" onClick={onDone}>{t('wizard.goHome')}<ArrowRight {...icon} /></Button>
        </div>
      )}
    </section>
  )
}
