import { z } from 'zod'
import { apiRequest, HttpError } from '@/lib/httpClient'
import { lessonQuestionSourcesSchema, type LessonQuestionSources } from '../../ai-drafts/types'
import {
  lessonEditorSchema,
  lessonSummarySchema,
  lessonResourceSchema,
  lessonResourcesSchema,
  lessonResourceOrderSchema,
  type LessonResourceRequest,
  type LessonResourceType,
  type BlockRequest,
  type LessonEditor,
  type LessonMetaRequest,
  type LessonSummary,
  type NewLessonRequest,
  type TopicOption,
} from '../types'

const ADMIN = '/api/content/admin'

interface TopicNode {
  id: string
  code: string
  name: string
  description?: string | null
  sortOrder?: number | null
  status?: string | null
  skill?: string | null
  courseId?: string | null
  children?: TopicNode[] | null
  parentTopicId?: string | null
  bandMin?: number | null
  bandMax?: number | null
}

const topicNodeSchema: z.ZodType<TopicNode> = z.lazy(() =>
  z.object({
    id: z.string(),
    code: z.string(),
    name: z.string(),
    description: z.string().nullish(),
    sortOrder: z.number().nullish(),
    status: z.string().nullish(),
    skill: z.string().nullish(),
    courseId: z.string().nullish(),
    children: z.array(topicNodeSchema).nullish(),
    parentTopicId: z.string().nullish(),
    bandMin: z.number().nullish(),
    bandMax: z.number().nullish(),
  }))

function flatten(nodes: readonly TopicNode[], parentTopicId: string | null = null): TopicOption[] {
  return nodes.flatMap((node) => [
    {
      id: node.id,
      code: node.code,
      name: node.name,
      description: node.description ?? null,
      skill: node.skill ?? null,
      courseId: node.courseId ?? null,
      status: node.status ?? 'ACTIVE',
      sortOrder: node.sortOrder ?? 0,
      parentTopicId: node.parentTopicId ?? parentTopicId,
      bandMin: node.bandMin ?? null,
      bandMax: node.bandMax ?? null,
    },
    ...flatten(node.children ?? [], node.id),
  ])
}

/** `GET /api/content/topics` is a tree; the lesson screens want a flat list. */
export async function fetchTopics(signal?: AbortSignal): Promise<TopicOption[]> {
  const nodes = z.array(topicNodeSchema).parse(await apiRequest<unknown>('/api/content/topics', { auth: true, signal }))
  return flatten(nodes).sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code))
}

export async function fetchLessons(topicId: string, signal?: AbortSignal): Promise<LessonSummary[]> {
  const raw = await apiRequest<unknown>(`${ADMIN}/topics/${topicId}/lessons`, { auth: true, signal })
  return z.array(lessonSummarySchema).parse(raw).sort((a, b) => a.sortOrder - b.sortOrder)
}

export async function fetchLesson(lessonId: string, signal?: AbortSignal): Promise<LessonEditor> {
  return lessonEditorSchema.parse(await apiRequest<unknown>(`${ADMIN}/lessons/${lessonId}`, { auth: true, signal }))
}

/** Writes return nothing the screen reads: it fetches the lesson again afterwards. */
function write(path: string, method: 'POST' | 'PUT' | 'DELETE', body?: unknown) {
  return apiRequest<unknown>(`${ADMIN}${path}`, { method, auth: true, body })
}

export async function createLesson(topicId: string, request: NewLessonRequest): Promise<void> {
  await write(`/topics/${topicId}/lessons`, 'POST', request)
}

export async function updateLesson(lessonId: string, request: LessonMetaRequest): Promise<void> {
  await write(`/lessons/${lessonId}`, 'PUT', request)
}

export async function reorderLessons(topicId: string, lessonIds: string[]): Promise<void> {
  await write(`/topics/${topicId}/lessons/order`, 'PUT', { lessonIds })
}

export async function setLessonKnowledgePoints(lessonId: string, knowledgePointIds: string[]): Promise<void> {
  await write(`/lessons/${lessonId}/knowledge-points`, 'PUT', { knowledgePointIds })
}

export async function addBlock(lessonId: string, request: BlockRequest): Promise<void> {
  await write(`/lessons/${lessonId}/blocks`, 'POST', request)
}

/** Stores the pasted text as a passage and adds it to the lesson in one step. */
export async function addLessonPassage(lessonId: string, passage: { text: string; knowledgePointIds: string[] }): Promise<void> {
  await write(`/lessons/${lessonId}/passages`, 'POST', passage)
}

/** Stores an uploaded recording with its transcript and adds it to the lesson in one step. */
export async function addLessonAudio(lessonId: string, audio: { mediaReference: string; durationSeconds: number; transcript: string; knowledgePointIds: string[] }): Promise<void> {
  await write(`/lessons/${lessonId}/audio`, 'POST', audio)
}

