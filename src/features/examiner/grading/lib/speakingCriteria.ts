import { MAX_FIX_FIRST, speakingDetailSchema, type SpeakingDetail, type SpeakingNote } from '@/features/practice/speaking/speakingNotes'
import { draftPayloadSchema, type Draft } from '../types'

/** The four IELTS Speaking criteria, by the codes the contract accepts for a Speaking review (human-review-v1). */
export const SPEAKING_CRITERIA = [
  { key: 'FC', label: 'Fluency & Coherence', hint: 'Nói liền mạch, ít ngập ngừng; ý được nối và phát triển rõ ràng.' },
  { key: 'LR', label: 'Lexical Resource', hint: 'Vốn từ rộng, dùng đúng ngữ cảnh; diễn đạt lại khi cần.' },
  { key: 'GRA', label: 'Grammatical Range & Accuracy', hint: 'Đa dạng cấu trúc câu; mức độ chính xác ngữ pháp.' },
  { key: 'PR', label: 'Pronunciation', hint: 'Phát âm từng âm, trọng âm, ngữ điệu; mức độ dễ nghe.' },
] as const

export type SpeakingKey = (typeof SPEAKING_CRITERIA)[number]['key']
export type SpeakingScores = Record<SpeakingKey, number | null>
export type SpeakingComments = Record<SpeakingKey, string>

export const emptySpeakingScores = (): SpeakingScores => ({ FC: null, LR: null, GRA: null, PR: null })
export const emptySpeakingComments = (): SpeakingComments => ({ FC: '', LR: '', GRA: '', PR: '' })

/** Sentences examiners often write, a click away under each comment box. */
export const SPEAKING_PHRASES: Record<SpeakingKey, readonly string[]> = {
  FC: [
    'Bạn nói khá liền mạch, ít ngập ngừng.',
    'Bạn còn dừng lại để tìm từ, hãy luyện nói liên tục hơn.',
    'Câu trả lời ngắn, hãy mở rộng bằng lý do và ví dụ.',
  ],
  LR: [
    'Vốn từ phù hợp với chủ đề, dùng đúng ngữ cảnh.',
    'Bạn lặp lại một số từ, hãy thử dùng từ đồng nghĩa.',
    'Có vài collocation chưa tự nhiên, nên học theo cụm.',
  ],
  GRA: [
    'Bạn dùng được nhiều cấu trúc câu khác nhau.',
    'Lỗi chia thì còn lặp lại, hãy chú ý khi kể chuyện quá khứ.',
    'Phần lớn câu đơn giản, hãy thử thêm câu phức.',
  ],
  PR: [
    'Phát âm rõ, dễ hiểu.',
    'Một số âm cuối chưa được phát âm, nên luyện thêm.',
    'Trọng âm và ngữ điệu còn phẳng, hãy luyện nhấn các từ khóa.',
  ],
}

export const SPEAKING_OVERALL_PHRASES: readonly string[] = [
  'Điểm mạnh của bạn là sự tự tin khi trả lời.',
  'Việc nên sửa trước là mở rộng câu trả lời.',
  'Hãy ghi âm lại và nghe để tự nhận ra lỗi của mình.',
]

/** The overall band: the mean of the four criteria to the nearest half band, once all four have one. */
export function speakingOverall(scores: SpeakingScores): { bands: number[]; mean: number; band: number } | null {
  const bands = SPEAKING_CRITERIA.map(({ key }) => scores[key])
  if (bands.some((band) => band === null)) return null
  const given = bands as number[]
  const mean = given.reduce((sum, value) => sum + value, 0) / given.length
  return { bands: given, mean, band: Math.round(mean * 2) / 2 }
}

export function speakingChecklist(scores: SpeakingScores, comments: SpeakingComments, feedback: string) {
  const allGraded = SPEAKING_CRITERIA.every(({ key }) => scores[key] !== null)
  const allCommented = SPEAKING_CRITERIA.every(({ key }) => comments[key].trim() !== '')
  const hasFeedback = feedback.trim() !== ''
  return { allGraded, allCommented, hasFeedback, ready: allGraded && allCommented && hasFeedback }
}

/** Every Speaking error code starts with this; the catalogue shares its categories with the Writing codes. */
export const SPEAKING_ERROR_PREFIX = 'SPK_'

export const isSpeakingErrorCode = (code: string) => code.startsWith(SPEAKING_ERROR_PREFIX)

