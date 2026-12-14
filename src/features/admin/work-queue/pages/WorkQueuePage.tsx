import { useDebouncedAdminSearch } from '../../adminSearch'
import { useState } from 'react'
import { Eye, Hand, Undo2 } from 'lucide-react'
import { AdminRowMenu, type RowMenuItem } from '../../components/AdminRowMenu'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import { adminErrorMessage } from '../../lib/adminErrors'
import { useAdminError } from '../../lib/useAdminError'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { useCursorList } from '../../lib/useCursorList'
import { AdminPage } from '../../pages/AdminPage'
import { searchWorkItems, updateWorkItem } from '../api/workQueueApi'
import { AiResultReportModal } from '../components/AiResultReportModal'
import { KIND_HELP, KIND_LABEL, deadlineTag, doneLabel, detailText, statusLabel, subjectText } from '../lib/workQueueLabels'
import { WORK_KINDS_BY_QUEUE, type WorkItem, type WorkKind, type WorkQueueName, type WorkUpdate } from '../types'
import '../work-queue.css'

type StatusFilter = 'ACTIVE' | 'DONE' | 'ALL'

const KIND_TONE: Record<WorkKind, string> = {
  AI_RESULT_REPORT: 'adm-badge--warn',
}

const STATUS_TONE: Record<WorkItem['status'], string> = {
  OPEN: '',
  IN_PROGRESS: 'adm-badge--ok',
  DONE: 'adm-badge--muted',
}

function WorkRow({ item, number, busy, onUpdate, onReview }: {
  item: WorkItem
  number: number
  busy: boolean
  onUpdate: (change: WorkUpdate) => void
  onReview: () => void
}) {
  const kind = item.kind as WorkKind
  const subject = subjectText(item)
  // A report is finished by deciding it, which also finishes its item, so it has no "Xong" of its own.
  const actions: RowMenuItem[] = [
    ...(item.kind === 'AI_RESULT_REPORT' && item.subjectRef ? [{ key: 'review', label: 'Xem báo cáo', icon: <Eye aria-hidden="true" size={16} />, onSelect: onReview }] : []),
    ...(item.status === 'OPEN' ? [{ key: 'take', label: 'Nhận', icon: <Hand aria-hidden="true" size={16} />, disabled: busy, onSelect: () => onUpdate({ status: 'IN_PROGRESS' }) }] : []),
    ...(item.status === 'IN_PROGRESS' ? [{ key: 'return', label: 'Trả lại', icon: <Undo2 aria-hidden="true" size={16} />, disabled: busy, onSelect: () => onUpdate({ status: 'OPEN' }) }] : []),
  ]
  const outcome = [item.action, item.result, item.note].filter(Boolean).join(' · ')
  const deadline = deadlineTag(item)
  return (
    <tr>
      <td className="adm-stt">{number}</td>
      <td><span className={`adm-badge ${KIND_TONE[kind] ?? ''}`} title={KIND_HELP[kind]}>{KIND_LABEL[kind] ?? item.kind}</span></td>
      <td>
        {subject}
        <div className="adm-muted"><code>{item.subjectRef ?? item.id}</code></div>
        {item.status === 'DONE' && outcome ? <small className="adm-muted wq-outcome">{outcome}</small> : null}
      </td>
      <td className="adm-muted">{detailText(item)}</td>
      <td>
        <span className={`adm-badge ${STATUS_TONE[item.status]}`}>{statusLabel(item)}</span>
        {deadline ? <span className={`adm-badge ${deadline.tone} wq-deadline`}>{deadline.label}</span> : null}
      </td>
      <td className="adm-muted">{item.createdAt ? new Date(item.createdAt).toLocaleString('vi-VN') : '—'}</td>
      <td className="adm-col-actions">
        {actions.length ? <AdminRowMenu items={actions} label={`Hành động cho ${subject}`} /> : null}
      </td>
    </tr>
  )
}

