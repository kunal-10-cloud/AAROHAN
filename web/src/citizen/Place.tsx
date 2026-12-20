import { createContext, useContext, useState, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { House, MapPin } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'
import { cx, s, icon } from '@/theme/kit'
import { api } from '../shared/api'
import { districtOf, homePoint, useSetHousehold, type Household, type Pos } from './data'
import LocationPicker, { type Spot } from './LocationPicker'

type Away = Spot | null
const Ctx = createContext<[Away, (v: Away) => void]>([null, () => {}])

export function PlaceProvider({ children }: { children: ReactNode }) {
  const st = useState<Away>(null)
  return <Ctx.Provider value={st}>{children}</Ctx.Provider>
}

/** The point the family is looking at: home (saved) or another area picked for now. */
export function useViewPoint(h: Household): Pos & { isHome: boolean; source: 'home' | 'district'; name: string } {
  const [away] = useContext(Ctx)
  if (away) {
    const d = districtOf(away.districtId)
    return { lat: away.lat ?? d?.lat ?? 0, lon: away.lon ?? d?.lon ?? 0, isHome: false, source: away.lat != null ? 'home' : 'district', name: away.placeName ?? d?.name ?? '' }
  }
  return { ...homePoint(h), isHome: true, name: h.placeName ?? districtOf(h.districtId)?.name ?? '' }
}

/** "Viewing: Home / another area" with a picker. Changing area never changes the saved home unless asked. */
export function PlaceSwitcher({ household }: { household: Household }) {
  const { t } = useTranslation('citizen')
  const [away, setAway] = useContext(Ctx)
  const set = useSetHousehold()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Spot>(away ?? { districtId: household.districtId, lat: household.lat, lon: household.lon, placeName: household.placeName })
  const vp = useViewPoint(household)
  const saveHome = useMutation({
    mutationFn: (v: Spot) => api<Household>(`/households/${household.householdId}`, { method: 'PATCH', body: JSON.stringify({ districtId: v.districtId, lat: v.lat, lon: v.lon, placeName: v.placeName }) }),
    onSuccess: (_r, v) => { set((x) => ({ ...x, districtId: v.districtId, lat: v.lat ?? x.lat, lon: v.lon ?? x.lon, placeName: v.placeName ?? x.placeName })); setAway(null); setOpen(false) },
  })
  return (
    <div className={cx(s.row, s.between)} style={{ padding: 'var(--gap-2) var(--gap-3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-panel)', background: 'var(--surface)' }}>
      <p className={s.row} style={{ margin: 0, minInlineSize: 0 }} aria-live="polite">
        {vp.isHome ? <House {...icon} color="var(--accent)" /> : <MapPin {...icon} color="var(--status-high)" />}
        <span>{vp.isHome ? t('place.viewingHome', { name: vp.name }) : t('place.viewingAway', { name: vp.name })}</span>
      </p>
      <span className={s.row}>
        {!vp.isHome && <Button size="sm" variant="ghost" onClick={() => setAway(null)}>{t('place.backHome')}</Button>}
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setDraft(away ?? { districtId: household.districtId, lat: household.lat, lon: household.lon, placeName: household.placeName }) }}>
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}><MapPin {...icon} />{t('place.change')}</Button>
          <DialogContent title={t('place.title')} description={t('place.intro')}>
            <div className={s.stack}>
              <LocationPicker value={draft} onChange={setDraft} why={false} />
              <div className={s.row}>
                <Button disabled={!draft.districtId} onClick={() => { setAway(draft); setOpen(false) }}>{t('place.show')}</Button>
                <Button variant="secondary" disabled={!draft.districtId} loading={saveHome.isPending} onClick={() => saveHome.mutate(draft)}>
                  <House {...icon} />{t('place.makeHome')}
                </Button>
              </div>
              <p className={s.small}>{t('place.homeNote')}</p>
              {saveHome.isError && <p role="alert" style={{ color: 'var(--danger)', margin: 0 }}>{t('error')}</p>}
            </div>
          </DialogContent>
        </Dialog>
      </span>
    </div>
  )
}
