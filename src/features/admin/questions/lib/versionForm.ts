import type { Difficulty, QuestionType, QuestionVersion, VersionRequest } from '../types'
import { SHORT_FORMAT_LABEL } from './labels'

export const SHORT_FORMATS = ['PARAGRAPH', 'REWRITE', 'CORRECT', 'OUTLINE', 'COMPLETE'] as const
export type ShortFormat = (typeof SHORT_FORMATS)[number]
export type EssayTask = 'TASK_1' | 'TASK_2' | 'SHORT'

/** One line of the checklist of a short writing question: the criterion to judge and the knowledge point it proves. */
export interface ChecklistItemState {
  code: string
  knowledgePointCode: string
  criterion: string
  /** False for an item that is only commented on; an item without the flag decides whether the answer passes. */
  required?: boolean
}

export const MAX_CHECKLIST_KNOWLEDGE_POINTS = 4
export const MAX_CHECKLIST_CRITERION_CHARS = 500

export interface VersionFormState {
  versionNumber: number
  stem: string
  /** CHOICE question types: the options and the key of the correct one. A wrong option may name the error it traps. */
  options: Array<{ key: string; content: string; errorCode?: string }>
  correctKey: string
  /** Fill-in types: accepted answers, one per line. */
  accepted: string
  maxWords: string
  /** Essay type. */
  essayTask: EssayTask
  minWords: string
  passBand: string
  chartFacts: string
  /** Short writing only: the kind of task and the checklist the answer is judged by. `maxWords` holds its upper limit. */
  shortFormat: ShortFormat
  checklist: ChecklistItemState[]
  difficulty: Difficulty | ''
  explanation: string
  hint: string
  knowledgePoints: Array<{ knowledgePointId: string; weight: number }>
}

export type AnswerShape = 'CHOICE' | 'FILL' | 'ESSAY' | 'NONE'

export const MAX_HINT_CHARS = 500
export const MAX_CHART_FACTS_CHARS = 2000
export const PASS_BANDS = Array.from({ length: 11 }, (_, index) => 4 + index * 0.5)

/**
 * The answer-spec shape an author can build for a question type (`backend/docs/contracts/answer-spec-v1.md`). Types that
 * the contract gives no grading shape for (matching, speaking) carry no answer spec.
 */
export function answerShapeOf(type: string): AnswerShape {
  if (type === 'MULTIPLE_CHOICE' || type === 'TRUE_FALSE_NOT_GIVEN') return 'CHOICE'
  if (type === 'FILL_IN_BLANK' || type === 'SHORT_ANSWER') return 'FILL'
  if (type === 'ESSAY') return 'ESSAY'
  return 'NONE'
}

const TRUE_FALSE_OPTIONS = [
  { key: 'TRUE', content: 'True' },
  { key: 'FALSE', content: 'False' },
  { key: 'NOT_GIVEN', content: 'Not Given' },
]

export function initialFormState(type: QuestionType | string, nextVersionNumber: number): VersionFormState {
  const options = type === 'TRUE_FALSE_NOT_GIVEN'
    ? TRUE_FALSE_OPTIONS.map((option) => ({ ...option }))
    : type === 'MULTIPLE_CHOICE'
      ? ['A', 'B', 'C', 'D'].map((key) => ({ key, content: '' }))
      : []
  return {
    versionNumber: nextVersionNumber,
    stem: '',
    options,
    correctKey: '',
    accepted: '',
    maxWords: '',
    essayTask: 'TASK_2',
    minWords: '250',
    passBand: '6',
    chartFacts: '',
    shortFormat: 'PARAGRAPH',
    checklist: [],
    difficulty: 'MEDIUM',
    explanation: '',
    hint: '',
    knowledgePoints: [],
  }
}

function readChecklist(value: unknown): ChecklistItemState[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => {
    const record = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    return {
      code: typeof record.code === 'string' ? record.code : '',
      knowledgePointCode: typeof record.knowledgePointCode === 'string' ? record.knowledgePointCode : '',
      criterion: typeof record.criterion === 'string' ? record.criterion : '',
      ...(record.required === false ? { required: false } : {}),
    }
  })
}

