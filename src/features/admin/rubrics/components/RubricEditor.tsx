import { useId, useMemo, useState, type FormEvent } from 'react'
import { useToast } from '@/components/toast/toastContext'
import { Plus, Trash2 } from 'lucide-react'
import { z } from 'zod'
import { AdminField } from '../../components/AdminField'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { requiredText } from '@/lib/validation/fields'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import { adminErrorCode, adminErrorMessage } from '../../lib/adminErrors'
import { activateRubric, createRubric, updateRubric } from '../api/rubricApi'
import { activationProblem, CRITERION_NAMES, requiredBands, rubricRequest, taskCriteria } from '../lib/rubricDraft'
import { RUBRIC_BANDS, rubricRequestSchema, type RubricRequest } from '../types'
import { CriterionEditor } from './CriterionEditor'
import { RubricTabs, type RubricTab } from './RubricTabs'
import { useAdminError } from '../../lib/useAdminError'

/**
 * Every input of the editor has a flat key (`sourceNote`, `c0_name`, `c0_b1_descriptor`, `e0_essay`…) so each can show
 * its own message. The structural rules of `rubricRequestSchema` (a repeated criterion code, a repeated band…) are run
 * on the whole draft and their messages are moved onto the keys of the inputs they are about.
 */
function flatKey(path: readonly PropertyKey[]): string {
  const [first, index, second, subIndex, last] = path
  if (first === 'criteria' && typeof index === 'number') {
    if (second === 'bandDescriptors' && typeof subIndex === 'number') return `c${index}_b${subIndex}_${String(last ?? 'band')}`
    return `c${index}_${String(second ?? 'criterion')}`
  }
  if (first === 'examples' && typeof index === 'number') return `e${index}_${String(second ?? 'example')}`
  return path.map(String).join('_')
}

/** The bands of every criterion and the number of examples: the schema only needs to be rebuilt when these change. */
function shapeOf(draft: RubricRequest): string {
  return `${draft.criteria.map((criterion) => criterion.bandDescriptors.map((item) => item.band).join(' ')).join(',')}|${draft.examples.length}`
}

function flatValues(draft: RubricRequest): Record<string, unknown> {
  const values: Record<string, unknown> = { sourceNote: draft.sourceNote, systemPrompt: draft.systemPrompt ?? '', whole: draft }
  draft.criteria.forEach((criterion, i) => {
    values[`c${i}_name`] = criterion.name
    values[`c${i}_description`] = criterion.description
    criterion.bandDescriptors.forEach((item, j) => { values[`c${i}_b${j}_descriptor`] = item.descriptor })
  })
  draft.examples.forEach((example, i) => {
    values[`e${i}_prompt`] = example.prompt
    values[`e${i}_essay`] = example.essay
    values[`e${i}_commentary`] = example.commentary
  })
  return values
}

function rubricFormSchema(draft: RubricRequest) {
  const shape: Record<string, z.ZodType> = { sourceNote: requiredText('Nguồn rubric', 10000), systemPrompt: z.string(), whole: z.unknown() }
  draft.criteria.forEach((criterion, i) => {
    const n = i + 1
    shape[`c${i}_name`] = requiredText(`Tên tiêu chí ${n}`, 120)
    shape[`c${i}_description`] = requiredText(`Mô tả tiêu chí ${n}`, 20000)
    criterion.bandDescriptors.forEach((item, j) => { shape[`c${i}_b${j}_descriptor`] = requiredText(`Mô tả band ${item.band.toFixed(1)} của tiêu chí ${n}`, 20000) })
  })
  draft.examples.forEach((_, i) => {
    const n = i + 1
    shape[`e${i}_prompt`] = requiredText(`Đề bài mẫu ${n}`, 20000)
    shape[`e${i}_essay`] = requiredText(`Bài viết mẫu ${n}`, 50000)
    shape[`e${i}_commentary`] = requiredText(`Nhận xét bài mẫu ${n}`, 20000)
  })
  return z.object(shape).superRefine((values, ctx) => {
    const parsed = rubricRequestSchema.safeParse(values.whole)
    if (parsed.success) return
    for (const issue of parsed.error.issues) ctx.addIssue({ code: 'custom', path: [flatKey(issue.path)], message: issue.message })
  })
}

/** The tab that holds the input with this key. */
function tabOf(key: string): string {
  const part = /^([ce])(\d+)_/.exec(key)
  if (!part) return 'general'
  return part[1] === 'c' ? `c${part[2]}` : 'examples'
}

