import { useCallback, useMemo, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { AdminEmpty, AdminError, AdminLoading } from '@/features/admin/components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '@/features/admin/components/InfiniteSentinel'
import { useAdminResource } from '@/features/admin/lib/useAdminResource'
import { AdminPage } from '@/features/admin/pages/AdminPage'
import { sourceLabel, taskLabel } from '@/features/admin/examiner-review/lib/reviewLabels'
import { getExaminerSummary } from '../../dashboard/api/examinerDashboardApi'
import { useLiveReload } from '../../lib/useLiveReload'
import { listMyCompletedReviews, listMyOpenGradingJobs } from '../api/examinerGradingApi'
import { GradeAction, ReviewAction } from '../components/JobActions'
import { UNSUPPORTED_NOTE, canGradeHere, isDueSoon, statusBadge, timeOfDay } from '../lib/gradingLabels'
import {
  QUEUE_PAGE_SIZE, countByTab, deadlineText, jobCode, sourceKey, sourceOptions, viewCompleted, viewQueue,
  type QueueSort, type QueueTab,
} from '../lib/queueView'
import type { CompletedItem, GradingEntry } from '../types'
import '../../dashboard/examiner-dashboard.css'
import '../examiner-grading.css'

type Skill = 'WRITING' | 'SPEAKING'

/** The open jobs by state, and the ones the examiner already finished. */
type Tab = QueueTab | 'DONE'

/** The dashboard links to the tab it is talking about (?tab=queued, processing, due-soon, overdue, done); anything else opens the whole list. */
const TAB_LINKS: Record<string, Tab> = { done: 'DONE', queued: 'QUEUED', processing: 'PROCESSING', 'due-soon': 'DUE_SOON', overdue: 'OVERDUE' }
const tabFromLink = (value: string | null): Tab => TAB_LINKS[value ?? ''] ?? 'ALL'

const TABS: ReadonlyArray<{ key: Exclude<Tab, 'DONE'>; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'QUEUED', label: 'Chờ chấm' },
  { key: 'PROCESSING', label: 'Đang chấm' },
  { key: 'DUE_SOON', label: 'Sắp quá hạn' },
  { key: 'OVERDUE', label: 'Quá hạn' },
]

/** A job's type as the table names it: Writing by its task; a Speaking job has no task, only its skill. */
const jobKind = (skill: Skill, task: string | null | undefined) => (skill === 'SPEAKING' ? 'Speaking' : `Writing · ${taskLabel(task)}`)

function Row({ entry, skill }: { entry: GradingEntry; skill: Skill }) {
  const badge = statusBadge(entry)
  return (
    <tr>
      <td><strong>{jobCode(entry.id)}</strong></td>
      <td>{jobKind(skill, entry.task)}</td>
      <td>{skill === 'SPEAKING' ? 'Speaking' : 'Writing'}</td>
      <td><span className="adm-badge adm-badge--muted">{sourceLabel({ attemptType: entry.attemptType, source: entry.source, skill })}</span>
        {entry.systemSent && <span className="adm-badge adm-badge--muted">Hệ thống gửi</span>}</td>
      <td className={entry.overdue ? 'ex-overdue' : isDueSoon(entry) ? 'ex-due-soon' : undefined}>{deadlineText(entry)}</td>
      <td><span className={`adm-badge adm-badge--${badge.tone}`}>{badge.label}</span></td>
      <td><GradeAction entry={entry} /></td>
    </tr>
  )
}

function finishedText(iso: string | null | undefined) {
  const date = iso ? new Date(iso) : null
  return date && !Number.isNaN(date.getTime()) ? `${date.toLocaleDateString('vi-VN')} ${timeOfDay(iso!)}` : '—'
}

function DoneRow({ item, skill }: { item: CompletedItem; skill: Skill }) {
  return (
    <tr>
      <td><strong>{jobCode(item.jobId)}</strong></td>
      <td>{jobKind(skill, item.task)}</td>
      <td><span className="adm-badge adm-badge--muted">{sourceLabel({ attemptType: null, source: item.source, skill })}</span></td>
      <td><strong>{item.band.toFixed(1)}</strong></td>
      <td>{finishedText(item.completedAt)}</td>
      <td><span className="adm-badge adm-badge--ok">Đã chấm</span></td>
      <td>{skill === 'SPEAKING' ? <span className="adm-muted">—</span> : <ReviewAction jobId={item.jobId} />}</td>
    </tr>
  )
}

