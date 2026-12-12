import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { z } from 'zod'
import { positiveIntegerText } from '@/lib/validation/fields'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import { AdminField } from '../../components/AdminField'
import { AdminModal } from '../../components/AdminLayer'
import { adminErrorCode, adminErrorDetails } from '../../lib/adminErrors'
import { useAdminErrorToast } from '../../lib/useAdminError'
import { requestQuestionDraft } from '../../ai-drafts/api/aiDraftApi'
import { aiDraftError } from '../../ai-drafts/lib/aiDraftLabels'
import '../../ai-drafts/drafts.css'
import { QUESTION_DRAFT_TYPES, SHORT_WRITING_MAX_COUNT, type LessonQuestionSources, type QuestionDraftType } from '../../ai-drafts/types'
import { SHORT_FORMAT_LABEL } from '../../questions/lib/labels'
import { SHORT_FORMATS, type ShortFormat } from '../../questions/lib/versionForm'
import { getAiAllowance } from '../../packages/api/sectionDraftApi'
import { fetchLessonQuestionSources } from '../api/lessonApi'
import { useLessonPoints } from '../lib/useLessonPoints'
import type { LessonEditor } from '../types'

/** A source shorter than this many words is enough for only a few questions; the server holds the same limit. */
const SHORT_SOURCE_WORDS = 80
const SHORT_SOURCE_MAX_COUNT = 3
const TYPE_LABEL: Record<QuestionDraftType, string> = {
  MULTIPLE_CHOICE: 'Trắc nghiệm', TRUE_FALSE_NOT_GIVEN: 'Đúng / Sai / Không có thông tin', FILL_IN_BLANK: 'Điền từ', SHORT_ANSWER: 'Trả lời ngắn', ESSAY: 'Viết ngắn',
}
const SOURCE_LABEL = { PASSAGE: 'Bài đọc', TRANSCRIPT: 'Đoạn nghe' } as const

function sourceOption(source: LessonQuestionSources['sources'][number]) {
  return <option key={source.assetId} value={source.assetId}>{`${SOURCE_LABEL[source.type]} · ${source.words} từ · ${source.excerpt.slice(0, 60)}`}</option>
}

/**
 * Asks the AI for questions on one knowledge point of the lesson. A Reading or Listening strategy point is practised on a
 * text, so the form asks which passage or transcript of the lesson to write from; the other points need none. A Writing
 * skill point may also ask for short writing tasks, with their format and word range.
 */
