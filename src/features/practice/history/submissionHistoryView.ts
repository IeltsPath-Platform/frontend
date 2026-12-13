import { lessonPracticePath } from '@/features/learning-path/lib/lessonPractice'
import { freePracticePath, type FreePracticeNavigationState } from '@/features/learning-path/lib/routes'
import { dateText, taskText } from '../writing/examinerReviewsView'
import type { ReadingHistoryItem } from '../reading/readingPracticeApi'
import type { PlacementHistoryItem, SubmissionHistoryItem } from './submissionHistoryApi'
import { placementPoolLabel } from '@/features/learning-path/placement/placementPools'

/** How a line of the history looks: `done` is a result, `wait` something still being graded, `late` a result that did not pass. */
export type HistoryTone = 'done' | 'wait' | 'late'

export interface HistoryRow {
  key: string
  tone: HistoryTone
  /** The square at the start of the line: a band or a score; null shows the icon of where the line stands. */
  mark: { label: string; value: string } | null
  meta: string
  title: string
  facts: string[]
  status: string
  /** Where the line opens; null when the record has nothing to open. */
  href: string | null
  openLabel: string
  /** What the opened page needs to name itself and lead back here; only some pages take it. */
  state?: FreePracticeNavigationState
}

/** Names the client looked up for the ids of a page; a name that could not be found is simply missing. */
export interface HistoryNames {
  topics: ReadonlyMap<string, string>
  courses: ReadonlyMap<string, string>
}

export const NO_NAMES: HistoryNames = { topics: new Map(), courses: new Map() }

const SKILL_TEXT: Record<string, string> = { READING: 'Reading', LISTENING: 'Listening', WRITING: 'Writing', SPEAKING: 'Speaking' }
export const skillText = (skill: string | null | undefined) => SKILL_TEXT[skill ?? ''] ?? 'Bài làm'

const bandMark = (band: number | null | undefined) => (band == null ? null : { label: 'Band', value: band.toFixed(1) })
const percentMark = (percent: number | null | undefined) => (percent == null ? null : { label: 'Điểm', value: `${Math.round(percent)}%` })

interface Status { text: string; tone: HistoryTone }

/** An essay: graded, or where it stands while it is not. */
function essayStatus(status: string | null | undefined): Status {
  switch (status) {
    case 'GRADED': return { text: 'Đã chấm', tone: 'done' }
    case 'CANCELLED': return { text: 'Đã hủy yêu cầu', tone: 'late' }
    case 'AWAITING_EXAMINER': return { text: 'Chờ giáo viên chấm', tone: 'wait' }
    case 'PAYMENT_PENDING': return { text: 'Đang hoàn tất', tone: 'wait' }
    default: return { text: 'Đang chấm', tone: 'wait' }
  }
}

function speakingStatus(status: string | null | undefined): Status {
  if (status === 'GRADED') return { text: 'Đã chấm', tone: 'done' }
  if (status === 'CANCELLED') return { text: 'Đã hủy yêu cầu', tone: 'late' }
  if (status === 'NEEDS_EXAMINER') return { text: 'Chưa chấm được', tone: 'late' }
  if (status === 'AWAITING_EXAMINER') return { text: 'Chờ giáo viên chấm', tone: 'wait' }
  return { text: 'Đang chấm', tone: 'wait' }
}

const essayPath = (id: string) => `/practice/writing/submissions/${id}/result`
const speakingPath = (id: string) => `/practice/speaking/submissions/${id}/result`

/** An essay line, for a lesson or for free practice; `where` is the words after the task, such as "Bài viết trong bài học". */
function essayRow(item: SubmissionHistoryItem, where: string): HistoryRow {
  const status = essayStatus(item.status)
  const revision = item.revisionNo != null && item.revisionNo > 1 ? [`Lần ${item.revisionNo}`] : []
  return {
    key: `${item.kind}:${item.id}`, tone: status.tone, mark: status.tone === 'done' ? bandMark(item.band) : null,
    meta: `${taskText(item.task)} · ${where}`, title: item.promptPreview || 'Bài viết của bạn',
    facts: [`Nộp ${dateText(item.submittedAt)}`, ...revision], status: status.text, href: essayPath(item.id),
    openLabel: status.tone === 'done' ? 'Xem nhận xét' : 'Xem bài',
  }
}

function speakingRow(item: SubmissionHistoryItem, where: string, title: string): HistoryRow {
  const status = speakingStatus(item.status)
  return {
    key: `${item.kind}:${item.id}`, tone: status.tone, mark: status.tone === 'done' ? bandMark(item.band) : null,
    meta: where, title, facts: [`Nộp ${dateText(item.submittedAt)}`], status: status.text, href: speakingPath(item.id),
    openLabel: status.tone === 'done' ? 'Xem nhận xét' : 'Xem bài',
  }
}

