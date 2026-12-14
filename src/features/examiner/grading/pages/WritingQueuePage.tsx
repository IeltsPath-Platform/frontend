import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { useCursorList } from '@/features/admin/lib/useCursorList'
import { AdminEmpty, AdminError, AdminLoading } from '@/features/admin/components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '@/features/admin/components/InfiniteSentinel'
import { useAdminResource } from '@/features/admin/lib/useAdminResource'
import { AdminPage } from '@/features/admin/pages/AdminPage'
import { sourceLabel, taskLabel } from '@/features/admin/examiner-review/lib/reviewLabels'
import { getExaminerSummary } from '../../dashboard/api/examinerDashboardApi'
import { useLiveReload } from '../../lib/useLiveReload'
import { searchCompletedReviews, searchGradingJobs } from '../api/examinerGradingApi'
import { GradeAction, ReviewAction } from '../components/JobActions'
import { UNSUPPORTED_NOTE, canGradeHere, isDueSoon, statusBadge, timeOfDay } from '../lib/gradingLabels'
import {
  deadlineText, jobCode,
  type QueueSort, type QueueTab,
} from '../lib/queueView'
import type { CompletedItem, GradingEntry } from '../types'
import '../../dashboard/examiner-dashboard.css'
import '../examiner-grading.css'

function dateBoundary(day: string, end = false): string | undefined {
  if (!day) return undefined
  const date = new Date(`${day}T00:00:00`)
  if (end) date.setDate(date.getDate() + 1)
  return date.toISOString()
}