export function LessonQuestionRequestModal({ lesson, blockId, onClose, onCreated }: {
  lesson: LessonEditor; blockId?: string; onClose: () => void; onCreated: (draftId: string) => void
}) {
  const [knowledgePointId, setKnowledgePointId] = useState(lesson.knowledgePointIds[0] ?? '')
  const [questionType, setQuestionType] = useState<QuestionDraftType>('MULTIPLE_CHOICE')
  const [count, setCount] = useState('5')
  const [instructions, setInstructions] = useState('')
  const [format, setFormat] = useState<ShortFormat>('PARAGRAPH')
  const [writingCount, setWritingCount] = useState('1')
  // The word range the author typed; until then the range of the level of the chosen point is shown.
  const [range, setRange] = useState<{ pointId: string; min: string; max: string } | null>(null)
  const [chosenSource, setChosenSource] = useState('')
  const [sources, setSources] = useState<LessonQuestionSources | null>(null)
  const [allowance, setAllowance] = useState<{ limit: number; remaining: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const fail = useAdminErrorToast()
  const points = useLessonPoints(lesson)

  useEffect(() => {
    const controller = new AbortController()
    void fetchLessonQuestionSources(lesson.id, controller.signal).then(setSources).catch(() => setSources(null))
    void getAiAllowance(controller.signal).then(setAllowance).catch(() => setAllowance(null))
    return () => controller.abort()
  }, [lesson.id])

  const pointRules = sources?.points.find((point) => point.knowledgePointId === knowledgePointId)
  const sourceType = pointRules?.sourceType ?? null
  const writingRange = pointRules?.shortWriting ?? null
  // The sources tied to the chosen point come first, so the first one is picked unless the author picks another.
  const ofType = sources?.sources.filter((source) => source.type === sourceType) ?? []
  const tied = ofType.filter((source) => source.knowledgePointIds.includes(knowledgePointId))
  const others = ofType.filter((source) => !tied.includes(source))
  const candidates = [...tied, ...others]
  const sourceAssetId = candidates.some((source) => source.assetId === chosenSource) ? chosenSource : candidates[0]?.assetId ?? ''
  const source = candidates.find((candidate) => candidate.assetId === sourceAssetId)
  const types = QUESTION_DRAFT_TYPES.filter((type) => (type !== 'TRUE_FALSE_NOT_GIVEN' || sourceType === 'PASSAGE')
    && (type !== 'ESSAY' || writingRange !== null))
  const safeType = types.includes(questionType) ? questionType : 'MULTIPLE_CHOICE'
  const writing = safeType === 'ESSAY'
  const maxCount = writing ? SHORT_WRITING_MAX_COUNT : source && source.words < SHORT_SOURCE_WORDS ? SHORT_SOURCE_MAX_COUNT : 10
  const typedRange = range?.pointId === knowledgePointId ? range : null
  const minWords = typedRange?.min ?? String(writingRange?.minWords ?? '')
  const maxWords = typedRange?.max ?? String(writingRange?.maxWords ?? '')
  const schema = useMemo(() => z.object({
    knowledgePointId: z.string().min(1, 'Chọn điểm kiến thức.'),
    questionType: z.enum(QUESTION_DRAFT_TYPES),
    count: z.string().refine((value) => /^[1-9]\d*$/.test(value) && Number(value) <= maxCount, `Số câu phải từ 1 đến ${maxCount}.`),
    sourceAssetId: sourceType ? z.string().min(1, sourceType === 'PASSAGE'
      ? 'Bài học chưa có bài đọc. Hãy thêm bài đọc trước.' : 'Bài học chưa có đoạn nghe. Hãy thêm đoạn nghe trước.') : z.string(),
    minWords: writing ? positiveIntegerText('Số từ tối thiểu') : z.string(),
    maxWords: writing ? positiveIntegerText('Số từ tối đa') : z.string(),
  }).superRefine((values, ctx) => {
    if (writing && /^\d+$/.test(values.minWords.trim()) && /^\d+$/.test(values.maxWords.trim()) && Number(values.minWords) > Number(values.maxWords)) {
      ctx.addIssue({ code: 'custom', path: ['maxWords'], message: 'Số từ tối đa phải lớn hơn hoặc bằng số từ tối thiểu.' })
    }
  }), [maxCount, sourceType, writing])
  const shownCount = writing ? writingCount : count
  const form = useFormErrors(schema, { knowledgePointId, questionType: safeType, count: shownCount, sourceAssetId, minWords, maxWords })

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !form.validate()) return
    setBusy(true)
    try {
      const draft = await requestQuestionDraft({ knowledgePointId, questionType: safeType, count: Number(shownCount),
        ...(writing ? { format, minWords: Number(minWords), maxWords: Number(maxWords) } : {}),
        instructions: instructions.trim() || undefined, lessonId: lesson.id, ...(blockId ? { blockId } : {}),
        ...(sourceType && sourceAssetId ? { sourceAssetId } : {}) })
      onCreated(draft.id)
    } catch (reason) {
      // The lesson has a draft that is not finished: open that one instead of only refusing.
      const { draftId } = adminErrorDetails(reason)
      if (adminErrorCode(reason) === 'LESSON_DRAFT_OPEN' && typeof draftId === 'string') { onCreated(draftId); return }
      fail(aiDraftError(reason))
    } finally { setBusy(false) }
  }

  return <AdminModal onClose={onClose} size="wide" stacked top title="Sinh câu hỏi bằng AI">
    {() => <form className="adm-form" noValidate onSubmit={(event) => void submit(event)}>
      <AdminField label="Điểm kiến thức" {...form.field('knowledgePointId')}>
        <select className="adm-select" value={knowledgePointId} onChange={(event) => { setKnowledgePointId(event.target.value); setChosenSource('') }}>
          <option value="">Chọn điểm kiến thức</option>
          {points.map((point) => <option key={point.id} value={point.id}>{point.label}</option>)}
        </select>
      </AdminField>
      {sourceType ? <AdminField label={sourceType === 'PASSAGE' ? 'Bài đọc nguồn' : 'Đoạn nghe nguồn'} {...form.field('sourceAssetId')}>
        <select className="adm-select" value={sourceAssetId} onChange={(event) => setChosenSource(event.target.value)}>
          {candidates.length === 0 ? <option value="">Chưa có nguồn</option> : null}
          {tied.length > 0 && others.length > 0 ? <>
            <optgroup label="Đã gắn với điểm này">{tied.map(sourceOption)}</optgroup>
            <optgroup label="Nguồn khác của bài">{others.map(sourceOption)}</optgroup>
          </> : candidates.map(sourceOption)}
        </select>
      </AdminField> : null}
      <AdminField label="Dạng câu hỏi" {...form.field('questionType')}>
        <select className="adm-select" value={safeType} onChange={(event) => setQuestionType(event.target.value as QuestionDraftType)}>
          {types.map((type) => <option key={type} value={type}>{TYPE_LABEL[type]}</option>)}
        </select>
      </AdminField>
      {writing ? <div className="dr-edit__row">
        <label className="adm-field"><span>Hình thức viết ngắn</span>
          <select className="adm-select" value={format} onChange={(event) => setFormat(event.target.value as ShortFormat)}>
            {SHORT_FORMATS.map((value) => <option key={value} value={value}>{SHORT_FORMAT_LABEL[value]}</option>)}
          </select>
        </label>
        <AdminField label="Số từ tối thiểu" {...form.field('minWords')}><input className="adm-input" inputMode="numeric" value={minWords} onChange={(event) => setRange({ pointId: knowledgePointId, min: event.target.value, max: maxWords })} /></AdminField>
        <AdminField label="Số từ tối đa" {...form.field('maxWords')}><input className="adm-input" inputMode="numeric" value={maxWords} onChange={(event) => setRange({ pointId: knowledgePointId, min: minWords, max: event.target.value })} /></AdminField>
      </div> : null}
      <AdminField label="Số câu" {...form.field('count')}><input className="adm-input" inputMode="numeric" value={shownCount} onChange={(event) => (writing ? setWritingCount : setCount)(event.target.value)} /></AdminField>
      <label className="adm-field"><span>Yêu cầu thêm (không bắt buộc)</span><textarea className="adm-textarea" maxLength={500} value={instructions} onChange={(event) => setInstructions(event.target.value)} /></label>
      <p className="adm-ai-allowance">Còn {allowance?.remaining ?? '—'}/{allowance?.limit ?? 20} lượt hôm nay</p>
      <div className="adm-form-footer"><button className="adm-btn" disabled={busy} onClick={onClose} type="button">Đóng</button><button className="adm-btn adm-btn--primary" disabled={busy || allowance?.remaining === 0} type="submit">{busy ? 'Đang gửi…' : 'Sinh câu hỏi'}</button></div>
    </form>}
  </AdminModal>
}
