import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { cx, s, icon } from '@/theme/kit'
import { api } from '../shared/api'
import { useSetHousehold, type Heating, type Household } from './data'
import { HeatingField } from './forms'
import HistoryEditor from './History'
import LocationPicker, { type Spot } from './LocationPicker'
import { HistoryMark, MembersEditor } from './Onboarding'
import PageAbout from '../shared/PageAbout'

/** Profile: home location, members and each member's medical history, editable any time. */
export default function HouseholdPage({ household: h }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const { hash } = useLocation()
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }) }, [hash])
  const set = useSetHousehold()
  const [spot, setSpot] = useState<Spot>({ districtId: h.districtId, lat: h.lat, lon: h.lon, placeName: h.placeName })
  const [heating, setHeating] = useState<Heating>(h.heating)
  const [name, setName] = useState(h.name ?? '')
  const [open, setOpen] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: () => api<Household>(`/households/${h.householdId}`, { method: 'PATCH',
      body: JSON.stringify({ districtId: spot.districtId, heating, name: name.trim() || undefined, lat: spot.lat, lon: spot.lon, placeName: spot.placeName }) }),
    onSuccess: () => set((x) => ({ ...x, districtId: spot.districtId, heating, name: name.trim() || x.name, lat: spot.lat ?? x.lat, lon: spot.lon ?? x.lon, placeName: spot.placeName ?? x.placeName })),
  })
  return (
    <div className={cx(s.page)} style={{ maxInlineSize: '48rem' }}>
      <header className={s.stackSm}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-2)' }}><h1 className={s.h1}>{t('household.title')}</h1><PageAbout /></div>
        <p className={s.body} style={{ color: 'var(--text-secondary)' }}>{t('profile.intro')}</p>
      </header>

      <section className={s.card} aria-labelledby="home-h">
        <h2 id="home-h" className={s.h2}>{t('profile.home')}</h2>
        <form className={s.stack} onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
          <LocationPicker value={spot} onChange={setSpot} />
          <HeatingField value={heating} onChange={setHeating} />
          <Input label={t('household.name')} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <div className={s.row}>
            <Button type="submit" loading={save.isPending}>{t('save')}</Button>
            {save.isSuccess && <span role="status" className={s.small}>{t('household.saved')}</span>}
            {save.isError && <span role="alert" style={{ color: 'var(--danger)' }}>{t('error')}</span>}
          </div>
        </form>
      </section>

      <section className={s.card} aria-labelledby="mem-h">
        <h2 id="mem-h" className={s.h2}>{t('household.members')}</h2>
        <MembersEditor household={h} />
      </section>

      <section className={s.card} aria-labelledby="hist-h">
        <div className={s.stackSm}>
          <h2 id="hist-h" className={s.h2}>{t('profile.history')}</h2>
          <p className={s.small}>{t('profile.historyIntro')}</p>
        </div>
        <ul className={s.list}>
          {h.members.map((m) => (
            <li key={m.memberId} className={s.stack}>
              <div className={cx(s.row, s.between)}>
                <span className={s.stackSm} style={{ gap: 2 }}>
                  <span className={s.h3}>{m.nickname}</span>
                  <span className={s.small}>{m.conditions.length ? m.conditions.map((c) => t(`condition.${c}`)).join(', ') : m.history?.answered ? t('hist.noneShort') : t('hist.unknown')}</span>
                </span>
                <span className={s.row}>
                  <HistoryMark m={m} />
                  <Button size="sm" variant="secondary" aria-expanded={open === m.memberId} onClick={() => setOpen(open === m.memberId ? null : m.memberId)}>
                    {open === m.memberId ? <ChevronUp {...icon} /> : <ChevronDown {...icon} />}{open === m.memberId ? t('profile.close') : t('profile.update')}
                  </Button>
                </span>
              </div>
              {open === m.memberId && <HistoryEditor household={h} member={m} />}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
