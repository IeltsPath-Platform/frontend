import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { CSSProperties } from 'react'
import { ArrowRight, Gift, Layers } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { OwlHero } from '@/components/OwlHero'
import type { CourseSummary } from '~types/learningPath'
import { learningApi } from '../api'
import { NoticeBanner } from '../components/NoticeBanner'
import { CourseCoverArt } from '../components/CourseCoverArt'
import { SuggestionStrip } from '../components/guide/SuggestionStrip'
import { ApiErrorState, CourseCatalogSkeleton, EmptyState } from '../components/PageState'
import { COURSE_SKILLS } from '../lib/courseSkills'
import { timeAgo } from '../lib/relativeTime'
import { useApiResource } from '../lib/useApiResource'
import { PlacementRetakeEntry } from '../placement/PlacementRetakeEntry'

type CourseFilter = 'ALL' | 'RECOMMENDED' | 'IN_PROGRESS' | 'PASSED' | 'READY_FOR_FINAL'

const FILTERS: Array<{ key: CourseFilter; label: string; match: (course: CourseSummary) => boolean }> = [
  { key: 'ALL', label: 'Tất cả', match: () => true },
  { key: 'RECOMMENDED', label: 'Gợi ý cho bạn', match: (course) => course.recommended },
  { key: 'IN_PROGRESS', label: 'Đang học', match: isInProgress },
  { key: 'PASSED', label: 'Đã hoàn thành', match: (course) => course.testStatus === 'PASSED' },
  { key: 'READY_FOR_FINAL', label: 'Sẵn sàng thi cuối khóa', match: (course) => course.testStatus === 'AVAILABLE' },
]

