import { Fragment, useMemo, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { z } from 'zod'
import { AdminField } from '../../components/AdminField'
import { optionalText, positiveIntegerText, requiredText } from '@/lib/validation/fields'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import {
  MAX_CHART_FACTS_CHARS,
  MAX_CHECKLIST_CRITERION_CHARS,
  MAX_CHECKLIST_KNOWLEDGE_POINTS,
  MAX_HINT_CHARS,
  PASS_BANDS,
  SHORT_FORMATS,
  answerShapeOf,
  buildVersionRequest,
  type AnswerShape,
  type EssayTask,
  type ShortFormat,
  initialFormState,
  type VersionFormState,
} from '../lib/versionForm'
import { SHORT_FORMAT_LABEL, questionErrorText } from '../lib/labels'
import type { VersionRequest } from '../types'
import { searchContent } from '../../course-drafts/api/contentSearchApi'
import { treeNodeSchema } from '../../knowledge-graph/types'
import type { KnowledgeTree } from '../../knowledge-graph/types'
import { KnowledgePointPicker } from './KnowledgePointPicker'
import { ShortChecklistEditor } from './ShortChecklistEditor'
import { useAdminError } from '../../lib/useAdminError'
import { useAdminResource } from '../../lib/useAdminResource'

const EMPTY_TREE: KnowledgeTree = { nodes: [], edges: [] }

/**
 * What the author must fill in for the answer shape. An unused option row (no content) is simply left out; the used
 * rows need a key each, different from the others, at least two of them, and one of them marked correct. The option
 * fields are named `o<i>_key` and `o<i>_content`; the group messages sit on `options` and `correctKey`.
 */
function versionSchema(shape: AnswerShape, optionCount: number, essayTask: EssayTask, checklistCount: number, knowledgePointCodes: readonly string[] | null) {
  const fields: Record<string, z.ZodType> = {
    checklist: z.unknown().optional(),
    versionNumber: positiveIntegerText('Số phiên bản'),
    stem: requiredText('Nội dung câu hỏi', 50000),
    hint: z.string().max(MAX_HINT_CHARS, `Gợi ý tối đa ${MAX_HINT_CHARS} ký tự.`),
    options: z.unknown(),
    correctKey: z.string(),
    accepted: z.string(),
    maxWords: z.string(),
    minWords: z.string(),
    passBand: z.string(),
    chartFacts: z.string(),
  }
  for (let i = 0; i < optionCount; i += 1) { fields[`o${i}_key`] = z.string(); fields[`o${i}_content`] = z.string() }
  if (shape === 'FILL') {
    fields.accepted = z.string({ error: 'Nhập ít nhất một đáp án được chấp nhận.' }).refine((value) => value.split('\n').some((line) => line.trim() !== ''), 'Nhập ít nhất một đáp án được chấp nhận.')
    fields.maxWords = positiveIntegerText('Giới hạn số từ', { optional: true })
  }
  if (shape === 'ESSAY') {
    fields.minWords = positiveIntegerText('Số từ tối thiểu')
    if (essayTask === 'SHORT') {
      fields.maxWords = positiveIntegerText('Số từ tối đa')
      fields.chartFacts = optionalText('Số liệu biểu đồ', MAX_CHART_FACTS_CHARS)
      for (let i = 0; i < checklistCount; i += 1) {
        fields[`c${i}_criterion`] = requiredText(`Tiêu chí mục ${i + 1}`, MAX_CHECKLIST_CRITERION_CHARS)
        fields[`c${i}_kp`] = z.string().min(1, `Chọn KP cho mục ${i + 1}.`)
        fields[`c${i}_required`] = z.unknown()
      }
    } else {
      fields.passBand = z.string().refine((value) => { const band = Number(value); return value.trim() !== '' && band >= 4 && band <= 9 && Number.isInteger(band * 2) }, 'Band đạt phải từ 4,0 đến 9,0, mỗi bước 0,5.')
      if (essayTask === 'TASK_1') fields.chartFacts = requiredText('Số liệu biểu đồ', MAX_CHART_FACTS_CHARS)
    }
  }
  return z.object(fields).superRefine((values, ctx) => {
    if (shape === 'ESSAY' && essayTask === 'SHORT') {
      const min = Number(values.minWords)
      const max = Number(values.maxWords)
      if (/^\d+$/.test(String(values.minWords).trim()) && /^\d+$/.test(String(values.maxWords).trim()) && min > max) {
        ctx.addIssue({ code: 'custom', path: ['maxWords'], message: 'Số từ tối đa phải lớn hơn hoặc bằng số từ tối thiểu.' })
      }
      if (checklistCount === 0) ctx.addIssue({ code: 'custom', path: ['checklist'], message: 'Checklist cần ít nhất một mục.' })
      const kps = new Set<string>()
      const withRequiredItem = new Set<string>()
      for (let i = 0; i < checklistCount; i += 1) {
        const kp = String(values[`c${i}_kp`] ?? '').trim()
        if (kp === '') continue
        kps.add(kp)
        if (values[`c${i}_required`] !== false) withRequiredItem.add(kp)
        if (knowledgePointCodes && !knowledgePointCodes.includes(kp)) ctx.addIssue({ code: 'custom', path: [`c${i}_kp`], message: `KP của mục ${i + 1} không thuộc câu hỏi.` })
      }
      if (kps.size > MAX_CHECKLIST_KNOWLEDGE_POINTS) ctx.addIssue({ code: 'custom', path: ['checklist'], message: `Checklist chỉ gắn tối đa ${MAX_CHECKLIST_KNOWLEDGE_POINTS} KP khác nhau.` })
      if ([...kps].some((kp) => !withRequiredItem.has(kp))) ctx.addIssue({ code: 'custom', path: ['checklist'], message: 'Mỗi KP trong checklist cần ít nhất một mục bắt buộc.' })
    }
    if (shape !== 'CHOICE') return
    const used: Array<{ index: number; key: string }> = []
    for (let i = 0; i < optionCount; i += 1) {
      if (String(values[`o${i}_content`] ?? '').trim() === '') continue
      const key = String(values[`o${i}_key`] ?? '').trim()
      used.push({ index: i, key })
      if (key === '') ctx.addIssue({ code: 'custom', path: [`o${i}_key`], message: `Mã lựa chọn ${i + 1} không được để trống.` })
    }
    used.forEach(({ index, key }, position) => {
      if (key !== '' && used.findIndex((other) => other.key === key) !== position) ctx.addIssue({ code: 'custom', path: [`o${index}_key`], message: `Mã lựa chọn ${index + 1} bị trùng.` })
    })
    if (used.length < 2) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Nhập nội dung cho ít nhất 2 lựa chọn.' })
    if (!used.some((option) => option.key === String(values.correctKey ?? '').trim())) ctx.addIssue({ code: 'custom', path: ['correctKey'], message: 'Chọn đáp án đúng trong các lựa chọn.' })
  })
}

export interface VersionFormProps {
  questionType: string
  nextVersionNumber: number
  onSubmit: (body: VersionRequest) => Promise<void>
  onCancel: () => void
  /** Starts the form from an existing version instead of an empty one. */
  initialState?: VersionFormState
  /** Shows every field as it was saved, locked, with no way to change or submit it. */
  readOnly?: boolean
  /** The skill of the question; the knowledge point picker opens on its points. */
  skill?: string | null
}

/** A new version of a question. The answer fields follow the question type; the version starts as a draft. */
export function VersionForm({ questionType, nextVersionNumber, onSubmit, onCancel, initialState, readOnly = false, skill }: VersionFormProps) {
  const [form, setForm] = useState<VersionFormState>(() => initialState ?? initialFormState(questionType, nextVersionNumber))
  const [, setServerError] = useAdminError()
  const [saving, setSaving] = useState(false)
  const shape = answerShapeOf(questionType)
  const fixedOptions = questionType === 'TRUE_FALSE_NOT_GIVEN'
  const isShort = shape === 'ESSAY' && form.essayTask === 'SHORT'
  // The knowledge points of the question are looked up by code only while a short writing checklist is being edited.
  const linkedIds = form.knowledgePoints.map((link) => link.knowledgePointId)
  const knowledge = useAdminResource(
    `short-checklist-knowledge-${isShort}:${linkedIds.join(",")}`,
    (signal) => (isShort && linkedIds.length > 0 ? searchContent('knowledge-points', treeNodeSchema, { ids: linkedIds, includeInactive: true }, null, signal, 50).then((page) => ({ nodes: page.content, edges: [] })) : Promise.resolve(EMPTY_TREE)),
  )
  const linkedPoints = (knowledge.data?.nodes ?? [])
    .filter((node) => linkedIds.includes(node.id))
    .map((node) => ({ code: node.code, name: node.name }))
  const linkedCodes = linkedPoints.map((point) => point.code)
  // Until the points are loaded their codes are unknown, so the checklist is not checked against them yet.
  const knownCodesKey = isShort && knowledge.status === 'success' ? JSON.stringify(linkedCodes) : null
  const schema = useMemo(
    () => versionSchema(shape, form.options.length, form.essayTask, form.checklist.length, knownCodesKey === null ? null : (JSON.parse(knownCodesKey) as string[])),
    [shape, form.options.length, form.essayTask, form.checklist.length, knownCodesKey],
  )
  const errors = useFormErrors(schema, {
    versionNumber: String(form.versionNumber), stem: form.stem, hint: form.hint, correctKey: form.correctKey,
    accepted: form.accepted, maxWords: form.maxWords, minWords: form.minWords, passBand: form.passBand, chartFacts: form.chartFacts,
    options: form.options,
    ...Object.fromEntries(form.options.flatMap((option, index) => [[`o${index}_key`, option.key], [`o${index}_content`, option.content]])),
    ...Object.fromEntries(form.checklist.flatMap((item, index) => [[`c${index}_kp`, item.knowledgePointCode], [`c${index}_criterion`, item.criterion], [`c${index}_required`, item.required !== false]])),
  })
  const optionsError = errors.field('options').error
  const correctError = errors.field('correctKey').error

  const patch = (changes: Partial<VersionFormState>) => setForm((current) => ({ ...current, ...changes }))
  const patchOption = (index: number, changes: Partial<VersionFormState['options'][number]>) =>
    patch({ options: form.options.map((option, position) => (position === index ? { ...option, ...changes } : option)) })

  const changeEssayTask = (task: EssayTask) => patch(
    task === 'SHORT'
      ? { essayTask: task, minWords: '20', maxWords: '80' }
      : { essayTask: task, minWords: task === 'TASK_1' ? '150' : '250' },
  )

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!errors.validate()) return
    const result = buildVersionRequest(questionType, form, knownCodesKey === null ? {} : { knowledgePointCodes: linkedCodes })
    if (!result.ok) return
    setServerError(null)
    setSaving(true)
    try {
      await onSubmit(result.body)
    } catch (reason) {
      setServerError(questionErrorText(reason))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form aria-label={readOnly ? 'Nội dung phiên bản' : 'Phiên bản mới'} className={readOnly ? 'qb-form qb-form--readonly' : 'qb-form'} noValidate onSubmit={(event) => void submit(event)}>
    <fieldset className="qb-form__fields" disabled={readOnly}>


      <AdminField label="Số phiên bản" {...errors.field('versionNumber')}>
        <input className="adm-input" min={1} onChange={(event) => patch({ versionNumber: Number(event.target.value) })} type="number" value={form.versionNumber} />
      </AdminField>
      <AdminField label="Nội dung câu hỏi" {...errors.field('stem')}>
        <textarea className="adm-textarea" onChange={(event) => patch({ stem: event.target.value })} value={form.stem} />
      </AdminField>

      {shape === 'CHOICE' ? (
        <fieldset className="qb-options">
          <legend>Các lựa chọn (chọn nút tròn cho đáp án đúng)</legend>
          {form.options.map((option, index) => (
            <Fragment key={index}>
            <div className="qb-option">
              <input
                aria-label={`Đáp án đúng là lựa chọn ${index + 1}`}
                checked={option.key !== '' && form.correctKey === option.key}
                disabled={option.key.trim() === ''}
                name="correct"
                onChange={() => patch({ correctKey: option.key })}
                type="radio"
              />
              <input
                aria-invalid={errors.field(`o${index}_key`).error ? true : undefined}
                aria-label={`Mã lựa chọn ${index + 1}`}
                onBlur={errors.field(`o${index}_key`).onTouch}
                className="adm-input qb-option__key"
                disabled={fixedOptions}
                onChange={(event) => patchOption(index, { key: event.target.value })}
                value={option.key}
              />
              <input
                aria-label={`Nội dung lựa chọn ${index + 1}`}
                className="adm-input"
                disabled={fixedOptions}
                onChange={(event) => patchOption(index, { content: event.target.value })}
                value={option.content}
              />
              {!fixedOptions && form.options.length > 2 ? (
                <button
                  aria-label={`Xóa lựa chọn ${index + 1}`}
                  className="adm-btn adm-btn--small"
                  onClick={() => patch({ options: form.options.filter((_, position) => position !== index), correctKey: form.correctKey === option.key ? '' : form.correctKey })}
                  type="button"
                >
                  <Trash2 aria-hidden="true" size={14} />
                </button>
              ) : null}
            </div>
            {errors.field(`o${index}_key`).error ? <p className="adm-field__error" role="alert">{errors.field(`o${index}_key`).error}</p> : null}
            </Fragment>
          ))}
          {!fixedOptions ? (
            <button className="adm-btn adm-btn--small" onClick={() => patch({ options: [...form.options, { key: '', content: '' }] })} type="button">
              <Plus aria-hidden="true" size={14} /> Thêm lựa chọn
            </button>
          ) : null}
          {optionsError ? <p className="adm-field__error" role="alert">{optionsError}</p> : null}
          {correctError ? <p className="adm-field__error" role="alert">{correctError}</p> : null}
        </fieldset>
      ) : null}

      {shape === 'FILL' ? (
        <AdminField label="Đáp án được chấp nhận (mỗi dòng một đáp án)" {...errors.field('accepted')}>
          <textarea className="adm-textarea" onChange={(event) => patch({ accepted: event.target.value })} value={form.accepted} />
        </AdminField>
      ) : null}

      {shape === 'ESSAY' ? (
        <>
          <label className="adm-field">
            <span>Dạng bài</span>
            <select className="adm-select" disabled={initialState !== undefined} onChange={(event) => changeEssayTask(event.target.value as EssayTask)} value={form.essayTask}>
              <option value="TASK_2">Task 2</option>
              <option value="TASK_1">Task 1</option>
              <option value="SHORT">Viết ngắn</option>
            </select>
          </label>
          {isShort ? (
            <label className="adm-field">
              <span>Hình thức viết ngắn</span>
              <select className="adm-select" onChange={(event) => patch({ shortFormat: event.target.value as ShortFormat })} value={form.shortFormat}>
                {SHORT_FORMATS.map((format) => <option key={format} value={format}>{SHORT_FORMAT_LABEL[format]}</option>)}
              </select>
            </label>
          ) : null}
          <AdminField label="Số từ tối thiểu" {...errors.field('minWords')}>
            <input className="adm-input" inputMode="numeric" onChange={(event) => patch({ minWords: event.target.value })} value={form.minWords} />
          </AdminField>
          {isShort ? (
            <AdminField label="Số từ tối đa" {...errors.field('maxWords')}>
              <input className="adm-input" inputMode="numeric" onChange={(event) => patch({ maxWords: event.target.value })} value={form.maxWords} />
            </AdminField>
          ) : (
            <label className="adm-field">
              <span>Band đạt</span>
              <select className="adm-select" onChange={(event) => patch({ passBand: event.target.value })} value={form.passBand}>
                {PASS_BANDS.map((band) => <option key={band} value={String(band)}>{band.toFixed(1)}</option>)}
              </select>
            </label>
          )}
          {isShort ? (
            <>
              <AdminField label="Số liệu biểu đồ" {...errors.field('chartFacts')}>
                <textarea className="adm-textarea" onChange={(event) => patch({ chartFacts: event.target.value })} value={form.chartFacts} />
              </AdminField>
              <ShortChecklistEditor
                field={errors.field}
                items={form.checklist}
                knowledgePoints={linkedPoints}
                knowledgePointsError={knowledge.error}
                knowledgePointsStatus={knowledge.status}
                onChange={(next) => patch({ checklist: next })}
              />
            </>
          ) : null}
          {form.essayTask === 'TASK_1' ? (
            <AdminField label="Số liệu và đặc điểm chính của biểu đồ (AI chấm đọc phần này thay cho ảnh)" {...errors.field('chartFacts')}>
              <textarea className="adm-textarea" onChange={(event) => patch({ chartFacts: event.target.value })} value={form.chartFacts} />
            </AdminField>
          ) : null}
        </>
      ) : null}

      {shape === 'NONE' ? (
        <p className="adm-muted">Dạng câu này chưa có đáp án chấm tự động theo hợp đồng hiện tại, nên không cần nhập đáp án.</p>
      ) : null}
      <label className="adm-field">
        <span>Giải thích</span>
        <textarea className="adm-textarea" onChange={(event) => patch({ explanation: event.target.value })} value={form.explanation} />
      </label>
      <AdminField label={`Gợi ý (tối đa ${MAX_HINT_CHARS} ký tự)`} {...errors.field('hint')}>
        <textarea className="adm-textarea" onChange={(event) => patch({ hint: event.target.value })} value={form.hint} />
      </AdminField>

      <div className="adm-field">
        <KnowledgePointPicker disabled={readOnly} onChange={(next) => patch({ knowledgePoints: next })} skill={skill} value={form.knowledgePoints} />
      </div>

      </fieldset>
      {readOnly ? null : <div className="adm-form-footer">
        <button className="adm-btn" disabled={saving} onClick={onCancel} type="button">Hủy</button>
        <button className="adm-btn adm-btn--primary" disabled={saving} type="submit">{saving ? 'Đang lưu…' : 'Lưu bản nháp'}</button>
      </div>}
    </form>
  )
}
