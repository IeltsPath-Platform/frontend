import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BookOpen, Headphones, Mic, PenTool, type LucideIcon } from 'lucide-react'
import { SiteNavbar } from '@/components/SiteNavbar'
import { LearnTrail } from '@/features/learning-path/components/LearnTrail'
import { HISTORY_LABEL, HISTORY_PATH } from '@/features/learning-path/lib/resultOrigin'
import { HistoryPane } from './HistoryPane'
import {
  createCourseLoader, createFreeLoader, loadAiResultReportHistory, loadBankHistory, loadKnowledgeHistory, loadMockHistory, loadPlacementHistory,
  type CourseGroup, type HistoryFilter,
} from './historyLoaders'
import './submission-history.css'


export type HistoryTab = 'course' | 'practice' | 'knowledge' | 'placement' | 'mock' | 'ai-reports'
export type PracticeSkillKey = 'listening' | 'reading' | 'writing' | 'speaking'

const TABS: ReadonlyArray<{ key: HistoryTab; label: string }> = [
  { key: 'course', label: 'Trong khóa học' },
  { key: 'practice', label: 'Luyện tập 4 kỹ năng' },
  { key: 'knowledge', label: 'Luyện theo kiến thức' },
  { key: 'placement', label: 'Thi đầu vào' },
  { key: 'mock', label: 'Thi thử IELTS' },
  { key: 'ai-reports', label: 'Báo cáo kết quả AI' },
]
const SKILLS: ReadonlyArray<{ key: PracticeSkillKey; label: string }> = [
  { key: 'listening', label: 'Listening' },
  { key: 'reading', label: 'Reading' },
  { key: 'writing', label: 'Writing' },
  { key: 'speaking', label: 'Speaking' },
]

const SKILL_ICONS: Record<PracticeSkillKey, LucideIcon> = { listening: Headphones, reading: BookOpen, writing: PenTool, speaking: Mic }

const COURSE_GROUPS:ReadonlyArray<{ key: CourseGroup; param: string; label: string; empty: { title: string; description: string } }> = [
  { key: 'ALL', param: 'all', label: 'Tất cả',
    empty: { title: 'Bạn chưa nộp bài nào trong khóa học', description: 'Practice, bài nói, bài viết và bài thi bạn làm trong khóa học sẽ hiện ở đây.' } },
  { key: 'PRACTICE', param: 'practice', label: 'Luyện tập',
    empty: { title: 'Bạn chưa làm Practice nào', description: 'Bộ Practice trắc nghiệm của từng kỹ năng sau bài học sẽ hiện ở đây.' } },
  { key: 'LESSON', param: 'lesson', label: 'Bài nói và viết trong bài học',
    empty: { title: 'Bạn chưa nộp bài nói hay bài viết nào trong bài học', description: 'Bài ghi âm Speaking và bài Writing bạn nộp ngay trong bài học sẽ hiện ở đây.' } },
  { key: 'TEST', param: 'test', label: 'Bài thi',
    empty: { title: 'Bạn chưa nộp bài thi nào trong khóa học', description: 'Bài thi topic, thi cuối khóa và practice test của khóa sẽ hiện ở đây.' } },
]
const courseGroupFromParam = (value: string | null): CourseGroup => COURSE_GROUPS.find((item) => item.param === value)?.key ?? 'ALL'

const FILTERS: ReadonlyArray<{ key: HistoryFilter; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'GRADED', label: 'Đã chấm' },
  { key: 'PENDING', label: 'Chưa chấm' },
]
/** The filter lives in the address as `?status=graded` or `?status=pending`; no filter shows everything. */
const filterFromParam = (value: string | null): HistoryFilter => (value === 'graded' ? 'GRADED' : value === 'pending' ? 'PENDING' : 'ALL')
const filterToParam = (filter: HistoryFilter) => (filter === 'GRADED' ? 'graded' : 'pending')

const isTab = (value: string | null): value is HistoryTab => TABS.some((tab) => tab.key === value)
const isSkill = (value: string | null): value is PracticeSkillKey => SKILLS.some((skill) => skill.key === value)

/** Writing and Speaking have answers a teacher grades, so their lists can be filtered by graded or not. */
const hasTeacher = (skill: PracticeSkillKey) => skill === 'writing' || skill === 'speaking'

/** Listening and Reading come from Assessment; Writing and Speaking from Learning, joined with the teacher's work. */
function loaderFor(skill: PracticeSkillKey, filter: HistoryFilter) {
  if (skill === 'listening') return (page: number) => loadBankHistory('LISTENING', page)
  if (skill === 'reading') return (page: number) => loadBankHistory('READING', page)
  return createFreeLoader(skill === 'writing' ? 'WRITING' : 'SPEAKING', filter)
}