/** A new draft that starts from an existing version: the same content under the next version number. */
export function formStateFromVersion(type: QuestionType | string, version: QuestionVersion, nextVersionNumber: number): VersionFormState {
  const base = initialFormState(type, nextVersionNumber)
  let spec: Record<string, unknown> = {}
  try {
    spec = JSON.parse(version.answerSpecJson ?? '{}') as Record<string, unknown>
  } catch {
    // An unreadable answer spec leaves the answer fields empty for the author to fill in again.
  }
  const codes = (spec.distractors && typeof spec.distractors === 'object' ? spec.distractors : {}) as Record<string, unknown>
  const withCode = (option: { key: string; content: string }) => {
    const code = codes[option.key]
    return typeof code === 'string' ? { ...option, errorCode: code } : option
  }
  const stored = [...(version.options ?? [])]
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((option) => ({ key: option.optionKey, content: option.content }))
  return {
    ...base,
    stem: version.stem ?? '',
    options: (type === 'TRUE_FALSE_NOT_GIVEN' || stored.length === 0 ? base.options : stored).map(withCode),
    correctKey: typeof spec.correct === 'string' ? spec.correct : '',
    accepted: Array.isArray(spec.accepted) ? spec.accepted.join('\n') : '',
    maxWords: typeof spec.maxWords === 'number' ? String(spec.maxWords) : '',
    essayTask: spec.task === 'SHORT' ? 'SHORT' : spec.task === 'TASK_1' ? 'TASK_1' : 'TASK_2',
    minWords: typeof spec.minWords === 'number' ? String(spec.minWords) : base.minWords,
    passBand: typeof spec.passBand === 'number' ? String(spec.passBand) : base.passBand,
    chartFacts: typeof spec.chartFacts === 'string' ? spec.chartFacts : '',
    shortFormat: SHORT_FORMATS.find((format) => format === spec.format) ?? base.shortFormat,
    checklist: readChecklist(spec.checklist),
    difficulty: version.difficulty ?? 'MEDIUM',
    explanation: version.explanation ?? '',
    hint: version.hint ?? '',
    knowledgePoints: (version.knowledgePoints ?? []).map((link) => ({ knowledgePointId: link.knowledgePointId, weight: link.weight ?? 1 })),
  }
}

export type BuildResult ={ ok: true; body: VersionRequest } | { ok: false; problems: string[] }

function parseNumber(text: string): number | null {
  if (text.trim() === '') return null
  const value = Number(text)
  return Number.isFinite(value) ? value : null
}

export interface BuildContext {
  /** Codes of the knowledge points linked to the question; when given, every checklist item must use one of them. */
  knowledgePointCodes?: readonly string[]
}

function isWholeNumber(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value >= 1
}

/** The checklist rules of a short writing question, in one place for the form and the request. */
export function checklistProblems(items: readonly ChecklistItemState[], knowledgePointCodes?: readonly string[]): string[] {
  const problems: string[] = []
  if (items.length === 0) problems.push('Checklist cần ít nhất một mục.')
  const kps = new Set<string>()
  const withRequiredItem = new Set<string>()
  items.forEach((item, index) => {
    const label = `Mục checklist ${index + 1}`
    const kp = item.knowledgePointCode.trim()
    if (item.criterion.trim() === '') problems.push(`${label} cần có mô tả tiêu chí.`)
    if (kp === '') problems.push(`${label} cần chọn KP.`)
    else if (knowledgePointCodes && !knowledgePointCodes.includes(kp)) problems.push(`${label} dùng KP không thuộc câu hỏi.`)
    if (kp !== '') kps.add(kp)
    if (item.required !== false) withRequiredItem.add(kp)
  })
  if ([...kps].some((kp) => !withRequiredItem.has(kp))) problems.push('Mỗi KP trong checklist cần ít nhất một mục bắt buộc.')
  if (kps.size > MAX_CHECKLIST_KNOWLEDGE_POINTS) problems.push(`Checklist chỉ gắn tối đa ${MAX_CHECKLIST_KNOWLEDGE_POINTS} KP khác nhau.`)
  return problems
}

