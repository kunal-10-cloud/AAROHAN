import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { FileText, Trash2 } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Checkbox } from '@/components/arc/checkbox/checkbox'
import { FileDropzone } from '@/components/arc/file-dropzone/file-dropzone'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import { Alert } from '@/components/arc/alert/alert'
import { QueryView, StatusMark, s, icon } from '@/theme/kit'
import { api } from '../shared/api'
import qcss from './Questionnaire.module.css'
import Questionnaire, { ageBandOf, toHistory, type Answers } from './Questionnaire'
import { useRecords, useSetHousehold, type Household, type MedicalHistory, type MedicalRecord, type Member } from './data'

const TYPES = ['application/pdf', 'image/jpeg', 'image/png']
const MAX = 4 * 1024 * 1024  // API Gateway caps requests at 6 MB; 4 MB stays under it once base64-encoded

const toBase64 = (f: File) => new Promise<string>((ok, bad) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result).split(',')[1] ?? '')
  r.onerror = () => bad(r.error)
  r.readAsDataURL(f)
})

/** One member's medical history: upload files (with suggestions to confirm) or answer a few questions. */
export default function HistoryEditor({ household, member, onSaved }: { household: Household; member: Member; onSaved?: () => void }) {
  const { t } = useTranslation('citizen')
  const set = useSetHousehold()
  const qc = useQueryClient()
  const base = `/households/${household.householdId}/members/${member.memberId}`
  const [tab, setTab] = useState('upload')
  const [review, setReview] = useState<MedicalRecord | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [stored, setStored] = useState(false)
  const h = member.history
  const records = useRecords(household.householdId, member.memberId)

  const save = useMutation({
    mutationFn: (body: { conditions: string[]; history: MedicalHistory; ageBand?: string }) =>
      api<Member>(base, { method: 'PATCH', body: JSON.stringify({ nickname: member.nickname, relation: member.relation, ageBand: member.ageBand, ...body }) }),
    onSuccess: (_r, body) => {
      set((x) => ({ ...x, members: x.members.map((m) => (m.memberId === member.memberId ? { ...m, ...body } : m)) }))
      qc.invalidateQueries({ queryKey: ['recs'] })
      onSaved?.()
    },
  })
  const del = useMutation({
    mutationFn: (id: string) => api(`${base}/records/${id}`, { method: 'DELETE' }),
    onSuccess: (_r, id) => qc.setQueryData<{ items: MedicalRecord[] }>(['records', household.householdId, member.memberId], (x) => x && { items: x.items.filter((r) => r.recordId !== id) }),
  })

  const sources = (add: 'questions' | 'records') => [...new Set([...(h?.sources ?? []), add])]
  const stamp = () => new Date().toISOString()

  const upload = async (item: { file?: File }) => {
    const f = item.file!
    if (!TYPES.includes(f.type)) throw new Error(t('hist.badType'))
    const rec = await api<MedicalRecord>(`${base}/records`, { method: 'POST', body: JSON.stringify({ fileName: f.name.slice(0, 100), contentType: f.type, dataBase64: await toBase64(f) }) })
    qc.setQueryData<{ items: MedicalRecord[] }>(['records', household.householdId, member.memberId], (x) => ({ items: [rec, ...(x?.items ?? [])] }))
    if (rec.status === 'readyForReview' && rec.suggestions) { setReview(rec); setPicked(rec.suggestions.conditions) } else { setStored(true) }
  }

  const answerQuestions = (a: Answers) => {
    const { conditions, history } = toHistory(a, h)
    return save.mutateAsync({ conditions, history, ageBand: a.age === undefined ? member.ageBand : ageBandOf(a.age) })
  }

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList aria-label={t('hist.how', { name: member.nickname })}>
        <TabsTrigger value="upload">{t('hist.tabUpload')}</TabsTrigger>
        <TabsTrigger value="questions">{t('hist.tabQuestions')}</TabsTrigger>
      </TabsList>

      <TabsContent value="upload">
        <div className={s.stack} style={{ paddingBlockStart: 'var(--gap-4)' }}>
          <p className={s.small}>{t('hist.uploadIntro')}</p>
          <FileDropzone accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" maxFiles={3} maxSize={MAX}
            label={t('hist.dropLabel')} description={t('hist.dropText')} note={t('hist.dropNote')} dropLabel={t('hist.dropHover')} onUpload={upload} />

          {review?.suggestions && (
            <section className={s.card} aria-labelledby="sug-h" style={{ background: 'var(--surface-muted)' }}>
              <h4 id="sug-h" className={s.h3}>{t('hist.suggestTitle', { file: review.fileName })}</h4>
              <p className={s.small}>{t('hist.suggestIntro')}</p>
              {review.suggestions.conditions.map((c) => (
                <div key={c} className={s.stackSm}>
                  <Checkbox label={t(`condition.${c}`, { defaultValue: c })} checked={picked.includes(c)}
                    onCheckedChange={(v) => setPicked((x) => (v === true ? [...x, c] : x.filter((y) => y !== c)))} />
                  {review.suggestions!.evidence.filter((e) => e.condition === c).map((e) => (
                    <blockquote key={e.quote} className={s.quote}>{t('hist.quote', { quote: e.quote })}</blockquote>
                  ))}
                </div>
              ))}
              <div className={s.row}>
                <Button loading={save.isPending} onClick={() => save.mutateAsync({
                  conditions: [...new Set([...member.conditions, ...picked])],
                  history: { ...h, answered: true, sources: sources('records'), updatedAt: stamp() },
                }).then(() => setReview(null))}>{t('hist.confirm')}</Button>
                <Button variant="ghost" onClick={() => setReview(null)}>{t('hist.skip')}</Button>
              </div>
            </section>
          )}
          {stored && (
            <Alert tone="info" title={t('hist.storedTitle')} onDismiss={() => setStored(false)}>
              <span style={{ display: 'block' }}>{t('hist.storedText')}</span>
              <span style={{ display: 'block', marginBlockStart: 'var(--gap-2)' }}><Button size="sm" variant="secondary" onClick={() => { setStored(false); setTab('questions') }}>{t('hist.toQuestions')}</Button></span>
            </Alert>
          )}

          <h4 className={s.h3}>{t('hist.files')}</h4>
          <QueryView q={records} lines={2} empty={records.data?.items.length === 0} emptyTitle={t('hist.noFiles')} emptyText={t('hist.noFilesText')}>
            {() => (
              <ul className={s.list}>
                {records.data!.items.map((r) => (
                  <li key={r.recordId} className={`${s.row} ${s.between}`}>
                    <span className={s.row} style={{ minInlineSize: 0 }}>
                      <FileText {...icon} color="var(--text-secondary)" />
                      <span style={{ overflowWrap: 'anywhere' }}>{r.fileName}</span>
                      <StatusMark tone={r.status === 'unreadable' ? 'caution' : r.status === 'stored' ? 'stale' : 'safe'}>{t(`hist.status.${r.status}`)}</StatusMark>
                    </span>
                    <Button size="sm" variant="ghost" aria-label={t('hist.deleteFile', { file: r.fileName })} loading={del.isPending && del.variables === r.recordId} onClick={() => del.mutate(r.recordId)}>
                      <Trash2 {...icon} />{t('remove')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </QueryView>
          <p className={s.small}>{t('hist.privacy')}</p>
        </div>
      </TabsContent>

      <TabsContent value="questions" className={qcss.panel}>
        {save.isSuccess && <p role="status" className={s.small} style={{ paddingBlockStart: 'var(--gap-4)' }}>{t('household.saved')}</p>}
        <Questionnaire key={save.isSuccess ? 'done' : 'q'} member={member} saving={save.isPending} error={save.isError} onSave={answerQuestions} />
      </TabsContent>
    </Tabs>
  )
}
