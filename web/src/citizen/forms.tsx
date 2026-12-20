import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { Select } from '@/components/arc/select/select'
import { QueryView, s } from '@/theme/kit'
import { AGE_BANDS, HEATING, RELATIONS, type Heating, type MemberInput } from './data'

/** Name, relation and age. Health history is asked separately (History.tsx). */
export function MemberForm({ initial, submitLabel, busy, onSubmit, onCancel }: {
  initial?: MemberInput; submitLabel: string; busy?: boolean; onSubmit: (v: MemberInput) => void | Promise<unknown>; onCancel?: () => void
}) {
  const { t } = useTranslation('citizen')
  const empty: MemberInput = { nickname: '', relation: 'parent', ageBand: '18-59', conditions: [] }
  const [v, setV] = useState<MemberInput>(initial ?? empty)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    // Only the editable fields: an edited Member also carries memberId/linkedUserId, which the API rejects.
    await onSubmit({ nickname: v.nickname.trim(), relation: v.relation, ageBand: v.ageBand, conditions: v.conditions.filter((c) => c !== 'pregnant' || v.ageBand === '18-59') })
    if (!initial) setV(empty)
  }
  const relations = RELATIONS.includes(v.relation) ? RELATIONS : [v.relation, ...RELATIONS]
  return (
    <form onSubmit={submit} className={s.stack}>
      <Input label={t('member.nickname')} description={t('member.nicknameHint')} required minLength={1} maxLength={30}
        value={v.nickname} onChange={(e) => setV({ ...v, nickname: e.target.value })} />
      <div className={s.grid2} style={{ alignItems: 'start' }}>
        <Select label={t('member.relation')} value={v.relation} onValueChange={(relation) => setV({ ...v, relation })}
          options={relations.map((r) => ({ value: r, label: t(`relation.${r}`, { defaultValue: r }) }))} />
        <Select label={t('member.ageBand')} value={v.ageBand} onValueChange={(ageBand) => setV({ ...v, ageBand })}
          description={t('member.ageHelp')} options={AGE_BANDS.map((a) => ({ value: a, label: t(`age.${a}`) }))} />
      </div>
      <div className={s.row}>
        <Button type="submit" loading={busy}>{submitLabel}</Button>
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>{t('cancel')}</Button>}
      </div>
    </form>
  )
}

export function HeatingField({ value, onChange }: { value: Heating; onChange: (h: Heating) => void }) {
  const { t } = useTranslation('citizen')
  return (
    <Select label={t('household.heating')} description={t('household.heatingHelp')} value={value}
      onValueChange={(h) => onChange(h as Heating)} options={HEATING.map((h) => ({ value: h, label: t(`heating.${h}`) }))} />
  )
}

/** Kept for older screens: loading, error with retry. */
export function Status({ q }: { q: { isPending: boolean; isError: boolean; refetch: () => unknown } }) {
  return <QueryView q={q}>{() => null}</QueryView>
}