/**
 * The code of each item, which matches a grade back to its criterion. The author never types it: an item keeps the code
 * it was saved with, and one without a code (or repeating an earlier one) gets the first free `ITEM_<n>`.
 */
function checklistCodes(items: readonly ChecklistItemState[]): string[] {
  const taken = new Set(items.map((item) => item.code.trim()))
  const used = new Set<string>()
  let next = 1
  return items.map((item) => {
    let code = item.code.trim()
    if (code === '' || used.has(code)) {
      while (taken.has(`ITEM_${next}`)) next += 1
      code = `ITEM_${next}`
      taken.add(code)
    }
    used.add(code)
    return code
  })
}

function buildShortSpec(form: VersionFormState, problems: string[], context: BuildContext): Record<string, unknown> {
  const minWords = parseNumber(form.minWords)
  const maxWords = parseNumber(form.maxWords)
  if (!isWholeNumber(minWords)) problems.push('Số từ tối thiểu phải là số nguyên từ 1.')
  if (!isWholeNumber(maxWords)) problems.push('Số từ tối đa phải là số nguyên từ 1.')
  if (isWholeNumber(minWords) && isWholeNumber(maxWords) && minWords > maxWords) problems.push('Số từ tối đa phải lớn hơn hoặc bằng số từ tối thiểu.')
  if (!SHORT_FORMATS.includes(form.shortFormat)) problems.push('Dạng bài viết ngắn không hợp lệ.')
  const facts = form.chartFacts.trim()
  if (facts.length > MAX_CHART_FACTS_CHARS) problems.push(`Số liệu biểu đồ tối đa ${MAX_CHART_FACTS_CHARS} ký tự.`)
  problems.push(...checklistProblems(form.checklist, context.knowledgePointCodes))

  const spec: Record<string, unknown> = { type: 'ESSAY', task: 'SHORT', format: form.shortFormat, minWords, maxWords }
  if (facts !== '') spec.chartFacts = facts
  const codes = checklistCodes(form.checklist)
  spec.checklist = form.checklist.map((item, index) => ({
    code: codes[index],
    knowledgePointCode: item.knowledgePointCode.trim(),
    criterion: item.criterion.trim(),
    ...(item.required === false ? { required: false } : {}),
  }))
  return spec
}