/** The passages and transcripts of the lesson, and for each of its knowledge points the kind of source it is written from. */
export async function fetchLessonQuestionSources(lessonId: string, signal?: AbortSignal): Promise<LessonQuestionSources> {
  return lessonQuestionSourcesSchema.parse(await apiRequest<unknown>(`${ADMIN}/lessons/${lessonId}/question-sources`, { auth: true, signal }))
}

export async function updateBlock(lessonId: string, blockId: string, request: BlockRequest): Promise<void> {
  await write(`/lessons/${lessonId}/blocks/${blockId}`, 'PUT', request)
}

export async function deleteBlock(lessonId: string, blockId: string): Promise<void> {
  await write(`/lessons/${lessonId}/blocks/${blockId}`, 'DELETE')
}

export async function reorderBlocks(lessonId: string, blockIds: string[]): Promise<void> {
  await write(`/lessons/${lessonId}/blocks/order`, 'PUT', { blockIds })
}

export async function publishLesson(lessonId: string): Promise<void> {
  await write(`/lessons/${lessonId}/publish`, 'POST')
}

export async function publishLessonDraftQuestions(lessonId: string): Promise<number> {
  const result = z.object({ publishedCount: z.number().int().nonnegative() }).parse(await write(`/lessons/${lessonId}/questions/publish-drafts`, 'POST'))
  return result.publishedCount
}

export async function archiveLesson(lessonId: string): Promise<void> {
  await write(`/lessons/${lessonId}/archive`, 'POST')
}

export async function fetchLessonResources(lessonId: string, signal?: AbortSignal) {
  return lessonResourcesSchema.parse(await apiRequest<unknown>(`${ADMIN}/lessons/${lessonId}/resources`, { auth: true, signal }))
}

export async function createLessonResource(lessonId: string, body: LessonResourceRequest & { type: LessonResourceType }) {
  return lessonResourceSchema.parse(await write(`/lessons/${lessonId}/resources`, 'POST', body))
}

export async function updateLessonResource(lessonId: string, resourceId: string, body: LessonResourceRequest) {
  return lessonResourceSchema.parse(await write(`/lessons/${lessonId}/resources/${resourceId}`, 'PUT', body))
}

export async function deleteLessonResource(lessonId: string, resourceId: string): Promise<void> {
  await write(`/lessons/${lessonId}/resources/${resourceId}`, 'DELETE')
}

export async function reorderLessonResources(lessonId: string, type: LessonResourceType, resourceIds: string[]): Promise<void> {
  const body = lessonResourceOrderSchema.parse({ type, resourceIds })
  z.null().parse(await write(`/lessons/${lessonId}/resources/order`, 'PUT', body))
}

const vocabularySearchSchema = z.array(
  z.object({
    id: z.string(),
    lemma: z.string(),
    ipa: z.string().nullish(),
    status: z.string().nullish(),
    senses: z
      .array(
        z.object({
          id: z.string(),
          partOfSpeech: z.string().nullish(),
          englishDefinition: z.string().nullish(),
          vietnameseMeaning: z.string().nullish(),
          exampleSentence: z.string().nullish(),
          status: z.string().nullish(),
        }),
      )
      .nullish(),
  }),
)

export type VocabularyHit = z.infer<typeof vocabularySearchSchema>[number]

const vocabularySuggestionsSchema = z.object({
  content: vocabularySearchSchema.max(50),
  page: z.number().int().nonnegative(),
  size: z.number().int().min(1).max(50),
  hasMore: z.boolean(),
})
export type VocabularySuggestionsPage = z.infer<typeof vocabularySuggestionsSchema>

