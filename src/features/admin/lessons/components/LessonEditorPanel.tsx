import { useEffect, useId, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, BookA, ChevronDown, Eye, FileText, Image as ImageIcon, ListChecks, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import { z } from 'zod'
import { AdminField } from '../../components/AdminField'
import { AdminModal } from '../../components/AdminLayer'
import { positiveIntegerText } from '@/lib/validation/fields'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { MarkdownField } from '../../components/MarkdownField'
import { STATUS_LABEL, TYPE_LABEL, statusBadgeClass } from '../../questions/lib/labels'
import {
  addBlock, deleteBlock, reorderBlocks, setLessonKnowledgePoints, updateBlock, updateLesson,
  publishLessonDraftQuestions,
} from '../api/lessonApi'
import { AssetBlockPreview } from '../components/AssetBlockPreview'
import { BlockQuestionDetail } from '../components/BlockQuestionDetail'
import { BlockEditor } from '../components/BlockEditor'
import { LessonKnowledgeField } from '../components/LessonKnowledgeField'
import { LessonResourcesEditor } from '../components/LessonResourcesEditor'
import { VocabularyBlockTable } from './VocabularyBlockTable'
import { BLOCK_LABEL } from '../lib/blockLabels'
import { moveId } from '../lib/blockForm'
import { lessonErrorText } from '../lib/lessonErrors'
import { BLOCK_TYPES, type BlockRequest, type BlockType, type LessonBlock, type LessonEditor } from '../types'
import '../../course-drafts/course-drafts.css'
import '../lessons.css'
import { useAdminError, useAdminErrorToast } from '../../lib/useAdminError'
import { useToast } from '@/components/toast/toastContext'
import { LessonQuestionRequestModal } from './LessonQuestionRequestModal'
import { LessonAiReviewModal } from './LessonAiReviewModal'
import { LessonPassageModal } from './LessonPassageModal'
import { LessonAudioModal } from './LessonAudioModal'
import { LessonSourcePointsModal } from './LessonSourcePointsModal'
import { sourceKindsFor, type LessonSourceKind } from '../lib/lessonSources'
import { fetchOpenLessonQuestionDraft } from '../../ai-drafts/api/aiDraftApi'

const EXERCISE_LOCK_NOTE =
  'Bài đã xuất bản: không đổi được bộ câu hỏi của block bài tập vì học viên đã có tiến độ theo block. Các block khác vẫn sửa được.'

function blockSummary(block: LessonBlock): string {
  switch (block.blockType) {
    case 'TEXT': return (block.textContent ?? '').slice(0, 140) || '(trống)'
    case 'ASSET': return block.assetId ? `Asset ${block.assetId.slice(0, 8)}…` : '(chưa có asset)'
    case 'VOCABULARY': return `${block.vocabularySenseIds.length} nghĩa từ vựng`
    case 'EXERCISE': return block.questions.length === 0 ? '(chưa có câu hỏi)' : `${block.questions.length} câu hỏi`
  }
}

const BLOCK_ICON = { TEXT: FileText, ASSET: ImageIcon, VOCABULARY: BookA, EXERCISE: ListChecks } as const

const sameIds = (left: readonly string[], right: readonly string[]) => left.length === right.length && left.every((id, index) => id === right[index])

const infoSchema = z.object({
  title: z.string({ error: 'Tiêu đề không được để trống.' }).trim().min(1, 'Tiêu đề không được để trống.'),
  minutes: positiveIntegerText('Số phút ước tính', { optional: true }),
})

/**
 * The lesson's own fields and its knowledge points, saved together with one button. The slides, documents and blocks
 * below are saved from their own popups, as each one is added or changed.
 */
function InfoForm({ lesson, formId, saving, onSavingChange, onSaved, onKnowledgeUnsavedChange, skill }: {
  lesson: LessonEditor
  /** The skill of the topic: the knowledge point picker opens on it. */
  skill?: string | null
  /** The Lưu button sits at the foot of the whole editor, outside this form, and submits it through this id. */
  formId: string
  saving: boolean
  onSavingChange: (saving: boolean) => void
  onSaved: () => void
  /** Tells the editor whether the chosen knowledge points differ from the saved ones: what asks the AI for questions reads the saved ones. */
  onKnowledgeUnsavedChange: (unsaved: boolean) => void
}) {
  const [title, setTitle] = useState(lesson.title)
  const [markdown, setMarkdown] = useState(lesson.summaryMarkdown)
  const [minutes, setMinutes] = useState(lesson.estimatedMinutes?.toString() ?? '')
  const [knowledgePointIds, setKnowledgePointIds] = useState(lesson.knowledgePointIds)
  const [, setError] = useAdminError()
  const { toast } = useToast()
  const form = useFormErrors(infoSchema, { title, minutes })
  const knowledgeUnsaved = !sameIds(knowledgePointIds, lesson.knowledgePointIds)
  useEffect(() => { onKnowledgeUnsavedChange(knowledgeUnsaved) }, [knowledgeUnsaved, onKnowledgeUnsavedChange])

  async function submit(event: FormEvent) {
    event.preventDefault()
    // The knowledge picker draws its own popup in a portal, so a submit from inside it reaches this form too.
    if (event.target !== event.currentTarget || saving) return
    if (!form.validate()) return
    const parsed = minutes.trim() === '' ? null : Number(minutes)
    onSavingChange(true)
    setError(null)
    try {
      await updateLesson(lesson.id, { title: title.trim(), summary: lesson.summary, summaryMarkdown: markdown, estimatedMinutes: parsed })
    } catch (reason) {
      setError(lessonErrorText(reason))
      onSavingChange(false)
      return
    }
    if (!sameIds(knowledgePointIds, lesson.knowledgePointIds)) {
      try {
        await setLessonKnowledgePoints(lesson.id, knowledgePointIds)
      } catch (reason) {
        // The details are already stored; the chosen points stay on screen so the author can press Lưu again.
        setError(`Đã lưu thông tin bài, chưa lưu được điểm kiến thức. ${lessonErrorText(reason)}`)
        onSavingChange(false)
        return
      }
    }
    onSavingChange(false)
    // The panel stays open so the author can keep editing; the toast is the only sign that the save went through.
    toast({ title: 'Thành công', description: 'Đã lưu thông tin bài học.', tone: 'success' })
    onSaved()
  }

  return (
    <form aria-label="Thông tin bài học" className="adm-sec" id={formId} noValidate onSubmit={(event) => void submit(event)}>
      <div className="adm-sec__head"><h3 className="adm-sec__title">Thông tin bài học</h3></div>
      <div className="ls-grid">
        <AdminField label="Tiêu đề" {...form.field('title')}>
          <input className="adm-input" onChange={(event) => setTitle(event.target.value)} value={title} />
        </AdminField>
        <AdminField label="Số phút ước tính" {...form.field('minutes')}>
          <input className="adm-input" inputMode="numeric" onChange={(event) => setMinutes(event.target.value)} value={minutes} />
        </AdminField>
      </div>
      <MarkdownField label="Tóm tắt chi tiết (Markdown)" onChange={setMarkdown} textareaClassName="adm-textarea ls-textarea" value={markdown} />
      <section aria-label="Knowledge point của bài">
        <LessonKnowledgeField onChange={setKnowledgePointIds} skill={skill} title="Knowledge point của bài" value={knowledgePointIds} warnMissingPrerequisites />
      </section>
    </form>
  )
}

type Editing = { mode: 'new'; blockType: BlockType } | { mode: 'edit'; block: LessonBlock } | null

/** The editor of one lesson: its details with their knowledge points (one Lưu, at the foot), then the slides, documents and blocks, each saved from its own popup. */
export function LessonEditorPanel({ lesson, reload, onClose, skill }: { lesson: LessonEditor; reload: () => void; onClose: () => void; skill?: string | null }) {
  const { confirm, confirmDialog } = useAdminConfirm()
  const infoFormId = useId()
  const [infoSaving, setInfoSaving] = useState(false)
  const [knowledgeUnsaved, setKnowledgeUnsaved] = useState(false)
  const [editing, setEditing] = useState<Editing>(null)
  const [aiRequestBlockId, setAiRequestBlockId] = useState<string | null | undefined>(undefined)
  const [reviewDraftId, setReviewDraftId] = useState<string | null>(null)
  const [addingSource, setAddingSource] = useState<LessonSourceKind | null>(null)
  const [tyingBlock, setTyingBlock] = useState<LessonBlock | null>(null)
  // The draft the author has not finished with: asking again would only return it, so the button reviews it instead.
  const [openDraft, setOpenDraft] = useState<{ id: string; status: string; count: number } | null>(null)
  const [draftRefresh, setDraftRefresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    fetchOpenLessonQuestionDraft(lesson.id, controller.signal)
      .then((draft) => setOpenDraft({ id: draft.id, status: draft.status, count: draft.result?.items.length ?? 0 }))
      .catch(() => setOpenDraft(null))
    return () => controller.abort()
  }, [lesson.id, draftRefresh])
  const aiLabel = openDraft?.status === 'READY' ? `Duyệt câu AI (${openDraft.count})` : openDraft ? 'Đang sinh…' : 'Sinh câu hỏi bằng AI'
  const askAi = (blockId: string | null) => { if (openDraft) setReviewDraftId(openDraft.id); else setAiRequestBlockId(blockId) }
  const [viewingQuestion, setViewingQuestion] = useState<{ questionId: string; questionVersionId: string } | null>(null)
  // Blocks folded to their header, by id; every block starts open.
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set())
  const fail = useAdminErrorToast()
  const [busy, setBusy] = useState(false)
  const isDraft = lesson.status === 'DRAFT'
  const exerciseLocked = !isDraft
  const aiRequestDisabledReason = exerciseLocked ? 'Bài học đã xuất bản.'
    : knowledgeUnsaved ? 'Bấm Lưu để lưu điểm kiến thức vừa chọn trước khi sinh câu hỏi.'
      : lesson.knowledgePointIds.length === 0 ? 'Bài học chưa có điểm kiến thức.' : undefined
  const aiRequestDisabled = busy || editing !== null || aiRequestDisabledReason !== undefined
  const draftQuestionCount = lesson.blocks.filter((block) => block.blockType === 'EXERCISE')
    .flatMap((block) => block.questions).filter((question) => question.status === 'DRAFT').length
  const { toast } = useToast()

  async function run(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } catch (reason) {
      fail(lessonErrorText(reason))
    } finally {
      setBusy(false)
      reload()
    }
  }

  async function saveBlock(body: BlockRequest) {
    if (editing?.mode === 'edit') await updateBlock(lesson.id, editing.block.id, body)
    else await addBlock(lesson.id, body)
    reload()
  }

  const fold = (id: string) => setFolded((current) => {
    const next = new Set(current)
    if (!next.delete(id)) next.add(id)
    return next
  })

  const moveBlock = (id: string, delta: -1 | 1) =>
    run(() => reorderBlocks(lesson.id, moveId(lesson.blocks.map((block) => block.id), id, delta)))

  const removeBlock = async (block: LessonBlock) => {
    if (!(await confirm({
      title: 'Xóa block này?',
      message: `Xóa block “${BLOCK_LABEL[block.blockType]}”? Tiến độ của học viên ở block này sẽ không còn được tính.`,
      confirmLabel: 'Xóa block',
      tone: 'danger',
    }))) return
    await run(() => deleteBlock(lesson.id, block.id))
  }

  const canTouch = (block: LessonBlock) => block.blockType !== 'EXERCISE' || !exerciseLocked

  return (
    <div className="adm-course-draft-lesson">
      {confirmDialog}
      {exerciseLocked ? <div className="adm-alert" role="note">{EXERCISE_LOCK_NOTE}</div> : null}

      <InfoForm formId={infoFormId} key={`info-${lesson.title}-${lesson.summary}-${lesson.estimatedMinutes}-${lesson.knowledgePointIds.join(',')}`} lesson={lesson} onKnowledgeUnsavedChange={setKnowledgeUnsaved} onSaved={reload} onSavingChange={setInfoSaving} saving={infoSaving} skill={skill} />
      <LessonResourcesEditor key={lesson.id} lessonId={lesson.id} />

      {lesson.blocks.some((block) => block.blockType === 'VOCABULARY') ? lesson.blocks.map((block, index) => (
        block.blockType === 'VOCABULARY'
          ? <VocabularyBlockTable block={block} key={block.id} lessonId={lesson.id} number={index + 1} onChanged={reload} />
          : null
      )) : <VocabularyBlockTable lessonId={lesson.id} onChanged={reload} />}

      <section aria-label="Các block" className="adm-sec">
        <div className="adm-sec__head">
          <h3 className="adm-sec__title">Các block<span className="adm-count">{lesson.blocks.length}</span></h3>
          <div className="adm-sec__tools">
            <button className="adm-btn adm-btn--small" title={aiRequestDisabledReason} type="button" disabled={aiRequestDisabled} onClick={() => askAi(null)}><Sparkles aria-hidden="true" size={14} /> {aiLabel}</button>
            {draftQuestionCount > 0 ? <button className="adm-btn adm-btn--small adm-btn--primary" type="button" disabled={busy || exerciseLocked} onClick={() => void run(async () => { const count = await publishLessonDraftQuestions(lesson.id); toast({ title: 'Thành công', description: `Đã xuất bản ${count} câu nháp.`, tone: 'success' }) })}>Xuất bản {draftQuestionCount} câu nháp</button> : null}
            {/* Asset blocks are no longer created here: they pointed at a pasted asset id. Existing ones still show and can be removed. */}
            {sourceKindsFor(skill).map((kind) => (
              <button className="adm-btn adm-btn--small" disabled={busy} key={kind} onClick={() => setAddingSource(kind)} type="button">
                <Plus aria-hidden="true" size={14} /> {kind === 'PASSAGE' ? 'Bài đọc' : 'Đoạn nghe'}
              </button>
            ))}
            {BLOCK_TYPES.filter((type) => type !== 'VOCABULARY' && type !== 'ASSET').map((type) => (
              <button
                className="adm-btn adm-btn--small"
                disabled={busy || (type === 'EXERCISE' && exerciseLocked)}
                key={type}
                onClick={() => setEditing({ mode: 'new', blockType: type })}
                title={type === 'EXERCISE' && exerciseLocked ? 'Bài đã xuất bản: không thêm được block bài tập.' : undefined}
                type="button"
              >
                <Plus aria-hidden="true" size={14} /> {BLOCK_LABEL[type]}
              </button>
            ))}
          </div>
        </div>
        {lesson.blocks.length === 0 ? <p className="adm-muted">Bài chưa có block nào.</p> : null}
        {lesson.blocks.map((block, index) => {
          const Icon = BLOCK_ICON[block.blockType]
          const open = !folded.has(block.id)
          return (
            <section aria-label={`Block ${index + 1}`} className="adm-bcard" key={block.id}>
              <header className="adm-bcard__head">
                <span aria-hidden="true" className="adm-bcard__icon"><Icon size={16} /></span>
                <h4>
                  <button aria-expanded={open} className="adm-bcard__toggle" onClick={() => fold(block.id)} type="button">
                    <ChevronDown aria-hidden="true" size={16} />Block {index + 1} · {BLOCK_LABEL[block.blockType]}
                  </button>
                </h4>
                <div className="adm-tcard__actions">
                  {block.blockType === 'EXERCISE' ? <button aria-label={`Sinh câu hỏi bằng AI cho block ${index + 1}`} title={aiRequestDisabledReason} className="adm-icon-btn" type="button" disabled={aiRequestDisabled} onClick={() => askAi(block.id)}><Sparkles aria-hidden="true" size={16} /></button> : null}
                  <button aria-label={`Đưa block ${index + 1} lên`} className="adm-icon-btn" disabled={busy || index === 0} onClick={() => void moveBlock(block.id, -1)} type="button">
                    <ArrowUp aria-hidden="true" size={16} />
                  </button>
                  <button aria-label={`Đưa block ${index + 1} xuống`} className="adm-icon-btn" disabled={busy || index === lesson.blocks.length - 1} onClick={() => void moveBlock(block.id, 1)} type="button">
                    <ArrowDown aria-hidden="true" size={16} />
                  </button>
                  <button
                    aria-label={`Sửa block ${index + 1}`}
                    className="adm-icon-btn"
                    disabled={busy || !canTouch(block) || (block.blockType === 'ASSET' && lesson.knowledgePointIds.length === 0)}
                    onClick={() => { if (block.blockType === 'ASSET') setTyingBlock(block); else setEditing({ mode: 'edit', block }) }}
                    title={block.blockType === 'ASSET' ? (lesson.knowledgePointIds.length === 0 ? 'Bài học chưa có điểm kiến thức để gắn.' : 'Gắn điểm kiến thức') : canTouch(block) ? undefined : 'Bài đã xuất bản: không đổi được câu hỏi của block bài tập.'}
                    type="button"
                  >
                    <Pencil aria-hidden="true" size={16} />
                  </button>
                  <button
                    aria-label={`Xóa block ${index + 1}`}
                    className="adm-icon-btn adm-icon-btn--danger"
                    disabled={busy || !canTouch(block)}
                    onClick={() => void removeBlock(block)}
                    title={canTouch(block) ? undefined : 'Bài đã xuất bản: không xóa được block bài tập.'}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" size={16} />
                  </button>
                </div>
              </header>
              {open ? (
                <>
                  {block.blockType === 'ASSET'
                    ? <AssetBlockPreview assetId={block.assetId} />
                    : <p className="ls-block__summary">{blockSummary(block)}</p>}
                  {block.blockType === 'EXERCISE' && exerciseLocked
                    ? <p className="ls-block__locked">Bài đã xuất bản nên không sửa hay xóa được block bài tập (học viên đã có tiến độ theo block).</p>
                    : null}
                  {block.blockType === 'EXERCISE' && block.questions.length > 0 ? (
                    <div className="adm-table-wrap">
                      <table aria-label={`Câu hỏi của block ${index + 1}`} className="adm-table ls-qtable">
                        <thead>
                          <tr><th className="adm-stt">STT</th><th>Đề bài</th><th>Loại</th><th>Trạng thái</th><th>Hành động</th></tr>
                        </thead>
                        <tbody>
                          {block.questions.map((question, position) => {
                            const stem = question.stem ?? `Phiên bản ${question.questionVersionId.slice(0, 8)}`
                            return (
                              <tr key={question.questionVersionId}>
                                <td className="adm-stt">{position + 1}</td>
                                <td className="ls-qtable__stem"><div title={stem}>{stem}</div></td>
                                <td>{question.questionType ? TYPE_LABEL[question.questionType as keyof typeof TYPE_LABEL] ?? question.questionType : '—'}</td>
                                <td>{question.status ? <span className={statusBadgeClass(question.status)}>{STATUS_LABEL[question.status as keyof typeof STATUS_LABEL] ?? question.status}</span> : '—'}</td>
                                <td className="ls-qtable__actions">
                                  {question.questionId ? (
                                    <button
                                      aria-label={`Xem chi tiết câu hỏi: ${question.stem ?? question.questionVersionId.slice(0, 8)}`}
                                      className="adm-icon-btn"
                                      onClick={() => setViewingQuestion({ questionId: question.questionId as string, questionVersionId: question.questionVersionId })}
                                      title="Xem chi tiết"
                                      type="button"
                                    >
                                      <Eye aria-hidden="true" size={16} />
                                    </button>
                                  ) : null}
                                  {question.questionId ? <a aria-label={`Sửa câu hỏi: ${stem}`} className="adm-icon-btn" href={`/content-author/questions?edit=${question.questionId}`} rel="noreferrer" target="_blank" title="Sửa câu hỏi"><Pencil aria-hidden="true" size={16} /></a> : null}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </>
              ) : null}
            </section>
          )
        })}
      </section>

      {viewingQuestion ? <BlockQuestionDetail {...viewingQuestion} onClose={() => setViewingQuestion(null)} /> : null}

      {editing ? (
        <AdminModal
          description={lesson.title}
          onClose={() => setEditing(null)}
          size="wide"
          stacked
          top
          title={editing.mode === 'edit' ? `Sửa block: ${BLOCK_LABEL[editing.block.blockType]}` : `Thêm block: ${BLOCK_LABEL[editing.blockType]}`}
        >
          {(close) => (
            <BlockEditor
              block={editing.mode === 'edit' ? editing.block : undefined}
              blockType={editing.mode === 'edit' ? editing.block.blockType : editing.blockType}
              key={editing.mode === 'edit' ? editing.block.id : `new-${editing.blockType}`}
              onCancel={close}
              onSave={async (body) => { await saveBlock(body); close() }}
              skill={skill}
              lessonKnowledgePointIds={lesson.knowledgePointIds}
            />
          )}
        </AdminModal>
      ) : null}

      {aiRequestBlockId !== undefined ? <LessonQuestionRequestModal blockId={aiRequestBlockId ?? undefined} lesson={lesson} onClose={() => setAiRequestBlockId(undefined)}
        onCreated={(draftId) => { setAiRequestBlockId(undefined); setReviewDraftId(draftId); setDraftRefresh((value) => value + 1) }} /> : null}
      {reviewDraftId ? <LessonAiReviewModal draftId={reviewDraftId} onClose={() => { setReviewDraftId(null); setDraftRefresh((value) => value + 1) }}
        onComplete={() => { setReviewDraftId(null); setDraftRefresh((value) => value + 1); reload() }} /> : null}
      {addingSource === 'PASSAGE' ? <LessonPassageModal lesson={lesson} onClose={() => setAddingSource(null)} onSaved={() => { setAddingSource(null); reload() }} /> : null}
      {addingSource === 'AUDIO' ? <LessonAudioModal lesson={lesson} onClose={() => setAddingSource(null)} onSaved={() => { setAddingSource(null); reload() }} /> : null}
      {tyingBlock ? <LessonSourcePointsModal block={tyingBlock} lesson={lesson} onClose={() => setTyingBlock(null)} onSaved={() => { setTyingBlock(null); reload() }} /> : null}

      {/* The one Lưu of the editor: it stays at the foot of the panel while the long editor scrolls, and saves the lesson information above. */}
      <div className="adm-form-footer">
        <button className="adm-btn" onClick={onClose} type="button">Đóng</button>
        <button aria-label="Lưu thông tin" className="adm-btn adm-btn--primary" disabled={infoSaving} form={infoFormId} type="submit">{infoSaving ? 'Đang lưu…' : 'Lưu'}</button>
      </div>
    </div>
  )
}
