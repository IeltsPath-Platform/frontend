import { z } from 'zod'

/**
 * What a Speaking examiner adds to the four bands (contract `human-review-v1`, "speakingDetail"): notes pinned to a moment of a
 * recording, a comment and a recorded better way to say it for each question, and a structured summary. Shared by the examiner's grading
 * screen, which writes it, and the learner's result, which reads it.
 */

/** The four things a note can be about, one for each criterion. */
export const NOTE_CATEGORIES = [
  { key: 'FLUENCY', label: 'Lưu loát', criterion: 'FC' },
  { key: 'VOCABULARY', label: 'Từ vựng', criterion: 'LR' },
  { key: 'GRAMMAR', label: 'Ngữ pháp', criterion: 'GRA' },
  { key: 'PRONUNCIATION', label: 'Phát âm', criterion: 'PR' },
] as const

export type NoteCategory = (typeof NOTE_CATEGORIES)[number]['key']

export const categoryLabel = (category: string) => NOTE_CATEGORIES.find((item) => item.key === category)?.label ?? category

/** Limits the server enforces, so the forms stop at the same place. */
export const NOTE_LIMITS = { note: 500, suggestion: 500, comment: 1000, strengths: 1500, fixItem: 300, nextBand: 1500, notes: 60 } as const
export const MAX_FIX_FIRST = 3
/** The longest take of a model answer; the server accepts up to 3 MB, which is more than a minute of speech. */
export const MAX_MODEL_ANSWER_SECONDS = 60

export const speakingNoteSchema = z.object({
  recordingIndex: z.int().nonnegative(),
  atMs: z.number().int().nonnegative(),
  category: z.enum(['FLUENCY', 'VOCABULARY', 'GRAMMAR', 'PRONUNCIATION']),
  note: z.string(),
  suggestion: z.string().nullish(),
})

export const speakingQuestionSchema = z.object({
  recordingIndex: z.int().nonnegative(),
  comment: z.string().nullish(),
  /** The key of the examiner's recorded better way to say it; the learner plays it through a signed address. */
  modelAnswerAudio: z.string().nullish(),
})

export const speakingSummarySchema = z.object({
  strengths: z.string().nullish(),
  fixFirst: z.array(z.string()).nullish(),
  nextBand: z.string().nullish(),
})

export const speakingDetailSchema = z.object({
  notes: z.array(speakingNoteSchema).nullish(),
  questions: z.array(speakingQuestionSchema).nullish(),
  summary: speakingSummarySchema.nullish(),
})

export type SpeakingNote = z.infer<typeof speakingNoteSchema>
export type SpeakingQuestionDetail = z.infer<typeof speakingQuestionSchema>
export type SpeakingSummary = z.infer<typeof speakingSummarySchema>
export type SpeakingDetail = z.infer<typeof speakingDetailSchema>

/** "0:12" for a moment of a recording, from milliseconds. */
export function formatAt(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** How many notes there are of each category, only those with at least one. */
export function countByCategory(notes: readonly SpeakingNote[]) {
  return NOTE_CATEGORIES.map((item) => ({ ...item, count: notes.filter((note) => note.category === item.key).length })).filter((item) => item.count > 0)
}
