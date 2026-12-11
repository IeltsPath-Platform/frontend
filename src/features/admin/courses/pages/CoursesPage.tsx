import { useEffect, useId, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { useAdminSearch, useDebouncedAdminSearch } from '../../adminSearch'
import { AdminDrawer } from '../../components/AdminLayer'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { AdminPage } from '../../pages/AdminPage'
import { useAdminError } from '../../lib/useAdminError'
import { fetchLesson } from '../../lessons/api/lessonApi'
import { useContentList } from '../../course-drafts/lib/useContentList'
import { searchContent } from '../../course-drafts/api/contentSearchApi'
import { ContentListFooter } from '../../course-drafts/components/ContentListFooter'
import { courseSchema, topicSchema } from '../types'
import { CourseTabs, UNASSIGNED_TAB } from '../components/CourseTabs'
import { CourseForm } from '../components/CourseForm'
import { TopicTree } from '../components/TopicTree'
import '../courses.css'

const curriculumSchema = z.object({ id: z.string(), code: z.string(), name: z.string(), kind: z.string(), courseId: z.string().nullable(), topicId: z.string().nullable(), breadcrumb: z.array(z.object({ id: z.string(), code: z.string(), name: z.string(), kind: z.string() })) })

export function CoursesPage() {
  const { setQuery } = useAdminSearch()
  const q = useDebouncedAdminSearch()
  const [params, setParams] = useSearchParams()
  const panelId = useId()
  const [selection, setSelection] = useState('')
  const [parent, setParent] = useState<{ id: string; name: string } | null>(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState(false)
  const [addingTopic, setAddingTopic] = useState(false)
  const [openTopicId, setOpenTopicId] = useState<string | undefined>()
  const [, setActionError] = useAdminError()
  const courses = useContentList('courses', courseSchema)
  const selectedCourse = useContentList('courses', courseSchema, { ids: selection }, { enabled: !!selection && selection !== UNASSIGNED_TAB, size: 1 })
  const allCourses = [...new Map([...courses.items, ...selectedCourse.items].map((row) => [row.id, row])).values()]
  const selectedId = selection || courses.items[0]?.id || UNASSIGNED_TAB
  const course = allCourses.find((row) => row.id === selectedId)
  const topics = useContentList('topics', topicSchema, { courseId: selectedId, parentId: parent?.id ?? 'root' })
  const unassigned = useContentList('topics', topicSchema, { courseId: UNASSIGNED_TAB }, { size: 1 })
  const linkedTopic = useContentList('topics', topicSchema, { ids: openTopicId }, { enabled: !!openTopicId, size: 1 })
  const branchTopics = [...new Map([...topics.items, ...linkedTopic.items.filter((topic) =>
    (topic.courseId ?? UNASSIGNED_TAB) === selectedId && (topic.parentTopicId ?? null) === (parent?.id ?? null))].map((topic) => [topic.id, topic])).values()]
  const matches = useContentList('curriculum', curriculumSchema, { q }, { enabled: !!q })
  const lessonId = params.get('lesson')
  useEffect(() => {
    if (!lessonId) return
    const controller = new AbortController()
    void fetchLesson(lessonId, controller.signal).then(async (lesson) => {
      if (!lesson.topicId) return
      const result = await searchContent('topics', topicSchema, { ids: lesson.topicId }, null, controller.signal, 1)
      const topic = result.content[0]
      if (!topic || controller.signal.aborted) return
      setSelection(topic.courseId ?? UNASSIGNED_TAB)
      setParent(topic.parentTopicId ? { id: topic.parentTopicId, name: 'Chủ đề cha' } : null)
      setOpenTopicId(topic.id)
    }).catch(() => { if (!controller.signal.aborted) setActionError('Không tìm thấy bài học cần mở.') })
    return () => controller.abort()
  }, [lessonId, setActionError])
  function openResult(row: z.infer<typeof curriculumSchema>) {
    setSelection(row.courseId ?? UNASSIGNED_TAB); setQuery('')
    const ancestors = row.breadcrumb.filter((item) => item.kind === 'TOPIC')
    const topic = row.kind === 'TOPIC' ? ancestors.at(-2) : ancestors.at(-1)
    setParent(topic ? { id: topic.id, name: topic.name } : null)
    if (row.kind === 'TOPIC') setOpenTopicId(row.id)
    if (row.kind === 'LESSON') setParams((previous) => { const next = new URLSearchParams(previous); next.set('lesson', row.id); return next })
  }
  const reload = () => { courses.reload(); selectedCourse.reload(); topics.reload(); matches.reload(); unassigned.reload(); linkedTopic.reload() }
  return <AdminPage plain title="Khóa học & chủ đề" actions={<button className="adm-btn adm-btn--primary" onClick={() => setCreating(true)}>Tạo khóa học</button>}>
    {creating ? <AdminDrawer title="Tạo khóa học" onClose={() => setCreating(false)}>{(close) => <CourseForm existing={allCourses} onCancel={close} onSaved={(saved) => { setSelection(saved.id); reload(); close() }} />}</AdminDrawer> : null}
    {q ? <section className="adm-block">
      {matches.status === 'loading' ? <AdminLoading /> : null}
      {matches.status === 'error' ? <AdminError message={matches.error!} onRetry={matches.reload} /> : null}
      {matches.status === 'success' && matches.items.length === 0 ? <AdminEmpty title="Không có khóa học, chủ đề hoặc bài học phù hợp" /> : null}
      <div className="adm-table-wrap"><table className="adm-table"><thead><tr><th className="adm-stt">STT</th><th>Mã / tên</th><th>Vị trí</th><th>Hành động</th></tr></thead><tbody>
        {matches.items.map((row,index) => <tr key={row.id}><td>{index+1}</td><td>{row.code} · {row.name}</td><td>{row.breadcrumb.map((item) => item.name).join(' / ')}</td><td><button className="adm-btn" onClick={() => openResult(row)}>Mở</button></td></tr>)}
      </tbody></table></div><ContentListFooter list={matches} noun="kết quả" />
    </section> : <>
      {courses.status === 'loading' ? <AdminLoading /> : null}
      {courses.status === 'error' ? <AdminError message={courses.error!} onRetry={courses.reload} /> : null}
      {unassigned.status === 'error' ? <AdminError message={unassigned.error!} onRetry={unassigned.reload} /> : null}
      <section className="adm-block"><CourseTabs courses={allCourses} topics={[]} unassignedCount={unassigned.total} selectedId={selectedId} onSelect={(id) => { setSelection(id); setParent(null); setOpenTopicId(undefined); setEditing(false) }} panelId={panelId}
        pagination={<InfiniteSentinel axis="horizontal" hasMore={courses.hasMore} itemCount={courses.items.length} loadingMore={courses.loadingMore} moreError={courses.moreError} noun="khóa học" onReachEnd={courses.loadMore} onRetry={courses.retryMore} />} />
        <InfiniteCount items={courses.items.length} total={courses.total} noun="khóa học" />
        <div className="adm-course-head"><h2>{course?.name ?? 'Chủ đề chưa gán khóa'}</h2><div className="adm-course-head__actions">
          {course ? <button className="adm-btn" onClick={() => setEditing(true)}>Sửa khóa học</button> : null}
          <button className="adm-btn adm-btn--primary" onClick={() => setAddingTopic(true)}>Thêm chủ đề</button>
        </div></div>
      </section>
      <div id={panelId} role="tabpanel" aria-labelledby={`course-tab-${selectedId}`}>
        {parent ? <div><button className="adm-btn" onClick={() => setParent(null)}>Về cấp đầu</button><span>{parent.name}</span></div> : null}
        {topics.status === 'loading' ? <AdminLoading /> : null}
        {topics.status === 'error' ? <AdminError message={topics.error!} onRetry={topics.reload} /> : null}
        <TopicTree topics={branchTopics} allTopics={branchTopics} courses={allCourses} courseId={selectedId === UNASSIGNED_TAB ? null : selectedId}
          searching={topics.hasMore} onOpenBranch={(topic) => setParent({ id: topic.id, name: topic.name })}
          onSaved={reload} onError={setActionError} loading={topics.status !== 'success'} creating={addingTopic} onCreateClosed={() => setAddingTopic(false)}
          openTopicId={openTopicId} openLessonId={lessonId ?? undefined} onDeepLinkClose={() => { setOpenTopicId(undefined); setParams((previous) => { const next = new URLSearchParams(previous); next.delete('lesson'); return next }) }} />
        <ContentListFooter list={topics} noun="chủ đề" />
      </div>
    </>}
    {editing && course ? <AdminDrawer title="Sửa khóa học" onClose={() => setEditing(false)}>{(close) => <CourseForm course={course} existing={allCourses} onCancel={close} onSaved={() => { reload(); close() }} onDeleted={() => { setSelection(''); reload(); close() }} />}</AdminDrawer> : null}
  </AdminPage>
}
