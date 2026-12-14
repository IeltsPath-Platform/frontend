import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '@/components/toast/toastContext'
import { adminErrorCode } from '../../lib/adminErrors'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { useAdminErrorToast } from '../../lib/useAdminError'
import { approveQuestionDraft, deleteQuestionDraftItem, getLessonQuestionDraft, patchQuestionDraftItem, rejectAiDraft } from '../../ai-drafts/api/aiDraftApi'
import { DraftGenerating } from '../../ai-drafts/components/DraftGenerating'
import { DraftReview } from '../../ai-drafts/components/DraftReview'
import { aiDraftError, aiDraftFailure, numberRefusedItems } from '../../ai-drafts/lib/aiDraftLabels'
import type { LessonQuestionDraft, QuestionDraftItemPatch } from '../../ai-drafts/types'

const DONE_TEXT: Record<string, string> = {
  APPROVED: 'Đã thêm câu hỏi vào bài học.', REJECTED: 'Lượt này đã bị từ chối.', EXPIRED: 'Lượt này đã hết hạn.',
}

/**
 * The review of the questions the AI wrote for a lesson: the source on one side when there is one, the questions on the
 * other. It follows the draft while it is written, and calls `onComplete` once the questions are added or the draft is rejected.
 */
export function LessonAiReview({ draftId, onComplete }: { draftId: string; onComplete?: () => void }) {
  const [draft, setDraft] = useState<LessonQuestionDraft | null>(null)
  const [busy, setBusy] = useState(false)
  const [blockMissing, setBlockMissing] = useState(false)
  const notifyError = useAdminErrorToast()
  const { toast } = useToast()
  const { confirm, confirmDialog } = useAdminConfirm()
  const pollErrors = useRef(0)
  const reload = useCallback(async () => {
    try { setDraft(await getLessonQuestionDraft(draftId)); pollErrors.current = 0 }
    // Polling goes on after a failure, so one run of failures is reported once, not every few seconds.
    catch (reason) { pollErrors.current += 1; if (pollErrors.current === 3) notifyError(aiDraftError(reason)) }
  }, [draftId, notifyError])
  useEffect(() => {
    const timer = window.setTimeout(() => { void reload() }, 0)
    return () => window.clearTimeout(timer)
  }, [reload])
  useEffect(() => {
    if (!draft || !['QUEUED', 'GENERATING'].includes(draft.status)) return
    const timer = window.setInterval(() => void reload(), 5000)
    return () => window.clearInterval(timer)
  }, [draft, reload])

  async function run(action: () => Promise<unknown>, message: string, done = false): Promise<boolean> {
    setBusy(true)
    try {
      await action()
      toast({ title: 'Thành công', description: message, tone: 'success' })
      if (done) onComplete?.()
      await reload()
      return true
    } catch (reason) {
      setBlockMissing(adminErrorCode(reason) === 'BLOCK_MISSING')
      notifyError(aiDraftError(reason)); await reload(); return false
    } finally { setBusy(false) }
  }

  const revision = draft?.result?.revision ?? 0
  const approve = (itemIds: string[], createNewBlock: boolean) => run(
    () => approveQuestionDraft(draftId, { itemIds, revision, ...(createNewBlock ? { createNewBlock: true } : {}) })
      .catch(numberRefusedItems(draft?.result?.items.map((item) => item.itemId) ?? [])),
    `Đã thêm ${itemIds.length} câu vào bài học.`, true)

  if (!draft) return <p role="status">Đang tải bản nháp…</p>
  if (draft.status === 'QUEUED' || draft.status === 'GENERATING') return <DraftGenerating />
  if (draft.status === 'FAILED') return <p className="adm-alert adm-alert--error">{aiDraftFailure(draft.errorCode)}</p>
  if (draft.status !== 'READY') return <p className="adm-alert">{DONE_TEXT[draft.status] ?? 'Lượt này đã đóng.'}</p>
  return <div className="adm-section-ai-review-modal">
    {confirmDialog}
    <DraftReview draft={draft} busy={busy} targetLabel="bài học"
      alternativeApprove={blockMissing ? { label: 'Thêm vào khối bài tập mới', run: async (ids) => { await approve(ids, true) } } : null}
      onEdit={(itemId, body) => run(() => patchQuestionDraftItem(draftId, itemId, revision, body as QuestionDraftItemPatch), 'Đã lưu câu hỏi nháp.')}
      onRemove={(itemId) => run(() => deleteQuestionDraftItem(draftId, itemId, revision), 'Đã bỏ câu hỏi khỏi lượt nháp.')}
      onApprove={async (itemIds) => { await approve(itemIds, false) }}
      onReject={async () => {
        if (await confirm({ title: 'Từ chối lượt này?', message: 'Các câu trong lượt này sẽ không được thêm vào bài học.', confirmLabel: 'Từ chối', tone: 'danger' })) {
          await run(() => rejectAiDraft(draftId, { note: '' }), 'Đã từ chối lượt tạo câu hỏi.', true)
        }
      }} />
  </div>
}