/** What the examiner had filled in when the draft was saved; anything that is not a Speaking criterion or code is dropped. */
export function restoreSpeakingDraft(draft: Draft | null) {
  const scores = emptySpeakingScores()
  const comments = emptySpeakingComments()
  let feedback = ''
  let errorCodes: string[] = []
  const parsed = draftPayloadSchema.safeParse(draft?.payload)
  if (parsed.success) {
    for (const item of parsed.data.criteria ?? []) {
      const criterion = SPEAKING_CRITERIA.find(({ key }) => key === item.criterion)
      if (criterion) { scores[criterion.key] = item.band ?? null; comments[criterion.key] = item.comment ?? '' }
    }
    feedback = parsed.data.feedback ?? ''
    errorCodes = [...new Set((parsed.data.errorCodes ?? []).filter(isSpeakingErrorCode))]
  }
  return { scores, comments, feedback, errorCodes }
}

// ---- What the examiner adds to the bands -----------------------------------------------------------------------------------

/** The form state of the extras: notes pinned to a moment, a comment and a recorded model answer per question, and the summary. */
export interface DetailState {
  notes: SpeakingNote[]
  /** By the position of the recording in the list the examiner reads. */
  questions: Record<number, { comment: string; modelAnswerAudio: string }>
  strengths: string
  /** One box for each of the (at most) three things to fix first; an empty box is not sent. */
  fixFirst: string[]
  nextBand: string
}

export const emptyDetail = (): DetailState => ({ notes: [], questions: {}, strengths: '', fixFirst: Array.from({ length: MAX_FIX_FIRST }, () => ''), nextBand: '' })

/** What the examiner had filled in when the draft was saved. */
export function restoreDetail(draft: Draft | null): DetailState {
  const state = emptyDetail()
  const parsed = speakingDetailSchema.safeParse((draft?.payload as { speakingDetail?: unknown } | null | undefined)?.speakingDetail)
  if (!parsed.success) return state
  state.notes = [...(parsed.data.notes ?? [])]
  for (const item of parsed.data.questions ?? []) {
    state.questions[item.recordingIndex] = { comment: item.comment ?? '', modelAnswerAudio: item.modelAnswerAudio ?? '' }
  }
  state.strengths = parsed.data.summary?.strengths ?? ''
  ;(parsed.data.summary?.fixFirst ?? []).slice(0, MAX_FIX_FIRST).forEach((text, index) => { state.fixFirst[index] = text })
  state.nextBand = parsed.data.summary?.nextBand ?? ''
  return state
}

/** The extras as the server takes them: what is empty is left out, and notes come in the order of the recordings and the moments. */
export function buildDetail(state: DetailState): SpeakingDetail {
  const notes = [...state.notes].sort((a, b) => a.recordingIndex - b.recordingIndex || a.atMs - b.atMs)
  const questions = Object.entries(state.questions)
    .map(([index, value]) => ({ recordingIndex: Number(index), comment: value.comment.trim(), modelAnswerAudio: value.modelAnswerAudio }))
    .filter((item) => item.comment !== '' || item.modelAnswerAudio !== '')
    .sort((a, b) => a.recordingIndex - b.recordingIndex)
    .map((item) => ({ recordingIndex: item.recordingIndex, ...(item.comment ? { comment: item.comment } : {}), ...(item.modelAnswerAudio ? { modelAnswerAudio: item.modelAnswerAudio } : {}) }))
  const fixFirst = state.fixFirst.map((text) => text.trim()).filter(Boolean)
  return {
    notes,
    questions,
    summary: { strengths: state.strengths.trim(), fixFirst, nextBand: state.nextBand.trim() },
  }
}

/** The summary is what a learner reads first, so it must be there: strengths, at least one thing to fix first, and the way to the next band. */
export const summaryReady = (state: DetailState) =>
  state.strengths.trim() !== '' && state.fixFirst.some((text) => text.trim() !== '') && state.nextBand.trim() !== ''

/** The general feedback, written from the summary: the field is required by the contract and older screens still show it. */
export function composeFeedback(state: DetailState): string {
  const fixes = state.fixFirst.map((text) => text.trim()).filter(Boolean)
  return [
    `Điểm mạnh\n${state.strengths.trim()}`,
    `Cần sửa trước\n${fixes.map((text, index) => `${index + 1}. ${text}`).join('\n')}`,
    `Để lên band kế tiếp\n${state.nextBand.trim()}`,
  ].join('\n')
}