/** One list of a skill under one filter. It is keyed by both, so its loader (which remembers where its pages ended) is made once. */
function PracticeList({ skill, filter }: { skill: PracticeSkillKey; filter: HistoryFilter }) {
  const label = SKILLS.find((item) => item.key === skill)?.label ?? ''
  const [load] = useState(() => loaderFor(skill, filter))
  const empty = filter === 'GRADED'
    ? { title: `Chưa có bài ${label} nào được chấm`, description: 'Bài được chấm xong sẽ hiện ở đây. Chọn "Tất cả" để xem cả những bài đang chờ chấm.' }
    : filter === 'PENDING'
      ? { title: `Không có bài ${label} nào đang chờ chấm`, description: 'Bài vừa nộp hoặc vừa gửi giáo viên sẽ hiện ở đây cho tới khi được chấm.' }
      : { title: `Bạn chưa nộp bài ${label} nào`, description: `Các bài ${label} bạn làm trong mục Luyện tập 4 kỹ năng sẽ hiện ở đây.` }
  return (
    <HistoryPane
      paneKey={`practice:${skill}:${filter}`}
      label={`Bài ${label} đã nộp`}
      load={load}
      empty={{ ...empty, actionLabel: `Đến danh mục ${label}`, to: `/practice-tests?skill=${skill}` }}
    />
  )
}

/** One list of what was submitted inside a course under one group. It is keyed by the group, so its loader is made once. */
function CourseList({ group }: { group: CourseGroup }) {
  const [load] = useState(() => createCourseLoader(group))
  const current = COURSE_GROUPS.find((item) => item.key === group) ?? COURSE_GROUPS[0]
  return (
    <HistoryPane
      paneKey={`course:${group}`}
      label="Bài đã nộp trong khóa học"
      load={load}
      empty={{ ...current.empty, actionLabel: 'Đến khóa học của tôi', to: '/learn' }}
    />
  )
}

function CourseHistory({ group, onGroup }: { group: CourseGroup; onGroup: (group: CourseGroup) => void }) {
  return (
    <>
      <div className="sh-skills" role="group" aria-label="Loại bài trong khóa học">
        {COURSE_GROUPS.map((item) => (
          <button aria-pressed={group === item.key} className="sh-skill" key={item.key} onClick={() => onGroup(item.key)} type="button">{item.label}</button>
        ))}
      </div>
      <CourseList group={group} key={group} />
    </>
  )
}