/** A test taken inside a course: topic test, course test or a practice test milestone. */
function testRow(item: SubmissionHistoryItem, meta: string, title: string, query: string): HistoryRow {
  return {
    key: `${item.kind}:${item.id}`, tone: item.awaitingExaminer ? 'wait' : 'done',
    mark: item.awaitingExaminer ? null : percentMark(item.percent), meta, title,
    facts: [`Nộp ${dateText(item.submittedAt)}`], status: item.awaitingExaminer ? 'Đang chờ giáo viên chấm' : 'Đã nộp',
    href: item.attemptId ? `/learn/tests/${item.attemptId}/result${query}` : null, openLabel: 'Xem kết quả',
  }
}

/** A lesson's line has no title of its own, so it is named by the topic of its lesson when that is known. */
function inTopic(item: SubmissionHistoryItem, names: HistoryNames, what: string, fallback: string): string {
  const topic = item.topicId ? names.topics.get(item.topicId) : undefined
  return topic ? `${what} trong chủ đề “${topic}”` : fallback
}

/** A line of the "Trong khóa học" tab. */
export function courseRow(item: SubmissionHistoryItem, names: HistoryNames = NO_NAMES): HistoryRow {
  switch (item.kind) {
    case 'PRACTICE': {
      const total = item.totalCount ?? 0
      const correct = item.correctCount ?? 0
      const passed = item.passed === true
      return {
        key: `${item.kind}:${item.id}`, tone: passed ? 'done' : 'late', mark: total > 0 ? percentMark((correct / total) * 100) : null,
        meta: `Practice · ${skillText(item.skill)}`, title: inTopic(item, names, 'Practice', 'Practice của bài học'),
        facts: [`Nộp ${dateText(item.submittedAt)}`, ...(total > 0 ? [`Đúng ${correct}/${total} câu`] : [])],
        status: passed ? 'Đạt' : 'Chưa đạt', href: item.lessonId ? lessonPracticePath(item.lessonId) : null, openLabel: 'Xem bài học',
      }
    }
    case 'WRITING': return essayRow(item, 'Bài viết trong bài học')
    // Named for what the learner did (a recording), so it is not mistaken for the Practice set of the same skill above.
    case 'SPEAKING': return speakingRow(item, 'Bài nói trong bài học', inTopic(item, names, 'Bài nói', 'Bài nói trong bài học'))
    case 'TOPIC_TEST':
      return testRow(item, 'Thi topic', (item.topicId && names.topics.get(item.topicId)) || 'Bài thi topic', item.topicId ? `?topic=${item.topicId}` : '')
    case 'COURSE_TEST':
      return testRow(item, 'Thi cuối khóa', (item.courseId && names.courses.get(item.courseId)) || 'Bài thi cuối khóa', item.courseId ? `?course=${item.courseId}` : '')
    case 'PRACTICE_TEST':
      return testRow(item, 'Practice test của khóa', (item.courseId && names.courses.get(item.courseId)) || 'Practice test của khóa',
        item.courseId ? `?course=${item.courseId}&practice=1` : '')
    default:
      return { key: `${item.kind}:${item.id}`, tone: 'done', mark: null, meta: 'Bài nộp', title: 'Bài nộp trong khóa học', facts: [`Nộp ${dateText(item.submittedAt)}`],
        status: 'Đã nộp', href: null, openLabel: 'Xem' }
  }
}

/**
 * How the examiner's work on an answer sent to a teacher stands, as Assessment knows it. Learning only keeps that the answer
 * was sent (it stays "waiting for a teacher"), so the line is completed with this: a graded one shows its band, a cancelled
 * request says so.
 */
export interface TeacherOutcome { state: 'DONE' | 'CANCELLED' | 'WAITING'; band: number | null }

function afterTeacher(item: SubmissionHistoryItem, teacher: TeacherOutcome | undefined): SubmissionHistoryItem {
  if (item.status !== 'AWAITING_EXAMINER' || !teacher) return item
  if (teacher.state === 'DONE') return { ...item, status: 'GRADED', band: teacher.band }
  if (teacher.state === 'CANCELLED') return { ...item, status: 'CANCELLED' }
  return item
}

/** A line of the free practice tab for Writing or Speaking; `teacher` is what is known of an answer a teacher grades. */
export function freeRow(source: SubmissionHistoryItem, teacher?: TeacherOutcome): HistoryRow {
  const item = afterTeacher(source, teacher)
  if (item.kind === 'SPEAKING') {
    const parts = item.partNos?.length ? ` · Part ${item.partNos.join(', ')}` : ''
    // Submissions made before Learning kept the test title have none.
    return speakingRow(item, `Luyện tập tự do · Speaking${parts}`, item.promptPreview || 'Bài Speaking')
  }
  return essayRow(item, 'Luyện tập tự do')
}

