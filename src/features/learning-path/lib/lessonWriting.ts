import type {
  EssayBlockData,
  EssayBlockTask,
  EssayChecklistItem,
  EssayChecklistResult,
  EssayJudgment,
  ShortWritingFormat,
} from '~types/learningPath'
import { Check, Minus, X, type LucideIcon } from 'lucide-react'

/** What a short prompt asks the learner to do, in the words a lesson uses. */
export const FORMAT_LABEL: Record<ShortWritingFormat, string> = {
  REWRITE: 'Viết lại câu',
  CORRECT: 'Sửa lỗi',
  COMPLETE: 'Hoàn thành đoạn',
  OUTLINE: 'Lập dàn ý',
  PARAGRAPH: 'Viết đoạn',
}

export const TASK_LABEL: Record<Exclude<EssayBlockTask, 'SHORT'>, string> = { TASK_1: 'Task 1', TASK_2: 'Task 2' }

/** Where a writing block stands for the learner. */
export type WritingBlockState = 'NOT_WRITTEN' | 'GRADING' | 'GRADED' | 'AWAITING_EXAMINER'

export const WRITING_STATE_LABEL: Record<WritingBlockState, string> = {
  NOT_WRITTEN: 'Chưa viết',
  GRADING: 'Đang chấm',
  GRADED: 'Đã chấm',
  AWAITING_EXAMINER: 'Chờ giám khảo',
}

/** A failed grading leaves the block as it was: the learner writes again. */
export function writingBlockState(latest: EssayBlockData['latest']): WritingBlockState {
  switch (latest?.status) {
    case 'GRADED':
      return 'GRADED'
    case 'AWAITING_EXAMINER':
      return latest.examinerFallbackAvailable ? 'NOT_WRITTEN' : 'AWAITING_EXAMINER'
    case 'GRADING':
    case 'PAYMENT_PENDING':
      return 'GRADING'
    default:
      return 'NOT_WRITTEN'
  }
}

/** A graded essay, passed or not, or one with an examiner, is done: it no longer holds the lesson back. */
export function isWritingDone(block: EssayBlockData): boolean {
  const state = writingBlockState(block.latest)
  return state === 'GRADED' || state === 'AWAITING_EXAMINER'
}

/** An essay that was sent as one text, back into the parts it is written in; extra paragraphs stay in the last part. */
export function splitEssayParts(text: string, partCount: number): string[] {
  const parts = text.trim().split(/\r?\n\s*\r?\n/)
  return Array.from({ length: partCount }, (_, index) =>
    index === partCount - 1 ? parts.slice(index).join('\n\n') : parts[index] ?? '')
}

export type WordCheck = 'ok' | 'short' | 'long'

export function wordCheck(words: number, minWords: number | null, maxWords: number | null): WordCheck {
  if (minWords !== null && words < minWords) return 'short'
  if (maxWords !== null && words > maxWords) return 'long'
  return 'ok'
}

/** The range a prompt asks for, such as "Từ 30 đến 60 từ"; empty when it asks for none. */
export function wordRangeLabel(minWords: number | null, maxWords: number | null): string {
  if (minWords !== null && maxWords !== null) return `Từ ${minWords} đến ${maxWords} từ`
  if (minWords !== null) return `Tối thiểu ${minWords} từ`
  if (maxWords !== null) return `Tối đa ${maxWords} từ`
  return ''
}

/**
 * A short answer is sent only inside the range of its prompt. A whole essay only needs some text: the server holds the
 * essay to its own minimum and says so when it is not met.
 */
export function canSendWriting(block: Pick<EssayBlockData, 'task' | 'minWords' | 'maxWords'>, text: string, words: number): boolean {
  if (text.trim() === '') return false
  return block.task === 'SHORT' ? wordCheck(words, block.minWords, block.maxWords) === 'ok' : true
}

/**
 * Every revision costs as much as a first grading and counts for nothing; an essay the server says does not count
 * (an earlier essay already holds the prompt) is the same. The learner confirms before anything is spent.
 */
export function needsMasteryWarning(input: { revision: boolean; countsForMastery: boolean | null | undefined }): boolean {
  return input.revision || input.countsForMastery === false
}

/** "Miễn phí" for Premium; otherwise the points, or nothing while the price is not known. */
export function gradingCostLabel(cost: number | null, premium: boolean): string | null {
  if (premium) return 'Miễn phí'
  return cost === null ? null : `${cost} điểm`
}

export function masteryWarning(cost: number | null, premium: boolean): string {
  if (premium) return 'Bài này không tính vào mastery — chỉ để luyện và nhận nhận xét.'
  if (cost === null) return 'Bài này mất điểm và không tính vào mastery — chỉ để luyện và nhận nhận xét.'
  return `Bài này mất ${cost} điểm và không tính vào mastery — chỉ để luyện và nhận nhận xét.`
}

export interface JudgmentView {
  icon: LucideIcon
  label: string
  tone: 'pass' | 'fail' | 'neutral'
}

/** An item the grader could not assess is neutral: it is neither a pass nor a fail. */
export const JUDGMENT_VIEW: Record<EssayJudgment, JudgmentView> = {
  PASS: { icon: Check, label: 'Đạt', tone: 'pass' },
  FAIL: { icon: X, label: 'Chưa đạt', tone: 'fail' },
  NOT_ASSESSED: { icon: Minus, label: 'Chưa xác định', tone: 'neutral' },
}

export interface ChecklistRow extends EssayChecklistResult {
  /** The wording of the item: the grade's own, else the prompt's, else its code. */
  text: string
}

export function checklistRows(results: readonly EssayChecklistResult[] | undefined, spec: readonly EssayChecklistItem[]): ChecklistRow[] {
  return (results ?? []).map((item) => ({
    ...item,
    text: item.criterion ?? spec.find((entry) => entry.code === item.code)?.criterion ?? item.code,
  }))
}

export interface HighlightSegment {
  text: string
  tone: 'pass' | 'fail' | null
}

/**
 * Cuts the learner's text so that each quoted excerpt can be marked. A quotation that is not in the text, or that
 * overlaps one before it, is left unmarked rather than guessed at.
 */
export function highlightSegments(
  text: string,
  marks: ReadonlyArray<{ excerpt: string | null; tone: 'pass' | 'fail' }>,
): HighlightSegment[] {
  const ranges = marks.flatMap((mark) => {
    const excerpt = mark.excerpt?.trim() ?? ''
    const start = excerpt ? text.indexOf(excerpt) : -1
    return start < 0 ? [] : [{ start, end: start + excerpt.length, tone: mark.tone }]
  }).sort((a, b) => a.start - b.start)

  const segments: HighlightSegment[] = []
  let cursor = 0
  for (const range of ranges) {
    if (range.start < cursor) continue
    if (range.start > cursor) segments.push({ text: text.slice(cursor, range.start), tone: null })
    segments.push({ text: text.slice(range.start, range.end), tone: range.tone })
    cursor = range.end
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), tone: null })
  return segments
}
