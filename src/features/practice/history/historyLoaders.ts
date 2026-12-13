import { aiResultReportRow } from '@/features/ai-result-report/aiResultReportRow'
import { listMyAiResultReports } from '@/features/ai-result-report/aiResultReportApi'
import { learningApi } from '@/features/learning-path/api'
import { getPracticeHistory, searchReadingTests } from '../reading/readingPracticeApi'
import { historyTitleMap, historyTitleRequests } from '../lib/historyTitles'
import { HISTORY_PAGE_SIZE, listMockHistory, listPlacementHistory, listSubmissionHistory, type SubmissionHistoryItem } from './submissionHistoryApi'
import { listExaminerReviews, type ExaminerReviewItem } from '../writing/examinerReviewsApi'
import { joinReviews } from '../writing/examinerReviewsView'
import { getMyGradingJobs } from '../writing/gradingJobApi'
import {
  courseRow, freeRow, knowledgeRow, mockRow, placementRow, practiceRow, type HistoryNames, type HistoryRow, type TeacherOutcome,
} from './submissionHistoryView'

/** One page of lines and whether there is a next one. */
export interface HistoryPage {
  rows: HistoryRow[]
  hasNext: boolean
}

const ignoreFailure = <T>(fallback: T) => () => fallback

/**
 * The names of the topics and courses a page mentions, one call each and only when the page mentions one. A lesson is not
 * opened for its title: opening a lesson counts as studying it. A name that cannot be read is left out, and the line then
 * shows a plain label.
 */
export async function resolveHistoryNames(items: readonly SubmissionHistoryItem[]): Promise<HistoryNames> {
  const [topics, courses] = await Promise.all([
    items.some((item) => item.topicId) ? learningApi.listTopics().catch(ignoreFailure([])) : Promise.resolve([]),
    items.some((item) => item.courseId) ? learningApi.listCourses().catch(ignoreFailure([])) : Promise.resolve([]),
  ])
  return {
    topics: new Map(topics.map((topic) => [topic.id, topic.title] as const)),
    courses: new Map(courses.map((course) => [course.id, course.title] as const)),
  }
}

/**
 * Which of the learner's course submissions a list shows: everything, the Practice sets, the recordings and essays done inside a
 * lesson, or the tests.
 */
export type CourseGroup = 'ALL' | 'PRACTICE' | 'LESSON' | 'TEST'

const COURSE_GROUP_KINDS: Record<Exclude<CourseGroup, 'ALL'>, ReadonlySet<string>> = {
  PRACTICE: new Set(['PRACTICE']),
  LESSON: new Set(['SPEAKING', 'WRITING']),
  TEST: new Set(['TOPIC_TEST', 'COURSE_TEST', 'PRACTICE_TEST']),
}

/** More server pages than this are not read to fill one page of a filtered list; "Xem thêm" goes on from where it stopped. */
const MAX_READS_PER_PAGE = 6

/**
 * The loader of what the learner submitted inside a course, narrowed to one group. A narrowed list reads on through the server's
 * pages until it has a page of lines, and remembers where each of its pages ended, so "Xem thêm" continues from there.
 * Make one per group.
 */
export function createCourseLoader(group: CourseGroup): (page: number) => Promise<HistoryPage> {
  const kinds = group === 'ALL' ? null : COURSE_GROUP_KINDS[group]
  const starts: number[] = [0]
  return async (page) => {
    let serverPage = starts[page] ?? starts[starts.length - 1]
    const rows: HistoryRow[] = []
    let hasNext = true
    // The whole list is one server page per page; only a narrowed one may need several to fill a page.
    const maxReads = kinds ? MAX_READS_PER_PAGE : 1
    for (let reads = 0; reads < maxReads && hasNext && rows.length < HISTORY_PAGE_SIZE; reads++) {
      const result = await listSubmissionHistory('COURSE', null, serverPage)
      const items = kinds ? result.items.filter((item) => kinds.has(item.kind)) : result.items
      const names = await resolveHistoryNames(items)
      rows.push(...items.map((item) => courseRow(item, names)))
      hasNext = result.hasNext
      serverPage += 1
    }
    starts[page + 1] = serverPage
    return { rows, hasNext }
  }
}

/** Which of the learner's Writing or Speaking answers a list shows: all of them, the graded ones, or those not graded yet. */
export type HistoryFilter = 'ALL' | 'GRADED' | 'PENDING'

const matches = (row: HistoryRow, filter: HistoryFilter) =>
  filter === 'ALL' || (filter === 'GRADED' ? row.tone === 'done' : row.tone === 'wait')

