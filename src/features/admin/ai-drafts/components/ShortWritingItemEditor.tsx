import { useMemo, useState, type FormEvent } from 'react'
import { z } from 'zod'
import { AdminField } from '../../components/AdminField'
import { optionalText, positiveIntegerText, requiredText } from '@/lib/validation/fields'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import { ShortChecklistEditor, type ChecklistKnowledgePoint } from '../../questions/components/ShortChecklistEditor'
import { checklistFields, checklistValues, refineChecklist } from '../../questions/lib/checklistSchema'
import { SHORT_FORMAT_LABEL } from '../../questions/lib/labels'
import {
  MAX_CHART_FACTS_CHARS, MAX_HINT_CHARS, SHORT_FORMATS, type ChecklistItemState, type ShortFormat,
} from '../../questions/lib/versionForm'
import { questionDraftItemPatchSchema, type QuestionDraftItem, type QuestionDraftItemPatch } from '../types'
import '../../questions/questions.css'

/** The most checklist items a draft keeps; the server holds the same limit. */
const MAX_ITEMS = 10

/** The same rules as the manual short writing form, for every field a generated task holds. */
function writingSchema(count: number, codes: readonly string[]) {
  return z.object({
    stem: requiredText('Nội dung câu hỏi', 4000),
    explanation: requiredText('Bài mẫu', 4000),
    hint: optionalText('Gợi ý', MAX_HINT_CHARS),
    chartFacts: optionalText('Số liệu biểu đồ', MAX_CHART_FACTS_CHARS),
    minWords: positiveIntegerText('Số từ tối thiểu'),
    maxWords: positiveIntegerText('Số từ tối đa'),
    ...checklistFields(count),
  }).superRefine((values: Record<string, unknown>, ctx) => {
    const min = String(values.minWords).trim()
    const max = String(values.maxWords).trim()
    if (/^\d+$/.test(min) && /^\d+$/.test(max) && Number(min) > Number(max)) {
      ctx.addIssue({ code: 'custom', path: ['maxWords'], message: 'Số từ tối đa phải lớn hơn hoặc bằng số từ tối thiểu.' })
    }
    if (count > MAX_ITEMS) ctx.addIssue({ code: 'custom', path: ['checklist'], message: `Checklist tối đa ${MAX_ITEMS} mục.` })
    refineChecklist(values, count, codes, ctx)
  })
}

/** The form of one generated writing task: everything an author can set when writing such a question by hand. */
export function ShortWritingItemEditor({ item, index, disabled, points, onSave, onCancel }: {
  item: QuestionDraftItem; index: number; disabled: boolean
  /** The points of the lesson a checklist item may prove. */
  points: ChecklistKnowledgePoint[]
  onSave: (body: QuestionDraftItemPatch) => Promise<boolean>; onCancel: () => void
}) {
  const spec = item.answerSpec.type === 'ESSAY' ? item.answerSpec : null
  const [stem, setStem] = useState(item.stem)
  const [explanation, setExplanation] = useState(item.explanation)
  const [hint, setHint] = useState(item.hint ?? '')
  const [format, setFormat] = useState<ShortFormat>(spec?.format ?? 'PARAGRAPH')
  const [minWords, setMinWords] = useState(String(spec?.minWords ?? ''))
  const [maxWords, setMaxWords] = useState(String(spec?.maxWords ?? ''))
  const [chartFacts, setChartFacts] = useState(spec?.chartFacts ?? '')
  const [checklist, setChecklist] = useState<ChecklistItemState[]>(() => (spec?.checklist ?? []).map((entry) => ({ ...entry })))
  const codes = useMemo(() => points.map((point) => point.code), [points])
  const schema = useMemo(() => writingSchema(checklist.length, codes), [checklist.length, codes])
  const form = useFormErrors(schema, { stem, explanation, hint, chartFacts, minWords, maxWords, ...checklistValues(checklist) })

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (disabled || !form.validate()) return
    const parsed = questionDraftItemPatchSchema.safeParse({
      stem, explanation, hint: hint.trim(), format, minWords: Number(minWords), maxWords: Number(maxWords), chartFacts: chartFacts.trim(),
      checklist: checklist.map((entry) => ({
        code: entry.code, knowledgePointCode: entry.knowledgePointCode.trim(), criterion: entry.criterion.trim(),
        ...(entry.required === false ? { required: false } : {}),
      })),
    })
    if (parsed.success) await onSave(parsed.data)
  }

  return <form aria-label={`Sửa câu ${index + 1}`} className="dr-edit" noValidate onSubmit={(event) => void submit(event)}>
    <fieldset className="dr-edit__fields" disabled={disabled}>
      <AdminField label="Nội dung câu hỏi" {...form.field('stem')}><textarea className="adm-textarea" maxLength={4000} value={stem} onChange={(event) => setStem(event.target.value)} /></AdminField>
      <div className="dr-edit__row">
        <label className="adm-field"><span>Hình thức viết ngắn</span>
          <select className="adm-select" value={format} onChange={(event) => setFormat(event.target.value as ShortFormat)}>
            {SHORT_FORMATS.map((value) => <option key={value} value={value}>{SHORT_FORMAT_LABEL[value]}</option>)}
          </select>
        </label>
        <AdminField label="Số từ tối thiểu" {...form.field('minWords')}><input className="adm-input" inputMode="numeric" value={minWords} onChange={(event) => setMinWords(event.target.value)} /></AdminField>
        <AdminField label="Số từ tối đa" {...form.field('maxWords')}><input className="adm-input" inputMode="numeric" value={maxWords} onChange={(event) => setMaxWords(event.target.value)} /></AdminField>
      </div>
      <AdminField label="Số liệu biểu đồ" {...form.field('chartFacts')}><textarea className="adm-textarea" value={chartFacts} onChange={(event) => setChartFacts(event.target.value)} /></AdminField>
      <ShortChecklistEditor field={form.field} items={checklist} knowledgePoints={points} knowledgePointsStatus="success" onChange={setChecklist} />
      <AdminField label={`Gợi ý (tối đa ${MAX_HINT_CHARS} ký tự)`} {...form.field('hint')}><textarea className="adm-textarea" value={hint} onChange={(event) => setHint(event.target.value)} /></AdminField>
      <AdminField label="Bài mẫu (giải thích)" {...form.field('explanation')}><textarea className="adm-textarea" maxLength={4000} value={explanation} onChange={(event) => setExplanation(event.target.value)} /></AdminField>
    </fieldset>
    <div className="adm-form-footer">
      <button className="adm-btn adm-btn--danger" disabled={disabled} onClick={onCancel} type="button">Đóng</button>
      <button className="adm-btn adm-btn--primary" disabled={disabled} type="submit">{disabled ? 'Đang lưu…' : 'Lưu'}</button>
    </div>
  </form>
}
