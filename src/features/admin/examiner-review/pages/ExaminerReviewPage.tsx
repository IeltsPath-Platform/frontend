import { useDebouncedAdminSearch } from '../../adminSearch'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { adminErrorMessage } from '../../lib/adminErrors'
import { useCursorList } from '../../lib/useCursorList'
import { AdminPage } from '../../pages/AdminPage'
import { claimReview, searchExaminerQuality, searchReviews } from '../api/examinerReviewApi'
import { QUALITY_NOTE, percentText, shortId, sourceLabel, taskLabel, waitText } from '../lib/reviewLabels'
import type { ExaminerQuality, QueueEntry } from '../types'
import '../examiner-review.css'
import { useAdminError } from '../../lib/useAdminError'

type Tab = 'queue' | 'mine' | 'quality'
const TAB_LABEL: Record<Tab, string> = { queue: 'Bài chờ chấm lại', mine: 'Bài tôi đang chấm', quality: 'Chất lượng giám khảo' }

function QueueTable({ entries, action, onEnd, hasMore, loadingMore, moreError, retry, resetKey }: { entries: QueueEntry[]; action: (entry: QueueEntry) => ReactNode; onEnd: () => void; hasMore: boolean; loadingMore: boolean; moreError: string | null; retry: () => void; resetKey: string }) {
  return (
    <div className="adm-table-wrap">
      <table className="adm-table">
        <thead><tr><th className="adm-stt" scope="col">STT</th><th>Mã bài</th><th>Task</th><th>Nguồn bài</th><th>Thời gian chờ</th><th /></tr></thead>
        <tbody>
          {entries.map((entry, index) => (
            <tr key={entry.id}>
              <td className="adm-stt">{index + 1}</td>
              <td><code>{entry.id}</code></td>
              <td>{taskLabel(entry.task)}</td>
              <td>{sourceLabel(entry)}</td>
              <td>{waitText(entry.waitSeconds)}{entry.overdue ? <> <span className="adm-badge adm-badge--danger">Quá 48 giờ</span></> : null}</td>
              <td>{action(entry)}</td>
            </tr>
          ))}
          <tr><td colSpan={6}><InfiniteSentinel as="div" hasMore={hasMore} itemCount={entries.length} loadingMore={loadingMore} moreError={moreError} noun="bài" onReachEnd={onEnd} onRetry={retry} resetKey={resetKey} /></td></tr>
        </tbody>
      </table>
    </div>
  )
}

const qualityId = (row: ExaminerQuality) => row.examinerId