const REVIEW_PAGE_SIZE = 50
const MAX_REVIEW_PAGES = 6

/**
 * How each answer sent to a teacher stands, by the id of the answer. Learning lists what was sent and Assessment holds the
 * jobs, so the two are joined here. When either cannot be read the answers simply count as waiting.
 */
async function loadTeacherOutcomes(): Promise<ReadonlyMap<string, TeacherOutcome>> {
  try {
    const items: ExaminerReviewItem[] = []
    for (let page = 0; page < MAX_REVIEW_PAGES; page++) {
      const result = await listExaminerReviews(page, REVIEW_PAGE_SIZE)
      items.push(...result.items)
      if (!result.hasNext) break
    }
    const rows = joinReviews(items, await getMyGradingJobs())
    return new Map(rows.map((row) => [row.submissionId, { state: row.done ? 'DONE' : row.cancelled ? 'CANCELLED' : 'WAITING', band: row.band }] as const))
  } catch {
    return new Map()
  }
}

/**
 * The loader of the free practice list of Writing or Speaking, with the filter applied. An answer sent to a teacher is shown
 * as the teacher's work stands (graded with its band, cancelled, or still waiting). A filtered list reads on through the
 * server's pages until it has a page of lines, and remembers where each of its pages ended, so "Xem thêm" continues from there.
 * Make one per skill and filter.
 */
export function createFreeLoader(skill: 'WRITING' | 'SPEAKING', filter: HistoryFilter): (page: number) => Promise<HistoryPage> {
  const starts: number[] = [0]
  let outcomes: Promise<ReadonlyMap<string, TeacherOutcome>> | null = null
  return async (page) => {
    // Loading the first page again (the retry button) reads the teachers' work again too.
    if (page === 0) outcomes = null
    let serverPage = starts[page] ?? starts[starts.length - 1]
    const rows: HistoryRow[] = []
    let hasNext = true
    for (let reads = 0; reads < MAX_READS_PER_PAGE && hasNext && rows.length < HISTORY_PAGE_SIZE; reads++) {
      const result = await listSubmissionHistory('FREE', skill, serverPage)
      const sentToTeacher = result.items.some((item) => item.status === 'AWAITING_EXAMINER')
      const teacher = sentToTeacher ? await (outcomes ??= loadTeacherOutcomes()) : undefined
      rows.push(...result.items.map((item) => freeRow(item, teacher?.get(item.id))).filter((row) => matches(row, filter)))
      hasNext = result.hasNext
      serverPage += 1
    }
    starts[page + 1] = serverPage
    return { rows, hasNext }
  }
}

/** Free practice sets on one knowledge point, named by the service. */
export async function loadKnowledgeHistory(page: number): Promise<HistoryPage> {
  const result = await listSubmissionHistory('KNOWLEDGE', null, page)
  return { rows: result.items.map(knowledgeRow), hasNext: result.hasNext }
}

/** The reports the learner sent against an AI result, newest first. */
export async function loadAiResultReportHistory(page: number): Promise<HistoryPage> {
  const result = await listMyAiResultReports(page)
  return { rows: result.items.map(aiResultReportRow), hasNext: result.hasNext }
}

/** The placement tests the learner has submitted. */
export async function loadPlacementHistory(page: number): Promise<HistoryPage> {
  const result = await listPlacementHistory(page)
  return { rows: result.items.map(placementRow), hasNext: result.hasNext }
}

export async function loadMockHistory(page: number): Promise<HistoryPage> {
  const result = await listMockHistory(page)
  return { rows: result.items.map(mockRow), hasNext: result.hasNext }
}

/** Free practice Listening or Reading: the submitted attempts Assessment lists, with the titles of their tests. */
export async function loadBankHistory(skill: 'LISTENING' | 'READING', page: number): Promise<HistoryPage> {
  const result = await getPracticeHistory(skill, page, HISTORY_PAGE_SIZE)
  const submitted = result.items.filter((item) => item.status === 'SUBMITTED')
  const responses = await Promise.all(historyTitleRequests(submitted).map(async (request) => ({
    scope: request.scope,
    items: (await searchReadingTests({ skill, scope: request.scope, only: request.only, page: 0, size: 50 }).catch(ignoreFailure({ items: [] }))).items,
  })))
  const titles = historyTitleMap(responses)
  return {
    rows: submitted.map((item) => practiceRow(item, titles)),
    hasNext: (result.page + 1) * result.size < result.totalElements,
  }
}