/** Checks the form for the question type and builds the request. Problems are reported all at once, in Vietnamese. */
export function buildVersionRequest(type: QuestionType | string, form: VersionFormState, context: BuildContext = {}): BuildResult {
  const problems: string[] = []
  const shape = answerShapeOf(type)
  if (!form.stem.trim()) problems.push('Cần nhập nội dung câu hỏi.')
  if (!Number.isInteger(form.versionNumber) || form.versionNumber < 1) problems.push('Số phiên bản phải là số nguyên từ 1.')
  if (form.hint.length > MAX_HINT_CHARS) problems.push(`Gợi ý tối đa ${MAX_HINT_CHARS} ký tự.`)

  let options: VersionRequest['options'] = []
  let answerSpec: Record<string, unknown> | null = null

  if (shape === 'CHOICE') {
    // The rows come with keys A to D already filled in, so a row without content is simply unused.
    const filled = form.options.filter((option) => option.content.trim() !== '')
    if (filled.some((option) => option.key.trim() === '')) problems.push('Mỗi lựa chọn có nội dung cần có mã lựa chọn.')
    const keys = filled.map((option) => option.key.trim())
    if (new Set(keys).size !== keys.length) problems.push('Mã các lựa chọn không được trùng nhau.')
    if (filled.length < 2) problems.push('Cần ít nhất 2 lựa chọn.')
    if (!keys.includes(form.correctKey.trim())) problems.push('Cần chọn đáp án đúng trong các lựa chọn.')
    options = filled.map((option, index) => ({ optionKey: option.key.trim(), content: option.content.trim(), sortOrder: index + 1 }))
    const distractors = Object.fromEntries(filled
      .filter((option) => option.key.trim() !== form.correctKey.trim() && option.errorCode?.trim())
      .map((option) => [option.key.trim(), option.errorCode!.trim()]))
    answerSpec = { type: 'CHOICE', correct: form.correctKey.trim(), ...(Object.keys(distractors).length ? { distractors } : {}) }
  } else if (shape === 'FILL') {
    const accepted = form.accepted.split('\n').map((line) => line.trim()).filter(Boolean)
    if (accepted.length === 0) problems.push('Cần ít nhất một đáp án được chấp nhận.')
    answerSpec = { type: 'FILL', accepted }
    const maxWords = parseNumber(form.maxWords)
    if (form.maxWords.trim() !== '') {
      if (maxWords === null || !Number.isInteger(maxWords) || maxWords < 1) problems.push('Giới hạn số từ phải là số nguyên từ 1.')
      else answerSpec.maxWords = maxWords
    }
  } else if (shape === 'ESSAY' && form.essayTask === 'SHORT') {
    answerSpec = buildShortSpec(form, problems, context)
  } else if (shape === 'ESSAY') {
    const minWords = parseNumber(form.minWords)
    const passBand = parseNumber(form.passBand)
    if (minWords === null || !Number.isInteger(minWords) || minWords < 1) problems.push('Số từ tối thiểu phải là số nguyên từ 1.')
    if (passBand === null || passBand < 4 || passBand > 9 || (passBand * 2) % 1 !== 0) {
      problems.push('Band đạt phải từ 4.0 đến 9.0, mỗi bước 0.5.')
    }
    answerSpec = { type: 'ESSAY', task: form.essayTask, minWords, passBand }
    if (form.essayTask === 'TASK_1') {
      const facts = form.chartFacts.trim()
      if (facts.length < 1 || facts.length > MAX_CHART_FACTS_CHARS) {
        problems.push(`Task 1 cần mô tả số liệu biểu đồ dài 1 đến ${MAX_CHART_FACTS_CHARS} ký tự.`)
      } else {
        answerSpec.chartFacts = facts
      }
    }
  }

  if (problems.length > 0) return { ok: false, problems }

  return {
    ok: true,
    body: {
      versionNumber: form.versionNumber,
      stem: form.stem.trim(),
      options,
      answerSpecJson: answerSpec ? JSON.stringify(answerSpec) : null,
      explanation: form.explanation.trim() || null,
      hint: form.hint.trim() || null,
      difficulty: form.difficulty || null,
      knowledgePoints: form.knowledgePoints,
    },
  }
}

/** One line describing a stored answer spec, for the author's version card. */
export function describeAnswerSpec(json: string | null | undefined): string {
  if (!json) return 'Chưa có đáp án chấm tự động.'
  try {
    const spec = JSON.parse(json) as Record<string, unknown>
    if (spec.type === 'ESSAY' && spec.task === 'SHORT') {
      const rawFormat = spec.format
      const format = typeof rawFormat === 'string' ? (SHORT_FORMAT_LABEL[rawFormat] ?? rawFormat) : '—'
      const count = Array.isArray(spec.checklist) ? spec.checklist.length : 0
      return `Viết ngắn · ${format} · ${String(spec.minWords)}–${String(spec.maxWords)} từ · ${count} mục checklist`
    }
    if (spec.type === 'ESSAY') return `Bài luận ${String(spec.task)}, tối thiểu ${String(spec.minWords)} từ, đạt từ band ${String(spec.passBand)}.`
    if (spec.type === 'FILL') return `Điền từ, chấp nhận: ${Array.isArray(spec.accepted) ? spec.accepted.join(' / ') : '—'}.`
    if (typeof spec.correct === 'string') return `Đáp án đúng: ${spec.correct}.`
    return 'Đáp án có định dạng chưa được hỗ trợ.'
  } catch {
    return 'Đáp án không phải JSON hợp lệ.'
  }
}