function PracticeHistory({ skill, filter, onSkill, onFilter }: {
  skill: PracticeSkillKey
  filter: HistoryFilter
  onSkill: (skill: PracticeSkillKey) => void
  onFilter: (filter: HistoryFilter) => void
}) {
  const shown: HistoryFilter = hasTeacher(skill) ? filter : 'ALL'
  return (
    <div className="sh-layout">
      <aside className="sh-side">
        <nav aria-label="Chọn kỹ năng">
          <h2 className="sh-side__label">Kỹ năng</h2>
          <ul className="sh-side__skills">
            {SKILLS.map((item) => {
              const Icon = SKILL_ICONS[item.key]
              const active = skill === item.key
              return (
                <li className="sh-side__item" key={item.key}>
                  <button aria-pressed={active} className="sh-side__skill" onClick={() => onSkill(item.key)} type="button">
                    <Icon aria-hidden="true" size={18} />
                    <span>{item.label}</span>
                  </button>
                  {active && hasTeacher(item.key) ? (
                    <div aria-label="Lọc theo trạng thái chấm" className="sh-side__options" role="group">
                      {FILTERS.map((option) => (
                        <button aria-pressed={shown === option.key} className="sh-side__option" key={option.key} onClick={() => onFilter(option.key)} type="button">
                          <i aria-hidden="true" />
                          {option.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </nav>
      </aside>
      <div className="sh-layout__list">
        <PracticeList filter={shown} key={`${skill}:${shown}`} skill={skill} />
      </div>
    </div>
  )
}

/**
 * What the learner submitted: inside a course, in free practice of the four skills (where Writing and Speaking answers graded by a
 * teacher are listed with the rest, and can be filtered by graded or not), the placement tests, and the reports sent against an AI
 * result. The tab, the skill and the filter live in the address (`?tab=`, `?skill=` and `?status=`), so a line's result page returns
 * to the list the learner left. {@code defaultTab} and {@code defaultSkill} are what is shown when the address names none; the old
 * address of the teacher list opens the Writing list.
 */
export function SubmissionHistoryPage({ defaultTab = 'course', defaultSkill = 'reading' }: { defaultTab?: HistoryTab; defaultSkill?: PracticeSkillKey }) {
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab')
  const skillParam = params.get('skill')
  // The tab of the essays a teacher graded no longer exists: its old address opens the Writing list.
  const legacyTeacher = tabParam === 'teacher'
  const tab = legacyTeacher ? 'practice' : isTab(tabParam) ? tabParam : defaultTab
  const skill = legacyTeacher ? 'writing' : isSkill(skillParam) ? skillParam : defaultSkill
  const filter = filterFromParam(params.get('status'))
  const group = courseGroupFromParam(params.get('group'))

  const open = (next: HistoryTab) => setParams(next === defaultTab ? {} : { tab: next }, { replace: true })
  const openGroup = (next: CourseGroup) => {
    const query = new URLSearchParams()
    if (defaultTab !== 'course') query.set('tab', 'course')
    const param = COURSE_GROUPS.find((item) => item.key === next)?.param
    if (next !== 'ALL' && param) query.set('group', param)
    setParams(query, { replace: true })
  }
  const openSkill = (next: PracticeSkillKey) => setParams({ tab: 'practice', skill: next }, { replace: true })
  const openFilter = (next: HistoryFilter) =>
    setParams(next === 'ALL' ? { tab: 'practice', skill } : { tab: 'practice', skill, status: filterToParam(next) }, { replace: true })

  return (
    <div className="wr-page wl-page lp-root">
      <SiteNavbar activePath={HISTORY_PATH} />
      <main className="wr-main wl-main">
        <LearnTrail items={[{ label: HISTORY_LABEL }]} />
        <h1 className="wl-title">Lịch sử nộp bài</h1>
        <div className="sh-tabs" role="tablist" aria-label="Loại bài đã nộp">
          {TABS.map((item) => (
            <button
              aria-controls="sh-panel" aria-selected={tab === item.key} className="sh-tab" id={`sh-tab-${item.key}`} key={item.key}
              onClick={() => open(item.key)} role="tab" type="button"
            >
              {item.label}
            </button>
          ))}
        </div>
        <div aria-labelledby={`sh-tab-${tab}`} id="sh-panel" role="tabpanel">
          {tab === 'course' && <CourseHistory group={group} onGroup={openGroup} />}
          {tab === 'practice' && <PracticeHistory filter={filter} onFilter={openFilter} onSkill={openSkill} skill={skill} />}
          {tab === 'knowledge' && (
            <HistoryPane
              key="knowledge"
              paneKey="knowledge"
              label="Các lần luyện theo điểm kiến thức"
              load={loadKnowledgeHistory}
              empty={{
                title: 'Bạn chưa luyện điểm kiến thức nào',
                description: 'Các bộ luyện bạn mở bằng nút “Luyện tập” ở kết quả bài viết hoặc cây kiến thức sẽ được lưu ở đây.',
                actionLabel: 'Đến khóa học của tôi',
                to: '/learn',
              }}
            />
          )}
          {tab === 'ai-reports' && (
            <HistoryPane
              key="ai-reports"
              paneKey="ai-reports"
              label="Báo cáo kết quả AI của tôi"
              load={loadAiResultReportHistory}
              empty={{
                title: 'Bạn chưa báo cáo kết quả AI nào',
                description: 'Các báo cáo bạn gửi từ màn hình kết quả chấm sẽ hiện ở đây.',
                actionLabel: 'Đến danh mục luyện tập',
                to: '/practice-tests?skill=writing',
              }}
            />
          )}
          {tab === 'mock' && (
            <HistoryPane
              key="mock"
              paneKey="mock"
              label="Các lần thi thử"
              load={loadMockHistory}
              empty={{
                title: 'Bạn chưa làm bài thi thử nào',
                description: 'Các lần thi thử IELTS bạn đã nộp sẽ hiện ở đây.',
                actionLabel: 'Đến danh sách đề thi thử',
                to: '/mock-exams',
              }}
            />
          )}
          {tab === 'placement' && (
            <HistoryPane
              key="placement"
              paneKey="placement"
              label="Các lần thi đầu vào"
              load={loadPlacementHistory}
              empty={{
                title: 'Bạn chưa làm bài kiểm tra đầu vào nào',
                description: 'Các lần thi đầu vào bạn đã nộp sẽ hiện ở đây.',
                actionLabel: 'Làm test đầu vào',
                to: '/learn/placement',
              }}
            />
          )}
        </div>
      </main>
    </div>
  )
}