export function RubricEditor({ initial, persisted, onSaved, onActivated, onCancel }: {
  initial: RubricRequest; persisted: boolean; onSaved: () => void; onActivated: () => void; onCancel: () => void
}) {
  const { confirm, confirmDialog } = useAdminConfirm()
  const [draft, setDraft] = useState(initial)
  const [saved, setSaved] = useState(persisted)
  const [dirty, setDirty] = useState(!persisted)
  const [busy, setBusy] = useState(false)
  const [, setError] = useAdminError()
  const { toast } = useToast()
  /** What is missing before this rubric can be activated; it is about the whole rubric, so it sits at the foot. */
  const [activationError, setActivationError] = useState<string | null>(null)
  const shape = shapeOf(draft)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the field names follow `shape`; their values come in through `flatValues`
  const schema = useMemo(() => rubricFormSchema(draft), [shape])
  const form = useFormErrors(schema, flatValues(draft))
  const idPrefix = useId()
  const [tab, setTab] = useState('general')
  /** The band being edited, kept while switching criteria so the same band can be compared across them. */
  const [band, setBand] = useState(() => requiredBands(initial.task)[0]!)
  function change(next: RubricRequest) { setDraft(next); setDirty(true); setActivationError(null) }
  function setCriteria(criteria: RubricRequest['criteria']) {
    change({ ...draft, criteria: criteria.map((item, position) => ({ ...item, sortOrder: position + 1 })) })
  }
  // The criteria are fixed by the task. A draft saved without one, or with one too many, can still be put right.
  const expected = taskCriteria(draft.task)
  const missing = expected.find((code) => !draft.criteria.some((item) => item.code === code))
  function isExtra(index: number) {
    const { code } = draft.criteria[index]!
    return !expected.includes(code) || draft.criteria.findIndex((item) => item.code === code) !== index
  }
  function remove(index: number) {
    setCriteria(draft.criteria.filter((_, position) => position !== index))
    setTab(draft.criteria.length > 1 ? `c${Math.max(0, index - 1)}` : 'general')
  }
  function addCriterion(code: RubricRequest['criteria'][number]['code']) {
    const first = requiredBands(draft.task)[0]!
    setCriteria([...draft.criteria, { code, name: CRITERION_NAMES[code], description: '', sortOrder: 0, bandDescriptors: [{ band: first, descriptor: '' }] }])
    setTab(`c${draft.criteria.length}`)
    setBand(first)
  }
  /** Opens the tab and the band of the first thing that is wrong, so the focus has an input to land on. */
  function showFirstError() {
    const order = ['general', ...draft.criteria.map((_, index) => `c${index}`), 'examples']
    const [key] = Object.keys(form.errors).sort((a, b) => order.indexOf(tabOf(a)) - order.indexOf(tabOf(b)))
    if (!key) return
    setTab(tabOf(key))
    const at = /^c(\d+)_b(\d+)_/.exec(key)
    if (at) setBand(draft.criteria[Number(at[1])]!.bandDescriptors[Number(at[2])]!.band)
  }
  function errorText(reason: unknown) { return adminErrorCode(reason) === 'RUBRIC_NOT_EDITABLE' ? 'Bản này đã được kích hoạt, không còn sửa được. Tải lại danh sách để tạo bản nháp mới.' : adminErrorMessage(reason) }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!form.validate()) { showFirstError(); return }
    const parsed = rubricRequestSchema.safeParse(draft)
    if (!parsed.success) return
    setBusy(true)
    setError(null)
    try {
      const result = saved ? await updateRubric(parsed.data) : await createRubric(parsed.data)
      setDraft(rubricRequest(result))
      setSaved(true)
      setDirty(false)
      toast({ title: 'Thành công', description: 'Đã lưu bản nháp.', tone: 'success' })
      onSaved()
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  async function activate() {
    if (busy || dirty || !saved) return
    const problem = activationProblem(draft)
    if (problem) { setActivationError(problem); return }
    setActivationError(null)
    if (!(await confirm({
      title: 'Kích hoạt rubric này?',
          message: `Rubric này sẽ được dùng để chấm mọi bài ${draft.task === 'SPEAKING' ? 'Speaking' : `Writing Task ${draft.task === 'TASK_1' ? '1' : '2'}`} từ bây giờ. Bản đang dùng sẽ ngừng áp dụng. Bạn có muốn kích hoạt ${draft.code} phiên bản ${draft.version}?`,
      confirmLabel: 'Kích hoạt',
    }))) return
    setBusy(true)
    setError(null)
    try { await activateRubric(draft.code, draft.version); onActivated() } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  const invalidTabs = new Set(Object.keys(form.errors).filter((key) => form.field(key).error).map(tabOf))
  const required = requiredBands(draft.task)
  const tabs: RubricTab[] = [
    { id: 'general', label: 'Chung' },
    ...draft.criteria.map((criterion, index) => {
      const written = required.filter((value) => criterion.bandDescriptors.some((item) => item.band === value && item.descriptor.trim())).length
      return { id: `c${index}`, label: criterion.code, note: written < required.length ? `${written}/${required.length}` : undefined }
    }),
    { id: 'examples', label: 'Bài mẫu', note: draft.examples.length ? String(draft.examples.length) : undefined },
  ].map((item) => ({ ...item, invalid: invalidTabs.has(item.id) }))
  const index = /^c\d+$/.test(tab) ? Number(tab.slice(1)) : -1
  const criterion = draft.criteria[index]
  const criteriaError = form.field('criteria').error
  return <form className="adm-rubric-editor" aria-label="Soạn rubric" noValidate onSubmit={(event) => void save(event)}>
    {confirmDialog}
    <p className="adm-muted">{draft.task === 'SPEAKING' ? 'Kích hoạt cần FC, LR, GRA và PR; mỗi tiêu chí có đủ band 0,0–9,0 theo bước 0,5.' : `Kích hoạt cần đúng ${draft.task === 'TASK_1' ? 'TA' : 'TR'}, CC, LR, GRA; mỗi tiêu chí có đủ band 4,0–9,0 theo bước 0,5.`} Lưu bản nháp trước khi kích hoạt.</p>
    <fieldset className="adm-rubric-fields" disabled={busy}>
      <div className="rbe-bar">
        <RubricTabs active={tab} idPrefix={idPrefix} onSelect={setTab} tabs={tabs} />
        {missing ? <button className="adm-btn" type="button" onClick={() => addCriterion(missing)}><Plus aria-hidden="true" size={16} />Thêm tiêu chí {missing}</button> : null}
      </div>
      <div aria-labelledby={`${idPrefix}-${tab}`} className="rbe-panel" id={`${idPrefix}-panel`} role="tabpanel">
        {tab === 'general' ? <>
          <AdminField label="Nguồn rubric" {...form.field('sourceNote')}><textarea className="adm-textarea" maxLength={10000} rows={6} value={draft.sourceNote} onChange={(event) => change({ ...draft, sourceNote: event.target.value })} /></AdminField>
          {draft.task === 'SPEAKING' ? <AdminField label="System prompt (tối đa 4.000 ký tự)" {...form.field('systemPrompt')}><textarea className="adm-textarea" maxLength={4000} rows={10} value={draft.systemPrompt ?? ''} onChange={(event) => change({ ...draft, systemPrompt: event.target.value })} /></AdminField> : null}
        </> : null}
        {criterion ? <CriterionEditor key={index} band={band} criterion={criterion} field={form.field} index={index} onBand={setBand}
          onChange={(next) => change({ ...draft, criteria: draft.criteria.map((item, position) => position === index ? next : item) })}
          onRemove={isExtra(index) ? () => remove(index) : undefined} task={draft.task} /> : null}
        {tab === 'examples' ? <>
          {draft.examples.map((example, index) => <fieldset className="adm-card adm-rubric-example" key={index}>
            <legend>Bài mẫu {index + 1}</legend>
            <AdminField label={`Band bài mẫu ${index + 1}`} {...form.field(`e${index}_band`)}><select className="adm-select" value={example.band} onChange={(event) => change({ ...draft, examples: draft.examples.map((item, position) => position === index ? { ...item, band: Number(event.target.value) } : item) })}>{RUBRIC_BANDS.map((band) => <option key={band} value={band}>{band.toFixed(1)}</option>)}</select></AdminField>
            {(['prompt', 'essay', 'commentary'] as const).map((part) => <AdminField key={part} label={`${part === 'prompt' ? 'Đề' : part === 'essay' ? 'Bài viết' : 'Nhận xét'} bài mẫu ${index + 1}`} {...form.field(`e${index}_${part}`)}><textarea className="adm-textarea" maxLength={part === 'essay' ? 50000 : 20000} rows={part === 'essay' ? 10 : 4} value={example[part]} onChange={(event) => change({ ...draft, examples: draft.examples.map((item, position) => position === index ? { ...item, [part]: event.target.value } : item) })} /></AdminField>)}
            <button className="adm-btn adm-btn--danger" type="button" onClick={() => change({ ...draft, examples: draft.examples.filter((_, position) => position !== index) })}><Trash2 aria-hidden="true" size={16} />Xóa bài mẫu {index + 1}</button>
          </fieldset>)}
          <button className="adm-btn" type="button" onClick={() => change({ ...draft, examples: [...draft.examples, { band: 6.5, prompt: '', essay: '', commentary: '' }] })}><Plus aria-hidden="true" size={16} />Thêm bài mẫu</button>
        </> : null}
      </div>
      {criteriaError ? <p className="adm-field__error" role="alert">Rubric cần ít nhất một tiêu chí.</p> : null}
      {activationError ? <p className="adm-field__error" role="alert">{activationError}</p> : null}
      <div className="adm-form-footer">
        <button className="adm-btn" type="button" onClick={onCancel}>Đóng</button>
        <button className="adm-btn" type="button" disabled={!saved || dirty} onClick={() => void activate()}>Kích hoạt</button>
        <button className="adm-btn adm-btn--primary" type="submit">{busy ? 'Đang xử lý…' : 'Lưu bản nháp'}</button>
      </div>
    </fieldset>
  </form>
}