function Quality() {
  const query = useDebouncedAdminSearch()
  const [sort, setSort] = useState('DIFFERENCE_DESC')
  const key = `examiner-quality:${query}:${sort}`
  const quality = useCursorList(key, (cursor, signal) => searchExaminerQuality(query, sort, cursor, signal), { getId: qualityId })
  const rows = quality.items
  return (
    <>
      <label className="adm-field"><span>Sắp xếp</span><select className="adm-select" value={sort} onChange={(event) => setSort(event.target.value)}>
        <option value="DIFFERENCE_DESC">Lệch trung bình nhiều nhất</option><option value="COUNT_DESC">Số bài nhiều nhất</option>
        <option value="RATE_DESC">Tỷ lệ lệch nhiều nhất</option><option value="NAME_ASC">Tên giám khảo</option>
      </select></label>
      {quality.status === 'loading' ? <AdminLoading /> : null}
      {quality.status === 'error' ? <AdminError message={quality.error!} onRetry={quality.reload} /> : null}
      {quality.status === 'success' && rows.length === 0 ? <AdminEmpty title={query ? 'Không có giám khảo khớp từ khóa' : 'Chưa có bài nào được chấm lại'} /> : null}
      <p className="adm-muted">{QUALITY_NOTE}</p>
      <InfiniteCount items={rows.length} noun="giám khảo" total={quality.total} />
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th className="adm-stt" scope="col">STT</th><th>Giám khảo</th><th>Số bài đã chấm lại</th><th>Lệch trung bình (band)</th><th>Bài lệch hơn 1 band</th></tr></thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.examinerId}>
                <td className="adm-stt">{index + 1}</td>
                <td>{row.examinerName || shortId(row.examinerId)}</td>
                <td>{row.reviewedEssays}</td>
                <td>{row.averageAbsoluteBandDifference.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}</td>
                <td>{percentText(row.overOneBandRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <InfiniteSentinel hasMore={quality.hasMore} itemCount={rows.length} loadingMore={quality.loadingMore} moreError={quality.moreError} noun="giám khảo" onReachEnd={quality.loadMore} onRetry={quality.retryMore} resetKey={key} />
    </>
  )
}

function Queue({ mine }: { mine: boolean }) {
  const query = useDebouncedAdminSearch()
  const [busy, setBusy] = useState<string | null>(null)
  const [, setError] = useAdminError()
  const navigate = useNavigate()
  const [task, setTask] = useState('')
  const [source, setSource] = useState('')
  const [deadline, setDeadline] = useState('')
  const key = `examiner-review:${mine ? 'mine' : 'queue'}:${query}:${task}:${source}:${deadline}`
  const list = useCursorList(key, (cursor, signal) => searchReviews(mine, { q: query, task, source, deadline }, cursor, signal))

  async function claim(entry: QueueEntry) {
    if (busy) return
    setBusy(entry.id)
    setError(null)
    try {
      await claimReview(entry.id)
      navigate(`/content-author/examiner-review/${entry.id}`)
    } catch (reason) {
      setError(adminErrorMessage(reason))
      setBusy(null)
    }
  }

  const entries = list.items
  return (
    <>
      <div className="adm-filters">
        <label className="adm-field"><span>Task</span><select className="adm-select" value={task} onChange={(event) => setTask(event.target.value)}>
          <option value="">Tất cả</option><option value="TASK_1">Task 1</option><option value="TASK_2">Task 2</option><option value="SHORT">Bài ngắn</option>
        </select></label>
        <label className="adm-field"><span>Nguồn</span><select className="adm-select" value={source} onChange={(event) => setSource(event.target.value)}>
          <option value="">Tất cả</option>{['LESSON', 'PRACTICE', 'TEST', 'MOCK', 'PLACEMENT', 'TOPIC_GATE', 'COURSE_GATE', 'OFFICIAL_PRACTICE'].map((value) => <option key={value} value={value}>{sourceLabel({ attemptType: null, source: value })}</option>)}
        </select></label>
        <label className="adm-field"><span>Hạn chấm</span><select className="adm-select" value={deadline} onChange={(event) => setDeadline(event.target.value)}>
          <option value="">Tất cả</option><option value="DUE_SOON">Sắp quá hạn</option><option value="OVERDUE">Quá hạn</option><option value="ON_TIME">Còn hạn</option>
        </select></label>
      </div>
      {list.status === 'loading' ? <AdminLoading /> : null}
      {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
      {list.status === 'success' && entries.length === 0 ? <AdminEmpty title={query ? 'Không có bài khớp từ khóa' : mine ? 'Bạn chưa nhận bài nào' : 'Chưa có bài chờ chấm lại'} /> : entries.length > 0 ? <>
        <InfiniteCount items={entries.length} noun="bài" total={list.total} />
        <QueueTable
          entries={entries}
          hasMore={list.hasMore}
          loadingMore={list.loadingMore}
          moreError={list.moreError}
          onEnd={list.loadMore}
          retry={list.retryMore}
          resetKey={key}
          action={(entry) => mine
            ? <Link className="adm-btn" to={`/content-author/examiner-review/${entry.id}`}>Chấm tiếp</Link>
            : <button className="adm-btn adm-btn--primary" type="button" disabled={busy !== null} onClick={() => void claim(entry)}>Nhận</button>}
        />
      </> : null}
    </>
  )
}

export function ExaminerReviewPage() {
  const [tab, setTab] = useState<Tab>('queue')
  return (
    <AdminPage title="Đánh giá giám khảo" subtitle="Chấm lại mù một số bài Writing đã được giám khảo chấm để biết ai đang lệch.">
      <div className="adm-er-workspace">
        <div className="adm-er-actions" role="group" aria-label="Chọn danh sách">
          {(Object.keys(TAB_LABEL) as Tab[]).map((key) => (
            <button className="adm-btn" key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{TAB_LABEL[key]}</button>
          ))}
        </div>
        {tab === 'quality' ? <Quality /> : <Queue key={tab} mine={tab === 'mine'} />}
      </div>
    </AdminPage>
  )
}