/** The work of the examiners: the reports learners filed against an AI result, which they decide from here. */
export function WorkQueuePage({ queue = 'EXAMINER' }: { queue?: WorkQueueName }) {
  const query = useDebouncedAdminSearch()
  const kinds = WORK_KINDS_BY_QUEUE[queue]
  const [kind, setKind] = useState<WorkKind | ''>('')
  const [status, setStatus] = useState<StatusFilter>('ACTIVE')
  const [busy, setBusy] = useState(false)
  const [reviewing, setReviewing] = useState<WorkItem | null>(null)
  const [, setError] = useAdminError()
  // A queue with one kind needs no kind filter: it always asks for that kind.
  const kindFilter = kind || (kinds.length === 1 ? kinds[0] : undefined)
  const filterKey = `work-queue:${queue}:${kindFilter ?? ''}:${status}:${query}`
  const items = useCursorList(filterKey, (cursor, signal) =>
    searchWorkItems({ queue, kind: kindFilter, status: status === 'ALL' ? undefined : status, q: query }, cursor, signal))

  /** Returns whether the change was saved, so a form can stay open when it was not. */
  async function update(id: string, change: WorkUpdate): Promise<boolean> {
    if (busy) return false
    setBusy(true)
    setError(null)
    try {
      await updateWorkItem(id, change)
      items.refresh()
      return true
    } catch (reason) {
      setError(adminErrorMessage(reason))
      return false
    } finally {
      setBusy(false)
    }
  }

  const shown = items.items
  return (
    <AdminPage plain title="Việc cần làm">
      <section aria-label="Bộ lọc" className="adm-block">
        <div className="adm-filters">
          {kinds.length > 1 ? (
            <label className="adm-field"><span>Loại việc</span>
              <select className="adm-select" value={kind} onChange={(event) => setKind(event.target.value as WorkKind | '')}>
                <option value="">Tất cả loại</option>
                {kinds.map((value) => <option key={value} value={value}>{KIND_LABEL[value]}</option>)}
              </select>
            </label>
          ) : null}
          <label className="adm-field"><span>Trạng thái</span>
            <select className="adm-select" value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)}>
              <option value="ACTIVE">Đang mở và đang làm</option>
              <option value="DONE">{doneLabel(kindFilter ?? '')}</option>
              <option value="ALL">Tất cả</option>
            </select>
          </label>
        </div>
      </section>

      <section aria-label="Danh sách việc" className="adm-block">
        <header className="adm-wq-head">
          <h2>Việc</h2>
          {items.status === 'success' ? <span className="adm-badge">{items.total ?? shown.length}</span> : null}
        </header>
        {items.status === 'loading' ? <AdminLoading /> : null}
        {items.status === 'error' ? <AdminError message={items.error!} onRetry={items.reload} /> : null}
        {items.status === 'success' && shown.length === 0 ? <AdminEmpty title="Không có việc nào phù hợp" /> : null}
        {items.status === 'success' && shown.length > 0 ? (
          <>
          <InfiniteCount items={shown.length} total={items.total} noun="việc" />
          <div className="adm-table-wrap">
            <table aria-label="Danh sách việc cần làm" className="adm-table">
              <thead>
                <tr>
                  <th className="adm-stt" scope="col">STT</th>
                  <th scope="col">Loại việc</th>
                  <th scope="col">Đối tượng</th>
                  <th scope="col">Số liệu</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Tạo lúc</th>
                  <th className="adm-col-actions" scope="col">Hành động</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((item, index) => (
                  <WorkRow
                    busy={busy}
                    item={item}
                    key={item.id}
                    number={index + 1}
                    onReview={() => setReviewing(item)}
                    onUpdate={(change) => void update(item.id, change)}
                  />
                ))}
                <InfiniteSentinel as="tr" colSpan={7} hasMore={items.hasMore} itemCount={shown.length} loadingMore={items.loadingMore} moreError={items.moreError} noun="việc" onReachEnd={items.loadMore} onRetry={items.retryMore} resetKey={filterKey} />
              </tbody>
            </table>
          </div>
          </>
        ) : null}
      </section>

      {reviewing?.subjectRef ? (
        <AiResultReportModal onClose={() => setReviewing(null)} onResolved={items.refresh} reportId={reviewing.subjectRef} />
      ) : null}
    </AdminPage>
  )
}
