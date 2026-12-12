import { useState } from 'react'
import { useDebouncedAdminSearch } from '../../adminSearch'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { ClipboardCheck, Eye, RefreshCw } from 'lucide-react'
import { AdminRowMenu } from '../../components/AdminRowMenu'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { searchContent } from '../../course-drafts/api/contentSearchApi'
import { useCursorList } from '../../lib/useCursorList'
import { AdminPage } from '../../pages/AdminPage'
import { AiDraftViewModal } from '../components/AiDraftViewModal'
import { DraftUnavailable } from '../components/DraftUnavailable'
import { QUESTION_DRAFTS_ENABLED } from '../draftFlags'
import { DRAFT_STATUS_LABEL, aiDraftFailure, draftBadgeClass, draftIsRunning, draftLoadError } from '../lib/aiDraftLabels'
import { useDraftPolling } from '../lib/useDraftPolling'
import { AiDraftDrawer } from './AiDraftDetailPage'
import { aiDraftSchema, AI_DRAFT_STATUSES, type AiDraft, type AiDraftStatus } from '../types'
import '../drafts.css'

const PAGE_SIZE = 20
const CREATED_AT = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

const nameOf = (draft: AiDraft) => draft.origin?.title ?? (draft.kind === 'SECTION_QUESTIONS' ? 'Câu hỏi cho phần của đề' : 'Câu hỏi AI')
const itemCountOf = (draft: AiDraft) => draft.itemCount ?? (Array.isArray(draft.result?.items) ? draft.result.items.length : 0)

function DraftList() {
  const query = useDebouncedAdminSearch()
  const [params, setParams] = useSearchParams()
  const rawStatus = params.get('status')
  const status = rawStatus === 'ALL' ? undefined : AI_DRAFT_STATUSES.find((item) => item === rawStatus) ?? 'READY'
  const key = `question-drafts:${status ?? 'ALL'}:${query}`
  const resource = useCursorList(key, (cursor, signal) => searchContent('ai-drafts', aiDraftSchema, { q: query, kind: ['QUESTIONS', 'SECTION_QUESTIONS'], status }, cursor, signal, PAGE_SIZE).catch(draftLoadError))
  const drafts = resource.items
  const running = resource.status === 'success' && drafts.some((draft) => draftIsRunning(draft.status))
  useDraftPolling(running, resource.refresh)
  const [viewing, setViewing] = useState<AiDraft | null>(null)
  // The draft being reviewed sits in the address, so a refresh or a shared link reopens the same drawer.
  const opened = z.guid().safeParse(params.get('draft')).data
  function open(draftId: string | null) {
    setParams((previous) => { const next = new URLSearchParams(previous); if (draftId) next.set('draft', draftId); else next.delete('draft'); return next })
  }
  return <AdminPage title="Duyệt câu hỏi AI" actions={<button className="adm-btn" type="button" disabled={resource.status === 'loading'} onClick={resource.refresh}><RefreshCw size={16} aria-hidden="true" /> Tải lại</button>}>
    <div className="adm-filters">
      <label className="adm-field"><span>Trạng thái bản nháp</span><select className="adm-select" value={status ?? 'ALL'} onChange={(event) => setParams((previous) => { const next = new URLSearchParams(previous); next.set('status', event.target.value); return next })}><option value="READY">Chờ duyệt</option><option value="ALL">Tất cả trạng thái</option>{AI_DRAFT_STATUSES.filter((item) => item !== 'READY').map((item) => <option key={item} value={item}>{DRAFT_STATUS_LABEL[item]}</option>)}</select></label>
    </div>
    {resource.status === 'loading' && !drafts.length ? <AdminLoading label="Đang tải bản nháp…" /> : null}
    {resource.status === 'error' ? <AdminError message={resource.error!} onRetry={resource.reload} /> : null}
    {running ? <p className="adm-muted">Tự tải lại sau mỗi 5 giây khi còn yêu cầu đang chờ hoặc đang sinh.</p> : null}
    <InfiniteCount items={drafts.length} noun="bản nháp" total={resource.total} />
    {drafts.length || resource.status === 'success' ? <div className="adm-table-wrap">
      <table aria-label="Bản nháp câu hỏi" className="adm-table">
        <thead>
          <tr>
            <th className="adm-stt" scope="col">STT</th>
            <th scope="col">Nơi thêm câu hỏi</th>
            <th scope="col">Loại</th>
            <th scope="col">Số câu</th>
            <th scope="col">Tạo lúc</th>
            <th scope="col">Trạng thái</th>
            <th className="adm-col-actions" scope="col">Hành động</th>
          </tr>
        </thead>
        <tbody>
          {drafts.length ? drafts.map((draft, index) => {
            return <tr key={draft.id}>
              <td className="adm-stt">{index + 1}</td>
              <td>
                {nameOf(draft)}
                {draft.status === 'FAILED' ? <div className="adm-draft-failure">{aiDraftFailure(draft.errorCode)}</div> : null}
              </td>
              <td>{draft.kind === 'SECTION_QUESTIONS' ? 'Phần của đề' : 'Bài học'}</td>
              <td>{itemCountOf(draft)}</td>
              <td>{CREATED_AT.format(new Date(draft.createdAt))}</td>
              <td><span className={draftBadgeClass(draft.status)}>{DRAFT_STATUS_LABEL[draft.status as AiDraftStatus] ?? draft.status}</span></td>
              <td className="adm-col-actions">
                <AdminRowMenu label={`Hành động của bản nháp ${index + 1}`} items={[
                  { key: 'view', label: 'Xem chi tiết', ariaLabel: `Xem chi tiết bản nháp ${index + 1}`, icon: <Eye aria-hidden="true" size={16} />, onSelect: () => setViewing(draft) },
                  ...(draft.status === 'READY' ? [{ key: 'review', label: 'Duyệt', ariaLabel: `Duyệt bản nháp ${index + 1}`, icon: <ClipboardCheck aria-hidden="true" size={16} />, onSelect: () => open(draft.id) }] : []),
                ]} />
              </td>
            </tr>
          }) : <tr><td className="adm-muted" colSpan={7}>Chưa có bản nháp nào.</td></tr>}
        </tbody>
      </table>
    </div> : null}
    <InfiniteSentinel hasMore={resource.hasMore} itemCount={drafts.length} loadingMore={resource.loadingMore} moreError={resource.moreError} noun="bản nháp" onReachEnd={resource.loadMore} onRetry={resource.retryMore} resetKey={key} />
    {viewing ? <AiDraftViewModal draft={viewing} title={nameOf(viewing)} onClose={() => setViewing(null)} onReview={() => { setViewing(null); open(viewing.id) }} /> : null}
    {opened ? <AiDraftDrawer draftId={opened} onClose={() => { open(null); resource.refresh() }} /> : null}
  </AdminPage>
}

export function AiDraftsPage() { return QUESTION_DRAFTS_ENABLED ? <DraftList /> : <DraftUnavailable /> }
