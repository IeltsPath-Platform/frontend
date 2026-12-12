import { Link } from 'react-router-dom'
import { z } from 'zod'
import { AdminModal } from '../../components/AdminLayer'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import { useAdminResource } from '../../lib/useAdminResource'
import { fetchAiDraft } from '../api/aiDraftApi'
import { DRAFT_STATUS_LABEL, aiDraftFailure, draftBadgeClass, draftIsRunning, draftLoadError } from '../lib/aiDraftLabels'
import { questionDraftItemSchema, questionGenerationRequestSchema, type AiDraft, type AiDraftStatus } from '../types'
import { DraftGenerating } from './DraftGenerating'
import { QuestionDraftItemView } from './QuestionDraftItemView'
import '../drafts.css'

/** The questions of a draft, read only. `onReview` is offered while the draft still waits for a decision. */
export function AiDraftViewModal({ draft, title, onClose, onReview }: { draft: AiDraft; title: string; onClose: () => void; onReview: () => void }) {
  const resource = useAdminResource(`draft-view:${draft.id}`, (signal) => fetchAiDraft(draft.id, signal).catch(draftLoadError))
  const detail = resource.status === 'success' ? resource.data : null
  const items = z.array(questionDraftItemSchema).safeParse(detail?.result?.items ?? [])
  const writing = questionGenerationRequestSchema.shape.shortWriting.safeParse(detail?.request.shortWriting)
  const status = detail?.status ?? draft.status
  const lessonId = draft.origin?.exists === false ? null : draft.origin?.lessonId

  return <AdminModal badge={<span className={draftBadgeClass(status)}>{DRAFT_STATUS_LABEL[status as AiDraftStatus] ?? status}</span>} onClose={onClose} size="wide" title={title}>
    {(close) => <>
      {resource.status === 'loading' ? <AdminLoading label="Đang tải bản nháp…" /> : null}
      {resource.status === 'error' ? <AdminError message={resource.error!} onRetry={resource.reload} /> : null}
      {detail ? <div className="dr-read">
        {draftIsRunning(detail.status) ? <DraftGenerating /> : null}
        {detail.status === 'FAILED' ? <p className="adm-alert adm-alert--error">{aiDraftFailure(detail.errorCode)}</p> : null}
        {detail.status === 'REJECTED' && detail.reviewNote ? <p className="adm-draft-stem">Ghi chú từ chối: {detail.reviewNote}</p> : null}
        {!items.success ? <p className="adm-alert adm-alert--error">Không đọc được các câu hỏi của bản nháp này.</p> : null}
        {items.success && !items.data.length && !draftIsRunning(detail.status) && detail.status !== 'FAILED' ? <AdminEmpty title="Chưa có câu hỏi nào." /> : null}
        {items.success ? items.data.map((item, index) => <section aria-label={`Câu ${index + 1}`} className="dr-read__item" key={item.itemId}>
          <h3 className="dr-read__number">Câu {index + 1}</h3>
          <QuestionDraftItemView item={item} points={writing.success ? writing.data?.points : undefined} />
        </section>) : null}
      </div> : null}
      <div className="adm-form-footer">
        <button className="adm-btn" onClick={close} type="button">Đóng</button>
        {status === 'READY' ? <button className="adm-btn adm-btn--primary adm-btn--noicon" onClick={onReview} type="button">Duyệt</button>
          : lessonId ? <Link className="adm-btn adm-btn--primary adm-btn--noicon" to={`/content-author/courses?lesson=${lessonId}`}>Mở bài học</Link> : null}
      </div>
    </>}
  </AdminModal>
}