export function CourseListPage() {
  const courses = useApiResource('courses', () => learningApi.listCourses())
  const [filter, setFilter] = useState<CourseFilter>('ALL')

  const sorted = useMemo(
    () => (courses.data ? [...courses.data].sort((a, b) => a.bandLevel - b.bandLevel) : null),
    [courses.data],
  )
  // The hero only suggests a course when there is a reason to: an unfinished course,
  // or a placement-based recommendation. Otherwise it asks the learner to take the placement test.
  const recentCourse = sorted ? lastStudied(sorted) : null
  const activeCourse = (recentCourse && isInProgress(recentCourse) ? recentCourse : sorted?.find(isInProgress)) ?? null
  const recommendedCourse = sorted?.find((course) => course.recommended) ?? null
  const focusCourse = activeCourse ?? recommendedCourse

  const tabs = FILTERS
    .map((tab) => ({ ...tab, count: sorted?.filter(tab.match).length ?? 0 }))
    .filter((tab) => tab.key === 'ALL' || tab.count > 0)
  const activeTab = FILTERS.find((tab) => tab.key === filter) ?? FILTERS[0]
  const visible = sorted?.filter(activeTab.match) ?? []

  return (
    <div className="lp-page lp-catalog">
      <NoticeBanner />

      <header className="lp-pagehead">
        <p className="lp-eyebrow">Khóa học</p>
        <h1>Lộ trình IELTS theo band mục tiêu</h1>
      </header>

      {courses.status === 'success' ? (
        focusCourse ? (
          <CourseSpotlight course={focusCourse} resuming={focusCourse === activeCourse} />
        ) : (
          <PlacementSpotlight />
        )
      ) : null}
      {courses.status === 'success' ? <PlacementRetakeEntry /> : null}

      <SuggestionStrip />

      <section className="lp-section" aria-labelledby="lp-courses-title">
        <h2 className="lp-sr-only" id="lp-courses-title">Danh sách khóa học</h2>
        {tabs.length > 1 ? (
          <div className="lp-section__head lp-section__head--end">
            <div className="lp-segment" role="group" aria-label="Lọc khóa học">
              {tabs.map((tab) => (
                <button
                  aria-pressed={filter === tab.key}
                  key={tab.key}
                  onClick={() => setFilter(tab.key)}
                  type="button"
                >
                  {tab.label}
                  <span className="lp-segment__count">{tab.count}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {courses.status === 'loading' ? <CourseCatalogSkeleton /> : null}
        {courses.status === 'error' && courses.error ? <ApiErrorState error={courses.error} onRetry={courses.reload} /> : null}

        {courses.status === 'success' && visible.length === 0 ? (
          <EmptyState
            actionLabel="Xem tất cả khóa học"
            description="Không có khóa học nào trong nhóm này."
            onAction={() => setFilter('ALL')}
            title="Không tìm thấy khóa học"
          />
        ) : null}

        {courses.status === 'success' && visible.length > 0 ? (
          <ul className="lp-tiles" aria-label="Danh sách khóa học theo band">
            {visible.map((course, index) => (
              <CourseTile
                course={course}
                focused={course.id === focusCourse?.id}
                index={index}
                lastVisited={course.id === recentCourse?.id}
                key={course.id}
              />
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  )
}

/** A course is started once the learner opened one of its lessons, not only once a whole topic was passed. */
function isStarted(course: CourseSummary) {
  return course.passedTopicCount > 0 || course.completedLessons > 0 || course.lastStudiedAt !== null
}

function isInProgress(course: CourseSummary) {
  return isStarted(course) && course.testStatus !== 'PASSED'
}

/** The course the learner studied most recently, if any. */
function lastStudied(courses: CourseSummary[]) {
  return courses.reduce<CourseSummary | null>((latest, course) => {
    if (!course.lastStudiedAt) return latest
    return !latest?.lastStudiedAt || course.lastStudiedAt > latest.lastStudiedAt ? course : latest
  }, null)
}

function progressPct(course: CourseSummary) {
  if (course.totalLessons > 0) return Math.round((course.completedLessons / course.totalLessons) * 100)
  return course.topicCount === 0 ? 0 : Math.round((course.passedTopicCount / course.topicCount) * 100)
}

function progressText(course: CourseSummary) {
  if (course.passedTopicCount === 0 && course.completedLessons === 0) {
    return course.lastStudiedAt ? 'Đã bắt đầu học' : 'Chưa bắt đầu'
  }
  return `${course.completedLessons}/${course.totalLessons} bài`
}

/** What a course holds, in the words of the course screen: its fixed skills and how many lessons they add up to. */
function courseSize(course: CourseSummary) {
  return course.totalLessons > 0 ? `${COURSE_SKILLS.length} kỹ năng · ${course.totalLessons} bài học` : `${COURSE_SKILLS.length} kỹ năng`
}

function courseCta(course: CourseSummary): string {
  if (course.testStatus === 'PASSED') return 'Xem lại lộ trình'
  if (course.testStatus === 'AVAILABLE') return 'Làm bài thi cuối khóa'
  if (isStarted(course)) return 'Học tiếp'
  return 'Bắt đầu học'
}

function courseChip(course: CourseSummary): { label: string; tone: 'success' | 'primary' | 'accent' | 'suggest' } | null {
  if (course.testStatus === 'PASSED') return { label: 'Đã hoàn thành', tone: 'success' }
  if (course.testStatus === 'AVAILABLE') return { label: 'Sẵn sàng thi cuối', tone: 'accent' }
  if (isInProgress(course)) return { label: 'Đang học', tone: 'primary' }
  if (course.recommended) return { label: 'Gợi ý cho bạn', tone: 'suggest' }
  return null
}

function CourseSpotlight({ course, resuming }: { course: CourseSummary; resuming: boolean }) {
  const pct = progressPct(course)

  return (
    <section className="lp-spotlight lp-spotlight--course" aria-labelledby="lp-spotlight-title">
      <div className="lp-spotlight__art" aria-hidden="true">
        <CourseCoverArt band={course.bandLevel} coverImageUrl={course.bannerImageUrl?.trim() || course.coverImageUrl} wide />
      </div>
      <div className="lp-band-ticket" aria-hidden="true">
        <span>Band</span>
        <strong>{course.bandLevel.toFixed(1)}</strong>
      </div>

      <div className="lp-spotlight__body">
        <p className="lp-spotlight__label">{resuming ? 'Đang học dở' : 'Gợi ý từ bài test đầu vào'}</p>
        <h2 id="lp-spotlight-title">{course.title}</h2>
        <p className="lp-spotlight__meta">
          {course.free ? 'Miễn phí · ' : ''}{courseSize(course)} · kết thúc bằng bài thi cuối khóa
        </p>
        {course.description ? <p className="lp-spotlight__description">{course.description}</p> : null}
        {isStarted(course) ? (
          <div className="lp-meter lp-spotlight__meter">
            <progress className="lp-progress" max={100} value={pct}>{pct}%</progress>
            <span className="lp-meter__value">{progressText(course)}</span>
          </div>
        ) : null}
        <Button asChild className="lp-btn lp-btn--accent lp-btn--cta lp-spotlight__cta">
          <Link to={`/learn/courses/${course.id}`}>
            {courseCta(course)}
            <ArrowRight aria-hidden="true" size={18} />
          </Link>
        </Button>
      </div>

      <OwlHero className="lp-spotlight__mascot" decor={false} enter="right" pose="confident" size="sm" />
    </section>
  )
}

function PlacementSpotlight() {
  return (
    <section className="lp-spotlight lp-spotlight--placement" aria-labelledby="lp-spotlight-title">
      <div className="lp-band-ticket lp-band-ticket--unknown" aria-hidden="true">
        <span>Band</span>
        <strong>?</strong>
      </div>

      <div className="lp-spotlight__body">
        <p className="lp-spotlight__label">Chưa biết bắt đầu từ đâu</p>
        <h2 id="lp-spotlight-title">Làm test đầu vào để biết band hiện tại</h2>
        <p className="lp-spotlight__meta">
          Bài test 4 kỹ năng miễn phí, khoảng 15–20 phút. Xong bài, hệ thống gợi ý khóa vừa sức với bạn.
        </p>
      </div>

      <Button asChild className="lp-btn lp-btn--accent lp-btn--cta lp-spotlight__action">
        <Link to="/learn/placement">
          Làm test đầu vào
          <ArrowRight aria-hidden="true" size={18} />
        </Link>
      </Button>
    </section>
  )
}

function CourseTile({ course, focused, index, lastVisited }: {
  course: CourseSummary
  focused: boolean
  index: number
  /** The course the learner studied most recently: it says when, from the server's own record. */
  lastVisited: boolean
}) {
  const chip = lastVisited && course.lastStudiedAt
    ? { label: `Lần cuối vào · ${timeAgo(course.lastStudiedAt)}`, tone: 'primary' as const }
    : courseChip(course)
  // The suggestion is a tab on the picture's bottom-left corner; every other status stays in the top-right column.
  const suggested = chip?.tone === 'suggest' ? chip : null
  const statusChip = suggested ? null : chip
  const passed = course.testStatus === 'PASSED'
  const pct = progressPct(course)

  return (
    <li
      className={`lp-tile${focused ? ' is-focused' : ''}${passed ? ' is-passed' : ''}${course.description ? ' has-description' : ''}`}
      style={{ '--i': index } as CSSProperties}
    >
      <Link className="lp-tile__link" to={`/learn/courses/${course.id}`}>
        <div className="lp-tile__art">
          <CourseCoverArt band={course.bandLevel} coverImageUrl={course.coverImageUrl} />
          <span className="lp-tile__band">
            <small>Band</small>
            {course.bandLevel.toFixed(1)}
          </span>
          {statusChip || course.free ? (
            <div className="lp-tile__tags">
              {course.free ? (
                <span className="lp-tile__free">
                  <Gift aria-hidden="true" size={16} />
                  Miễn phí
                </span>
              ) : null}
              {statusChip ? <span className={`lp-chip lp-chip--${statusChip.tone}`}>{statusChip.label}</span> : null}
            </div>
          ) : null}
          {suggested ? (
            <span className="lp-tile__suggest">{suggested.label}</span>
          ) : null}
        </div>

        <div className="lp-tile__body">
          <h3 className="lp-tile__title">{course.title}</h3>
          {course.description ? <p className="lp-tile__description">{course.description}</p> : null}
          <ul className="lp-tile__facts" aria-label="Thông tin khóa học">
            <li>
              <Layers aria-hidden="true" size={14} />
              {courseSize(course)}
            </li>
          </ul>

          <div className="lp-tile__progress">
            <progress className="lp-progress" max={100} value={pct}>{pct}%</progress>
            <span className="lp-tile__count">{progressText(course)}</span>
          </div>

          <span className="lp-tile__cta">
            {courseCta(course)}
            <span className="lp-tile__go" aria-hidden="true">
              <ArrowRight size={15} />
            </span>
          </span>
        </div>
      </Link>
    </li>
  )
}