export async function suggestVocabulary(query: string, page = 0, signal?: AbortSignal): Promise<VocabularySuggestionsPage> {
  if (signal?.aborted) throw new DOMException('Yêu cầu đã bị hủy.', 'AbortError')
  const params = new URLSearchParams({ q: query.trim(), page: String(page), size: '20' })
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  let onAbort: (() => void) | undefined
  // Cover the complete operation, including shared auth refresh and response body consumption.
  const deadline = new Promise<never>((_resolve, reject) => {
    onAbort = () => {
      reject(new DOMException('Yêu cầu đã bị hủy.', 'AbortError'))
      controller.abort()
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    timer = setTimeout(() => {
      reject(new HttpError(408, 'Tìm kiếm quá thời gian. Vui lòng thử lại.'))
      controller.abort()
    }, 5000)
  })
  try {
    return vocabularySuggestionsSchema.parse(await Promise.race([
      apiRequest<unknown>(`/api/content/admin/vocabulary/suggestions?${params}`, { auth: true, signal: controller.signal, timeoutMs: 5000 }),
      deadline,
    ]))
  } finally {
    clearTimeout(timer)
    if (onAbort) signal?.removeEventListener('abort', onAbort)
  }
}

/** library-service `GET /api/content/vocabulary/by-lemmas`: the active words whose lemma is exactly one of those given. */
export async function findVocabularyByLemmas(lemmas: readonly string[], signal?: AbortSignal): Promise<VocabularyHit[]> {
  const params = new URLSearchParams({ lemmas: lemmas.join(',') })
  return vocabularySearchSchema.parse(
    await apiRequest<unknown>(`/api/content/vocabulary/by-lemmas?${params}`, { auth: true, signal }),
  )
}

/** library-service `GET /api/content/vocabulary/search`: entries with their senses. */
export async function searchVocabulary(query: string, signal?: AbortSignal): Promise<VocabularyHit[]> {
  const params = new URLSearchParams({ query })
  return vocabularySearchSchema.parse(
    await apiRequest<unknown>(`/api/content/vocabulary/search?${params}`, { auth: true, signal }),
  )
}

const vocabularyItemSchema = z.object({
  id: z.string(),
  senses: z.array(z.object({ id: z.string() })).nullish(),
})

/**
 * A word for the library, without its senses yet. The US/UK pronunciation is stored with the word in the same request.
 * `ipa` is the IPA the lesson cards read; `ipaUs` is the US IPA the vocabulary pages read.
 */
export interface NewVocabularyItem {
  lemma: string
  ipa: string | null
  ipaUs: string | null
  audioUsReference: string | null
  audioUkReference: string | null
}

/** One meaning of a word. The backend requires the part of speech, the Vietnamese meaning and an example sentence. */
export interface NewVocabularySense {
  partOfSpeech: string
  englishDefinition: string | null
  vietnameseMeaning: string
  exampleSentence: string
  imageUrl: string | null
}

/** library-service `POST /api/content/admin/vocabulary`: returns the new word's id. Only CONTENT_AUTHOR may call it. */
/** The word saved, with the meanings it already had: a word kept inactive by the library is switched on with them. */
export interface CreatedVocabularyItem {
  id: string
  senseIds: string[]
}

export async function createVocabularyItem(request: NewVocabularyItem): Promise<CreatedVocabularyItem> {
  const item = vocabularyItemSchema.parse(await apiRequest<unknown>(`${ADMIN}/vocabulary`, { method: 'POST', auth: true, body: request }))
  return { id: item.id, senseIds: (item.senses ?? []).map((sense) => sense.id) }
}

/**
 * library-service `POST /api/content/admin/vocabulary/{id}/senses`: returns the id of the sense just added. The new sense
 * goes after the `knownSenseIds` the word already has, and is told apart from them by its id, not its place in the list.
 */
export async function addVocabularySense(itemId: string, request: NewVocabularySense, knownSenseIds: readonly string[] = []): Promise<string> {
  const body = { ...request, sortOrder: knownSenseIds.length }
  const item = vocabularyItemSchema.parse(await apiRequest<unknown>(`${ADMIN}/vocabulary/${itemId}/senses`, { method: 'POST', auth: true, body }))
  const known = new Set(knownSenseIds)
  const sense = (item.senses ?? []).find((candidate) => !known.has(candidate.id))
  if (!sense) throw new Error('Máy chủ không trả về nghĩa vừa thêm.')
  return sense.id
}

const pronunciationUploadSchema = z.object({
  mediaReference: z.string().min(1),
  mediaUrl: z.string().url().nullable(),
  contentType: z.string(),
  sizeBytes: z.number().int().positive(),
})

/**
 * library-service `POST /api/content/admin/vocabulary/pronunciation`: stores the US or UK audio of a word that does not
 * exist yet, under its lemma, and returns the public URL. The server refuses the file when the word already exists.
 */
export async function uploadVocabularyPronunciation(lemma: string, accent: 'us' | 'uk', file: File): Promise<string> {
  const body = new FormData()
  body.append('file', file)
  body.append('lemma', lemma)
  body.append('accent', accent)
  const stored = pronunciationUploadSchema.parse(await apiRequest<unknown>(`${ADMIN}/vocabulary/pronunciation`, { method: 'POST', auth: true, body }))
  if (!stored.mediaUrl) throw new Error('Máy chủ không trả về đường dẫn âm thanh.')
  return stored.mediaUrl
}

const assetSchema = z.object({
  id: z.string(),
  assetType: z.enum(['PASSAGE', 'AUDIO', 'IMAGE', 'VIDEO']),
  textContent: z.string().nullish(),
  mediaUrl: z.string().nullish(),
  durationSeconds: z.number().nullish(),
})
export type ContentAsset = z.infer<typeof assetSchema>

/** content-service `GET /api/content/assets/{id}`: what an asset block holds, with a URL to see or hear it. */
export async function fetchAsset(assetId: string, signal?: AbortSignal): Promise<ContentAsset> {
  return assetSchema.parse(await apiRequest<unknown>(`/api/content/assets/${assetId}`, { auth: true, signal }))
}