/**
 * The jobs of one skill (Writing or Speaking) learners chose this examiner for: a count of what is waiting, what is being graded, what is late and
 * how many were taken today, over a table the examiner can filter by state, source and code, and a tab of what they already
 * graded, to read again. The learner's name is not part of the data, so it cannot be shown.
 */
export function GradingQueuePage({ skill }: { skill: Skill }) {
  const name = skill === 'SPEAKING' ? 'Speaking' : 'Writing'
  const location = useLocation()
  const [params] = useSearchParams()
  const completed = (location.state as { completed?: boolean } | null)?.completed === true
  const [tab, setTab] = useState<Tab>(tabFromLink(params.get('tab')))
  const [source, setSource] = useState('')
  const [sort, setSort] = useState<QueueSort>('DUE_FIRST')
  const [search, setSearch] = useState('')
  // The list is loaded whole; rows are revealed a chunk at a time as the examiner scrolls to the end.
  const [visible, setVisible] = useState(QUEUE_PAGE_SIZE)
  const loadMore = useCallback(() => setVisible((count) => count + QUEUE_PAGE_SIZE), [])

  const summary = useAdminResource('grading-queue|summary', (signal) => getExaminerSummary(signal))
  const jobs = useAdminResource('grading-queue|jobs', (signal) => listMyOpenGradingJobs(signal))
  const done = useAdminResource('grading-queue|done', (signal) => listMyCompletedReviews(0, signal, 100))
  useLiveReload(() => { summary.refresh(); jobs.refresh(); done.refresh() })

  const writing = useMemo(() => (jobs.data?.entries ?? []).filter((entry) => entry.skill === skill), [jobs.data, skill])
  const finished = useMemo(() => (done.data?.content ?? []).filter((item) => item.skill === skill), [done.data, skill])
  const counts = countByTab(writing)
  const showingDone = tab === 'DONE'
  const sources = sourceOptions(showingDone ? finished.map((item) => item.source ?? '') : writing.map(sourceKey))
  const openRows = showingDone ? [] : viewQueue(writing, { tab, source, search, sort })
  const doneRows = showingDone ? viewCompleted(finished, { source, search }) : []
  const total = showingDone ? doneRows.length : openRows.length
  const shownDone = doneRows.slice(0, visible)
  const shownOpen = openRows.slice(0, visible)
  const list = showingDone ? done : jobs
  const hasAny = showingDone ? finished.length > 0 : writing.length > 0
  const limit = summary.data?.dailyLimit ?? null

  const refilter = (apply: () => void) => { apply(); setVisible(QUEUE_PAGE_SIZE) }

  return (
    <AdminPage
      subtitle={skill === 'SPEAKING'
        ? 'Nghe bài nói của học viên và chấm theo 4 tiêu chí. Chỉ gồm các bài học viên đã chọn bạn; bạn không thấy tên học viên.'
        : 'Chỉ gồm các bài học viên đã chọn bạn chấm. Không có hàng đợi chung; bạn không thấy tên học viên.'}
      title={skill === 'SPEAKING' ? 'Chấm Speaking' : 'Hàng đợi chấm bài'}>
      <div className="adm-eg-workspace-list">
        {completed ? <p className="adm-alert" role="status">Đã hoàn tất chấm bài. Bài vừa chấm nằm ở tab "Đã chấm", bạn có thể xem lại bất cứ lúc nào.</p> : null}

        {/* The tabs below already count what waits and what is being graded; only what they cannot show is said here. */}
        {summary.status === 'success' && summary.data ? (
          <p aria-label="Số liệu hàng đợi" className="ex-queue-strip" role="status">
            <span>Hôm nay đã nhận <strong>{limit ? `${summary.data.receivedToday} / ${limit}` : summary.data.receivedToday}</strong> bài{limit ? ' (tối đa mỗi ngày)' : ''}</span>
            {summary.data.overdue > 0 ? <span className="ex-queue-strip__late">{summary.data.overdue} bài quá hạn 48 giờ, hãy chấm sớm</span> : null}
          </p>
        ) : null}        {summary.status === 'error'
          ? <p className="adm-muted">Không tải được số liệu. <button className="adm-btn adm-btn--small" onClick={summary.reload} type="button">Thử lại</button></p>
          : null}

        <div className="adm-eg-toolbar">
          <div aria-label="Chọn danh sách" className="adm-eg-actions" role="group">
            {TABS.map(({ key, label }) => (
              <button aria-pressed={tab === key} className="adm-btn" key={key} onClick={() => refilter(() => { setTab(key); setSource('') })} type="button">
                {label} ({counts[key]})
              </button>
            ))}
            <button aria-pressed={showingDone} className="adm-btn" onClick={() => refilter(() => { setTab('DONE'); setSource('') })} type="button">
              Đã chấm ({finished.length})
            </button>
          </div>
          <div className="adm-eg-actions">
            <label className="adm-eg-filter">
              <span className="adm-eg-filter__label">Nguồn</span>
              <select className="adm-select" onChange={(event) => refilter(() => setSource(event.target.value))} value={source}>
                <option value="">Tất cả</option>
                {sources.map((key) => <option key={key} value={key}>{sourceLabel({ attemptType: key, source: key, skill })}</option>)}
              </select>
            </label>
            {showingDone ? null : (
              <label className="adm-eg-filter">
                <span className="adm-eg-filter__label">Hạn chấm</span>
                <select className="adm-select" onChange={(event) => refilter(() => setSort(event.target.value as QueueSort))} value={sort}>
                  <option value="DUE_FIRST">Gần nhất</option>
                  <option value="DUE_LAST">Xa nhất</option>
                </select>
              </label>
            )}
            <label className="adm-eg-filter adm-eg-search">
              <Search aria-hidden="true" size={16} />
              <input aria-label="Tìm theo mã bài" className="adm-input" onChange={(event) => refilter(() => setSearch(event.target.value))} placeholder="Mã bài" value={search} />
            </label>
          </div>
        </div>

        {list.status === 'loading' ? <AdminLoading /> : null}
        {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
        {list.status === 'success' && total === 0
          ? <AdminEmpty title={!hasAny
            ? (showingDone ? `Bạn chưa chấm bài ${name} nào` : `Chưa có bài ${name} nào chờ bạn chấm`)
            : 'Không có bài nào khớp bộ lọc'}>
            {!hasAny
              ? (showingDone ? 'Bài bạn chấm xong sẽ nằm ở đây để xem lại.' : 'Khi học viên chọn bạn chấm bài, bài sẽ xuất hiện ở đây.')
              : 'Đổi tab, nguồn hoặc mã bài để xem các bài khác.'}
          </AdminEmpty>
          : null}
        {list.status === 'success' && total > 0 ? (
          <>
            <InfiniteCount items={Math.min(visible, total)} noun="bài" total={total} />
            <div className="adm-table-wrap">
              <table className="adm-table">
                {showingDone
                  ? <thead><tr><th>Mã bài</th><th>Bài</th><th>Nguồn</th><th>Band đã chấm</th><th>Chấm lúc</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
                  : <thead><tr><th>Mã bài</th><th>Bài</th><th>Kỹ năng</th><th>Nguồn</th><th>Hạn chấm</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>}
                <tbody>
                  {showingDone
                    ? shownDone.map((item) => <DoneRow item={item} key={item.jobId} skill={skill} />)
                    : shownOpen.map((entry) => <Row entry={entry} key={entry.id} skill={skill} />)}
                </tbody>
              </table>
            </div>
            <InfiniteSentinel
              hasMore={visible < total}
              itemCount={Math.min(visible, total)}
              loadingMore={false}
              moreError={null}
              noun="bài"
              onReachEnd={loadMore}
              onRetry={loadMore}
              resetKey={`${tab}|${source}|${sort}|${search}`} />
            {!showingDone && shownOpen.some((entry) => !canGradeHere(entry)) ? <p className="adm-muted">{UNSUPPORTED_NOTE}</p> : null}
          </>
        ) : null}
        {!showingDone && jobs.status === 'success' && jobs.data?.truncated
          ? <p className="adm-muted">Chỉ hiện 100 bài đầu của mỗi danh sách (chờ chấm, đang chấm).</p>
          : null}

        <p className="adm-muted adm-eg-note">
          Bài vào hàng đợi khi học viên chọn bạn. Hạn chấm là 48 giờ kể từ lúc được chọn; quá hạn, học viên được báo và có thể chuyển bài cho
          giám khảo khác (tối đa 2 lần), bài đó sẽ rời hàng đợi của bạn.
          {limit ? ` Mỗi ngày bạn nhận tối đa ${limit} bài mới, Writing và Speaking cộng lại; đủ ${limit} bài thì học viên không chọn được bạn nữa đến hết ngày.` : ''}
        </p>
      </div>
    </AdminPage>
  )
}

export const WritingQueuePage = () => <GradingQueuePage skill="WRITING" />
export const SpeakingQueuePage = () => <GradingQueuePage skill="SPEAKING" />