const completedId = (item: CompletedItem) => item.jobId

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
  const [params] = useSearchParams()
  const [tab, setTab] = useState<Tab>(tabFromLink(params.get('tab')))
  const [source, setSource] = useState('')
  const [fromDay, setFromDay] = useState('')
  const [toDay, setToDay] = useState('')
  const [sort, setSort] = useState<QueueSort>('DUE_FIRST')
  const search = useDebouncedAdminSearch()
  const filterKey = `${skill}|${tab}|${source}|${sort}|${search}`
  const [badges, setBadges] = useState<{ key: string; counts: Record<string, number> } | null>(null)
  const summary = useAdminResource('grading-queue|summary', (signal) => getExaminerSummary(signal))
  const jobs = useCursorList(`grading-queue|jobs|${filterKey}`, async (cursor, signal) => {
    const result = await searchGradingJobs({ q: search, skill, source, sort,
      workState: tab === 'QUEUED' || tab === 'PROCESSING' ? tab : '',
      deadline: tab === 'DUE_SOON' || tab === 'OVERDUE' ? tab : '',
    }, cursor, signal)
    if (cursor === null && !signal.aborted) setBadges({ key: filterKey, counts: result.counts })
    return result
  })
  const doneKey = JSON.stringify(['grading-queue', 'done', skill, source, search, fromDay, toDay])
  const done = useCursorList(doneKey, (cursor, signal) =>
    searchCompletedReviews({ q: search, skill, source, from: dateBoundary(fromDay), to: dateBoundary(toDay, true) }, cursor, signal), { getId: completedId })
  useLiveReload(() => { summary.refresh(); jobs.refresh(); done.refresh() })
  const counts = jobs.status === 'success' && badges?.key === filterKey ? badges.counts : {}
  const showingDone = tab === 'DONE'
  const sources = ['LESSON', 'PRACTICE', 'TEST', 'MOCK', 'PLACEMENT', 'OFFICIAL_PRACTICE', 'TOPIC_GATE', 'COURSE_GATE']
  const shownOpen = jobs.items
  const shownDone = done.items
  const list = showingDone ? done : jobs
  const total = list.items.length
  const hasAny = total > 0
  const limit = summary.data?.dailyLimit ?? null
  const refilter = (apply: () => void) => apply()

  return (
    <AdminPage
      subtitle={skill === 'SPEAKING'
        ? 'Nghe bài nói của học viên và chấm theo 4 tiêu chí. Gồm các bài học viên đã chọn bạn và các bài hệ thống gửi khi AI chấm lỗi; bạn không thấy tên học viên.'
        : 'Gồm các bài học viên đã chọn bạn chấm và các bài hệ thống gửi khi AI chấm lỗi (nhãn "Hệ thống gửi"); bạn không thấy tên học viên.'}
      title={skill === 'SPEAKING' ? 'Chấm Speaking' : 'Hàng đợi chấm bài'}>
      <div className="adm-eg-workspace-list">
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
                {label} ({counts[key] ?? '—'})
              </button>
            ))}
            <button aria-pressed={showingDone} className="adm-btn" onClick={() => refilter(() => { setTab('DONE'); setSource('') })} type="button">
              Đã chấm ({done.total ?? '—'})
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
            {showingDone ? <>
              <label className="adm-eg-filter"><span className="adm-eg-filter__label">Từ ngày hoàn tất</span>
                <input className="adm-input" type="date" value={fromDay} onChange={(event) => setFromDay(event.target.value)} /></label>
              <label className="adm-eg-filter"><span className="adm-eg-filter__label">Đến ngày hoàn tất</span>
                <input className="adm-input" type="date" value={toDay} min={fromDay || undefined} onChange={(event) => setToDay(event.target.value)} /></label>
            </> : (
              <label className="adm-eg-filter">
                <span className="adm-eg-filter__label">Hạn chấm</span>
                <select className="adm-select" onChange={(event) => refilter(() => setSort(event.target.value as QueueSort))} value={sort}>
                  <option value="DUE_FIRST">Gần nhất</option>
                  <option value="DUE_LAST">Xa nhất</option>
                </select>
              </label>
            )}
          </div>
        </div>

        {list.status === 'loading' ? <AdminLoading /> : null}
        {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
        {list.status === 'success' && total === 0 && !list.hasMore
          ? <AdminEmpty title={search ? 'Không có bài nào khớp từ khóa' : !hasAny
            ? (showingDone ? `Bạn chưa chấm bài ${name} nào` : `Chưa có bài ${name} nào chờ bạn chấm`)
            : 'Không có bài nào khớp bộ lọc'}>
            {!hasAny && !search
              ? (showingDone ? 'Bài bạn chấm xong sẽ nằm ở đây để xem lại.' : 'Khi học viên chọn bạn chấm bài, hoặc hệ thống gửi bài vì AI chấm lỗi, bài sẽ xuất hiện ở đây.')
              : 'Đổi tab, nguồn hoặc mã bài để xem các bài khác.'}
          </AdminEmpty>
          : null}
        {list.status === 'success' && total > 0 ? (
          <>
            <InfiniteCount items={total} noun="bài" total={list.total} />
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
            {!showingDone && shownOpen.some((entry) => !canGradeHere(entry)) ? <p className="adm-muted">{UNSUPPORTED_NOTE}</p> : null}
          </>
        ) : null}
        <InfiniteSentinel
              hasMore={list.hasMore}
              itemCount={total}
              loadingMore={list.loadingMore}
              moreError={list.moreError}
              noun="bài"
              onReachEnd={list.loadMore}
              onRetry={list.retryMore}
              resetKey={showingDone ? doneKey : filterKey} />

        <p className="adm-muted adm-eg-note">
          Bài vào hàng đợi khi học viên chọn bạn, hoặc khi hệ thống gửi vì AI chấm lỗi (bài này ai cũng nhận được, ai mở chấm trước thì giữ bài). Hạn chấm là 48 giờ kể từ lúc được chọn; quá hạn, học viên được báo và có thể chuyển bài cho
          giám khảo khác (tối đa 2 lần), bài đó sẽ rời hàng đợi của bạn.
          {limit ? ` Mỗi ngày bạn nhận tối đa ${limit} bài mới, Writing và Speaking cộng lại; đủ ${limit} bài thì học viên không chọn được bạn nữa đến hết ngày.` : ''}
        </p>
      </div>
    </AdminPage>
  )
}

export const WritingQueuePage = () => <GradingQueuePage skill="WRITING" />
export const SpeakingQueuePage = () => <GradingQueuePage skill="SPEAKING" />