/** Where the tab of practised knowledge points lives, so the practice page can lead back to it. */
export const KNOWLEDGE_HISTORY_PATH = '/submission-history?tab=knowledge'

/** A line of the "Luyện theo kiến thức" tab: one free practice set on a knowledge point. */
export function knowledgeRow(item: SubmissionHistoryItem): HistoryRow {
  const total = item.totalCount ?? 0
  const correct = item.correctCount ?? 0
  const passed = item.passed === true
  const name = item.knowledgePointName?.trim() || 'Điểm kiến thức'
  const attemptId = item.attemptId ?? item.id
  return {
    key: `${item.kind}:${item.id}`, tone: passed ? 'done' : 'late', mark: total > 0 ? percentMark((correct / total) * 100) : null,
    meta: item.skill && SKILL_TEXT[item.skill] ? `Luyện theo kiến thức · ${SKILL_TEXT[item.skill]}` : 'Luyện theo kiến thức',
    title: name,
    facts: [`Nộp ${dateText(item.submittedAt)}`, ...(total > 0 ? [`Đúng ${correct}/${total} câu`] : [])],
    status: passed ? 'Đạt' : 'Chưa đạt', href: freePracticePath(attemptId), openLabel: 'Xem kết quả',
    state: { freePractice: { pointName: name, pointCode: item.knowledgePointCode ?? '', backTo: KNOWLEDGE_HISTORY_PATH, backLabel: 'Lịch sử nộp bài' } },
  }
}

/** Where the report of one past placement test opens. */
export const placementResultPath = (attemptId: string) => `/learn/placement/results/${attemptId}`

/** A line of the placement tab. A test still being graded has no report to open yet. */
export function placementRow(item: PlacementHistoryItem): HistoryRow {
  return {
    key: `PLACEMENT:${item.attemptId}`, tone: item.graded ? 'done' : 'wait', mark: bandMark(item.overallBand),
    meta: item.pool ? `Thi đầu vào · ${placementPoolLabel(item.pool)}` : 'Thi đầu vào',
    title: 'Bài kiểm tra đầu vào', facts: [`Nộp ${dateText(item.submittedAt)}`],
    status: !item.graded ? 'Đang chấm' : item.partial ? 'Chấm chưa đầy đủ' : 'Đã chấm',
    href: item.graded ? placementResultPath(item.attemptId) : null, openLabel: 'Xem báo cáo',
  }
}

/** A line of the mock exam tab. Its result page also shows the wait, so it opens before grading has finished. */
export function mockRow(item: PlacementHistoryItem): HistoryRow {
  return {
    key: `MOCK:${item.attemptId}`, tone: item.graded ? 'done' : 'wait', mark: bandMark(item.overallBand),
    meta: 'Thi thử IELTS', title: 'Bài thi thử IELTS', facts: [`Nộp ${dateText(item.submittedAt)}`],
    status: !item.graded ? 'Đang chấm' : item.partial ? 'Chấm chưa đầy đủ' : 'Đã chấm',
    href: `/mock-exams/attempts/${item.attemptId}/result`, openLabel: 'Xem kết quả',
  }
}

/** The key `historyTitleMap` files a title under, so a practice bank title can be found for a line. */
const titleKey = (item: ReadingHistoryItem) => `${item.scope}:${item.packageId}:${item.scope === 'PART' ? item.partNos[0] ?? '' : ''}`

/** A line of the free practice tab for Listening or Reading (a submitted attempt of the practice bank). */
export function practiceRow(item: ReadingHistoryItem, titles: ReadonlyMap<string, string>): HistoryRow {
  const partNo = item.scope === 'PART' ? item.partNos[0] ?? null : null
  const partWord = item.skill === 'READING' ? 'Passage' : 'Part'
  const skill = skillText(item.skill)
  const title = titles.get(titleKey(item)) ?? `Bài ${skill}${partNo ? ` · ${partWord} ${partNo}` : ''}`
  return {
    key: `ATTEMPT:${item.attemptId}`, tone: 'done', mark: percentMark(item.percent),
    meta: `${skill} · ${partNo ? `${partWord} ${partNo}` : 'Full test'}`, title,
    facts: [`Nộp ${dateText(item.submittedAt)}`], status: 'Đã nộp',
    href: `/practice/${item.skill.toLowerCase()}/attempts/${item.attemptId}/result`, openLabel: 'Xem kết quả',
  }
}
