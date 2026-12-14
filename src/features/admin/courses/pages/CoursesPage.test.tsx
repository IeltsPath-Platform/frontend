import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import { answerConfirm } from '@/test/confirm'
import { cursorPage } from '@/test/cursor-fixtures'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { CoursesPage } from './CoursesPage'

const { api, lessons, media, codes, content } = vi.hoisted(() => ({ api: { createCourse: vi.fn(), updateCourse: vi.fn(), deleteCourse: vi.fn(), createTopic: vi.fn(), updateTopic: vi.fn(), reorderTopics: vi.fn() }, lessons: { fetchLesson: vi.fn() }, media: { uploadAdminImage: vi.fn() }, codes: { fetchCodeSettings: vi.fn(), fetchCodeSuggestion: vi.fn() }, content: { searchContent: vi.fn() } }))
vi.mock('../api/courseApi', () => api)
vi.mock('../../lessons/api/lessonApi', () => lessons)
vi.mock('../../media/api/mediaUploadApi', () => media)
vi.mock('../../code-settings/api/codeSettingsApi', () => codes)
vi.mock('../../course-drafts/api/contentSearchApi', () => content)

interface TopicRow {
  id: string; code: string; name: string; parentTopicId: string | null; courseId: string | null; sortOrder: number; status: string
  skill: string | null; bandMin: number | null; bandMax: number | null; hasChildren?: boolean
}
const course = { id: 'c1', code: 'FOUNDATION', name: 'Nền tảng 5.5', bandLevel: 5.5, coverImageUrl: null, description: null, status: 'ACTIVE', createdAt: '', updatedAt: '' }
const topics: TopicRow[] = [
  { id: 't1', code: 'WRITING', name: 'Viết học thuật', parentTopicId: null, courseId: 'c1', sortOrder: 1, status: 'ACTIVE', skill: 'WRITING', bandMin: 5, bandMax: 6, hasChildren: true },
  { id: 't2', code: 'PARAPHRASE', name: 'Diễn đạt lại', parentTopicId: 't1', courseId: 'c1', sortOrder: 1, status: 'ACTIVE', skill: 'WRITING', bandMin: 5, bandMax: 6 },
  { id: 't3', code: 'COHESION', name: 'Liên kết câu', parentTopicId: 't1', courseId: 'c1', sortOrder: 2, status: 'ACTIVE', skill: 'WRITING', bandMin: null, bandMax: null },
]
const lessonRow = { id: 'l1', topicId: 't1', code: 'L1', title: 'Viết mở bài', summary: null, sortOrder: 1, status: 'DRAFT', estimatedMinutes: null, blockCount: 1, knowledgePointCount: 1 }

/** What the content search endpoints hold; each test sets the rows it needs. */
const db: { courses: unknown[]; topics: TopicRow[]; lessons: unknown[]; pageSize: number | null; failOnce: string | null } = { courses: [], topics: [], lessons: [], pageSize: null, failOnce: null }
function byOrder(a: TopicRow, b: TopicRow) { return a.sortOrder - b.sortOrder || a.code.localeCompare(b.code) }
async function search(resource: string, _schema: unknown, filters: Record<string, string | undefined>, _cursor: string | null, _signal?: AbortSignal, size = 20) {
  if (db.failOnce === resource && !filters.ids) { db.failOnce = null; throw new HttpError(503, 'Không tải được khóa học') }
  let rows: unknown[]
  if (resource === 'courses') rows = db.courses.filter((row) => !filters.ids || (row as { id: string }).id === filters.ids)
  else if (resource === 'topics') {
    const found = db.topics
      .filter((row) => !filters.ids || row.id === filters.ids)
      .filter((row) => !filters.courseId || (row.courseId ?? 'unassigned') === filters.courseId)
      .filter((row) => !filters.parentId || (row.parentTopicId ?? 'root') === filters.parentId)
      .sort(byOrder)
    rows = filters.sort === 'orderDesc' ? found.reverse() : found
  } else if (resource.endsWith('/lessons')) rows = db.lessons.filter((row) => !filters.ids || (row as { id: string }).id === filters.ids)
  else rows = []
  const limit = Math.min(size, db.pageSize ?? size)
  const more = rows.length > limit
  return cursorPage(rows.slice(0, limit), { size: limit, hasMore: more, nextCursor: more ? 'next' : null, totalElements: rows.length })
}
/** Times the course list itself (not a lookup of one course) was requested. */
const courseListLoads = () => content.searchContent.mock.calls.filter(([resource, , filters]) => resource === 'courses' && !filters.ids).length
/** Times the topics of one branch of the selected course were requested. */
const branchLoads = (parentId: string) => content.searchContent.mock.calls.filter(([resource, , filters]) => resource === 'topics' && filters.courseId === 'c1' && filters.parentId === parentId).length

function show() { return render(<MemoryRouter><CoursesPage /></MemoryRouter>) }
/** Steps into the branch under "Viết học thuật", which lists its children in place of the top level. */
async function openBranch() {
  fireEvent.click(await screen.findByRole('button', { name: 'Thu gọn Viết học thuật' }))
  await screen.findByRole('article', { name: 'Diễn đạt lại' })
}
/** Opens the actions menu of one topic row and picks an action from it. */
async function pick(topic: string, action: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Thao tác với ${topic}` }))
  fireEvent.click(screen.getByRole('menuitem', { name: action }))
}
/** Same as pick, for a child of "Viết học thuật". */
async function pickChild(topic: string, action: string) {
  await openBranch()
  await pick(topic, action)
}
describe('CoursesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.updateTopic.mockReset()
    api.reorderTopics.mockReset()
    media.uploadAdminImage.mockReset()
    codes.fetchCodeSettings.mockReset().mockResolvedValue([])
    codes.fetchCodeSuggestion.mockReset()
    db.courses = [course]
    db.topics = topics
    db.lessons = []
    db.pageSize = null
    db.failOnce = null
    content.searchContent.mockReset().mockImplementation(search)
    api.reorderTopics.mockResolvedValue(undefined)
    lessons.fetchLesson.mockResolvedValue({ id: 'l1', topicId: 't1', title: 'Viết mở bài' })
    api.createCourse.mockResolvedValue(course)
    media.uploadAdminImage.mockResolvedValue({ mediaReference: 'content-image/author-1/cover.png', mediaUrl: 'https://storage.example/content-image/author-1/cover.png', contentType: 'image/png', sizeBytes: 3 })
    api.updateCourse.mockResolvedValue(course)
    api.createTopic.mockResolvedValue(topics[0])
    api.updateTopic.mockResolvedValue(topics[0])
  })
  it('shows the top-level topics of the course, and its child topics only once their branch is opened', async () => {
    show()
    const parent = await screen.findByRole('article', { name: 'Viết học thuật' })
    expect(within(parent).getByRole('button', { name: 'Mở bài học' })).toBeEnabled()
    expect(screen.queryByRole('article', { name: 'Diễn đạt lại' })).not.toBeInTheDocument()
    expect(content.searchContent).toHaveBeenCalledWith('topics', expect.anything(), { courseId: 'c1', parentId: 'root' }, null, expect.anything(), undefined)
    fireEvent.click(within(parent).getByRole('button', { name: 'Thu gọn Viết học thuật' }))
    expect(await screen.findByRole('article', { name: 'Diễn đạt lại' })).toBeInTheDocument()
    expect(screen.getByRole('article', { name: 'Liên kết câu' })).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Viết học thuật' })).not.toBeInTheDocument()
    expect(content.searchContent).toHaveBeenCalledWith('topics', expect.anything(), { courseId: 'c1', parentId: 't1' }, null, expect.anything(), undefined)
  })

  it('opens the lessons of a topic in a panel over this page instead of going to another one', async () => {
    db.lessons = [lessonRow]
    show()
    const parent = await screen.findByRole('article', { name: 'Viết học thuật' })
    fireEvent.click(within(parent).getByRole('button', { name: 'Mở bài học' }))
    const drawer = screen.getByRole('dialog', { name: 'Viết học thuật' })
    expect(drawer).toHaveClass('adm-drawer--xl')
    expect(await within(drawer).findByText('Viết mở bài')).toBeInTheDocument()
    expect(content.searchContent).toHaveBeenCalledWith('topics/t1/lessons', expect.anything(), { q: '' }, null, expect.anything(), undefined)
    fireEvent.click(within(drawer).getByRole('button', { name: 'Đóng' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('article', { name: 'Viết học thuật' })).toBeInTheDocument()
  })

  it('opens a lesson editor from its deep link', async () => {
    db.lessons = [lessonRow]
    lessons.fetchLesson.mockResolvedValueOnce({ id: 'l1', topicId: 't1', title: 'Viết mở bài' }).mockReturnValueOnce(new Promise(() => {}))
    render(<MemoryRouter initialEntries={['/content-author/courses?lesson=l1']}><CoursesPage /></MemoryRouter>)
    expect(await screen.findByRole('dialog', { name: 'Viết mở bài' })).toBeInTheDocument()
    expect(lessons.fetchLesson).toHaveBeenCalledWith('l1', expect.anything())
    expect(content.searchContent).toHaveBeenCalledWith('topics', expect.anything(), { ids: 't1' }, null, expect.anything(), 1)
    expect(content.searchContent).toHaveBeenCalledWith('topics/t1/lessons', expect.anything(), { ids: 'l1' }, null, expect.anything(), 1)
  })
  it('creates a course with a numeric band', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Tạo khóa học' }))
    const form = screen.getByRole('form', { name: 'Tạo khóa học' })
    fireEvent.change(within(form).getByLabelText('Mã khóa học'), { target: { value: 'INTENSIVE_70' } })
    fireEvent.change(within(form).getByLabelText('Tên khóa học'), { target: { value: 'Intensive 7.0' } })
    fireEvent.change(within(form).getByLabelText('Band khóa học'), { target: { value: '7' } })
    const file = new File(['png'], 'cover.png', { type: 'image/png' })
    fireEvent.change(within(form).getByLabelText('Ảnh bìa khóa học'), { target: { files: [file] } })
    await waitFor(() => expect(media.uploadAdminImage).toHaveBeenCalledWith('/api/content/admin/media/image', file))
    fireEvent.change(within(form).getByLabelText('Mô tả khóa học'), { target: { value: 'Lộ trình nền tảng.' } })
    fireEvent.submit(form)
    await waitFor(() => expect(api.createCourse).toHaveBeenCalledWith({ code: 'INTENSIVE_70', name: 'Intensive 7.0', bandLevel: 7, coverImageUrl: 'content-image/author-1/cover.png', description: 'Lộ trình nền tảng.', status: 'INACTIVE', free: false, bannerImageUrl: null, skillUnlockPoints: {}, comboUnlockPoints: null }))
  })
  it('selects the course that was just created once the list has reloaded', async () => {
    const created = { ...course, id: 'c2', code: 'INTENSIVE_70', name: 'Intensive 7.0', bandLevel: 7 }
    api.createCourse.mockResolvedValue(created)
    show()
    await screen.findByRole('heading', { name: 'Nền tảng 5.5' })
    db.courses = [course, created]
    fireEvent.click(screen.getByRole('button', { name: 'Tạo khóa học' }))
    const form = screen.getByRole('form', { name: 'Tạo khóa học' })
    fireEvent.change(within(form).getByLabelText('Mã khóa học'), { target: { value: 'INTENSIVE_70' } })
    fireEvent.change(within(form).getByLabelText('Tên khóa học'), { target: { value: 'Intensive 7.0' } })
    fireEvent.change(within(form).getByLabelText('Band khóa học'), { target: { value: '7' } })
    fireEvent.submit(form)
    expect(await screen.findByRole('heading', { name: 'Intensive 7.0' })).toBeInTheDocument()
  })
  it('refuses a band another course holds before asking the server', async () => {
    show()
    await screen.findByRole('heading', { name: 'Nền tảng 5.5' })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo khóa học' }))
    const form = screen.getByRole('form', { name: 'Tạo khóa học' })
    fireEvent.change(within(form).getByLabelText('Mã khóa học'), { target: { value: 'OTHER' } })
    fireEvent.change(within(form).getByLabelText('Tên khóa học'), { target: { value: 'Other' } })
    fireEvent.change(within(form).getByLabelText('Band khóa học'), { target: { value: '5.5' } })
    fireEvent.submit(form)
    expect(await screen.findByRole('alert')).toHaveTextContent('Band 5.5 đã có khóa học "Nền tảng 5.5"')
    expect(api.createCourse).not.toHaveBeenCalled()
  })
  it('updates course status without sending its code', async () => {
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa khóa học' }))
    const form = screen.getByRole('form', { name: 'Sửa khóa học' })
    fireEvent.change(within(form).getByLabelText('Trạng thái khóa học'), { target: { value: 'INACTIVE' } })
    fireEvent.change(within(form).getByLabelText('Mô tả khóa học'), { target: { value: 'Mô tả mới' } })
    fireEvent.submit(form)
    await waitFor(() => expect(api.updateCourse).toHaveBeenCalledWith('c1', { name: course.name, bandLevel: 5.5, status: 'INACTIVE', coverImageUrl: null, description: 'Mô tả mới', skillUnlockPoints: {}, comboUnlockPoints: null, free: false, bannerImageUrl: null }))
  })
  it('deletes a course from its edit drawer, closes the drawer and reloads the list', async () => {
    const other = { ...course, id: 'c2', code: 'INTENSIVE_70', name: 'Intensive 7.0', bandLevel: 7 }
    db.courses = [course, other]
    api.deleteCourse.mockResolvedValue(undefined)
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa khóa học' }))
    db.courses = [other]
    fireEvent.click(within(screen.getByRole('form', { name: 'Sửa khóa học' })).getByRole('button', { name: 'Xóa khóa học' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Xóa khóa học' }))
    await waitFor(() => expect(api.deleteCourse).toHaveBeenCalledExactlyOnceWith('c1'))
    expect(await screen.findByRole('heading', { name: 'Intensive 7.0' })).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Sửa khóa học' })).not.toBeInTheDocument()
    expect(courseListLoads()).toBe(2)
  })
  it('does not ask for the band range of a topic', async () => {
    show()
    await pickChild('Diễn đạt lại', 'Sửa chủ đề')
    const form = screen.getByRole('form', { name: 'Sửa chủ đề' })
    expect(within(form).queryByLabelText('Band thấp nhất')).not.toBeInTheDocument()
    expect(within(form).queryByLabelText('Band cao nhất')).not.toBeInTheDocument()
  })
  it('shows the skill lock error in Vietnamese', async () => {
    api.updateTopic.mockRejectedValue(new HttpError(409, 'Skill locked', { details: { code: 'TOPIC_SKILL_LOCKED' } }))
    show()
    await pickChild('Diễn đạt lại', 'Sửa chủ đề')
    const form = screen.getByRole('form', { name: 'Sửa chủ đề' })
    fireEvent.click(within(form).getByRole('radio', { name: 'Đọc' }))
    fireEvent.submit(form)
    expect(await screen.findByRole('alert')).toHaveTextContent('Chủ đề đã có bài xuất bản, không đổi kỹ năng được')
  })
  it('creates a top-level topic in the selected course and offers no way to nest it', async () => {
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm chủ đề' }))
    const form = screen.getByRole('form', { name: 'Tạo chủ đề' })
    expect(within(form).queryByLabelText('Chủ đề cha')).not.toBeInTheDocument()
    fireEvent.change(within(form).getByLabelText('Mã chủ đề'), { target: { value: 'ESSAY' } })
    fireEvent.change(within(form).getByLabelText('Tên chủ đề'), { target: { value: 'Viết bài luận' } })
    fireEvent.click(within(form).getByRole('radio', { name: 'Viết' }))
    // The position comes from the last top-level topic, so saving waits until that lookup has answered.
    await waitFor(() => expect(within(form).getByRole('button', { name: 'Lưu chủ đề' })).toBeEnabled())
    fireEvent.submit(form)
    await waitFor(() => expect(api.createTopic).toHaveBeenCalledWith(expect.objectContaining({ parentTopicId: null, courseId: 'c1', code: 'ESSAY', skill: 'WRITING', sortOrder: 2 })))
  })

  it('has no action to add a child topic in a row menu', async () => {
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Thao tác với Viết học thuật' }))
    expect(screen.getByRole('menuitem', { name: 'Sửa chủ đề' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /chủ đề con/ })).not.toBeInTheDocument()
  })

  it('reorders siblings with one atomic call that carries the whole group', async () => {
    show()
    await pickChild('Diễn đạt lại', 'Đưa xuống')
    await waitFor(() => expect(api.reorderTopics).toHaveBeenCalledTimes(1))
    expect(api.reorderTopics).toHaveBeenCalledWith('t1', ['t3', 't2'])
    expect(content.searchContent).toHaveBeenCalledWith('topics', expect.anything(), { parentId: 't1' }, null, undefined, 50)
    expect(api.updateTopic).not.toHaveBeenCalled()
    await waitFor(() => expect(branchLoads('t1')).toBe(2))
  })

  it('sends only the top-level topics of the same course when reordering them', async () => {
    db.topics = [
      { ...topics[0]!, id: 'r1', code: 'R1', name: 'Gốc một', sortOrder: 1, hasChildren: false },
      { ...topics[0]!, id: 'x', code: 'X', name: 'Gốc khóa khác', courseId: 'c2', sortOrder: 2, hasChildren: false },
      { ...topics[0]!, id: 'r2', code: 'R2', name: 'Gốc hai', sortOrder: 3, hasChildren: false },
    ]
    show()
    await pick('Gốc một', 'Đưa xuống')
    await waitFor(() => expect(api.reorderTopics).toHaveBeenCalledTimes(1))
    expect(api.reorderTopics).toHaveBeenCalledWith(null, ['r2', 'r1'])
  })

  it('lets tied siblings be reordered, since the server numbers the group again', async () => {
    db.topics = [
      { ...topics[0]! }, { ...topics[1]!, sortOrder: 4 }, { ...topics[2]!, sortOrder: 4 },
      { ...topics[1]!, id: 't4', code: 'SUMMARY', name: 'Tóm tắt', sortOrder: 8 },
      { ...topics[1]!, id: 't5', parentTopicId: 'outside-course', code: 'OTHER', name: 'Chủ đề khác', sortOrder: 4 },
      { ...topics[1]!, id: 't6', parentTopicId: 'outside-course', code: 'OTHER_NEXT', name: 'Chủ đề kế', sortOrder: 5 },
    ]
    show()
    await openBranch()
    fireEvent.click(await screen.findByRole('button', { name: 'Thao tác với Diễn đạt lại' }))
    const up = screen.getByRole('menuitem', { name: 'Đưa lên' })
    expect(up).toBeEnabled()
    expect(screen.queryByText(/thứ tự trùng/)).not.toBeInTheDocument()
    fireEvent.click(up)
    await waitFor(() => expect(api.reorderTopics).toHaveBeenCalledTimes(1))
    // Tied topics are shown by code (COHESION, PARAPHRASE, SUMMARY); moving PARAPHRASE up swaps it with COHESION.
    expect(api.reorderTopics).toHaveBeenCalledWith('t1', ['t2', 't3', 't4'])
  })

  it('shows the server message and reloads the list when the reorder fails', async () => {
    api.reorderTopics.mockRejectedValue(new HttpError(503, 'Chưa lưu được thứ tự'))
    show()
    await pickChild('Diễn đạt lại', 'Đưa xuống')
    await waitFor(() => expect(branchLoads('t1')).toBe(2))
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa lưu được thứ tự')
    expect(screen.getByRole('alert')).toHaveTextContent('Kiểm tra lại thứ tự trong danh sách trước khi thử lại.')
    expect(api.updateTopic).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Thao tác với Diễn đạt lại' })).toBeEnabled())
  })

  it('asks for the whole group to be loaded before reordering a group too large for one page', async () => {
    // One page holds 50 topics, so a course with 51 top-level ones cannot be read in one go.
    db.topics = Array.from({ length: 51 }, (_, index) => ({ ...topics[0]!, id: `r${index + 1}`, code: `R${String(index + 1).padStart(2, '0')}`, name: `Gốc ${index + 1}`, courseId: 'c1', sortOrder: index + 1, hasChildren: false }))
    // The page has all of them loaded, which is when the arrows are offered; the reorder request is still capped at 50.
    content.searchContent.mockImplementation((resource, schema, filters, cursor, signal, size) => search(resource, schema, filters, cursor, signal, size ?? 100))
    show()
    await pick('Gốc 1', 'Đưa xuống')
    const dialog = await screen.findByRole('dialog', { name: 'Đổi thứ tự chủ đề' })
    expect(within(dialog).getByText('Cần tải đủ nhóm chủ đề cùng cấp trước khi đổi thứ tự.')).toBeInTheDocument()
    expect(await within(dialog).findByText('R01 · Gốc 1')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Lưu' })).toBeDisabled()
    expect(api.reorderTopics).not.toHaveBeenCalled()
  })

  it('keeps the edited fields and the position when the server reports a sibling conflict, without normalizing or retrying', async () => {
    db.topics = [topics[0]!, { ...topics[1]!, sortOrder: 4 }, { ...topics[2]!, sortOrder: 4 }]
    const message = 'Thứ tự 5 đã có chủ đề khác cùng cấp'
    api.updateTopic.mockRejectedValue(new HttpError(409, message, { message, details: { code: 'SORT_ORDER_TAKEN' } }))
    show()
    await pickChild('Diễn đạt lại', 'Sửa chủ đề')
    const form = screen.getByRole('form', { name: 'Sửa chủ đề' })
    fireEvent.change(within(form).getByLabelText('Tên chủ đề'), { target: { value: 'Tên đang chỉnh sửa' } })
    fireEvent.submit(form)
    expect((await screen.findByRole('alert')).textContent).toBe(message)
    expect(api.updateTopic).toHaveBeenCalledExactlyOnceWith('t2', {
      name: 'Tên đang chỉnh sửa', description: null, parentTopicId: 't1', courseId: 'c1', skill: 'WRITING',
      bandMin: 5, bandMax: 6, sortOrder: 4, status: 'ACTIVE',
    })
    expect(within(form).getByLabelText('Tên chủ đề')).toHaveValue('Tên đang chỉnh sửa')
    expect(within(form).queryByLabelText('Thứ tự chủ đề')).not.toBeInTheDocument()
    expect(within(form).getByRole('button', { name: 'Lưu chủ đề' })).toBeEnabled()
    expect(branchLoads('t1')).toBe(1)
    fireEvent.click(within(form).getByRole('button', { name: 'Hủy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Thao tác với Diễn đạt lại' }))
    expect(screen.getByRole('menuitem', { name: 'Đưa xuống' })).toBeDisabled()
    expect(api.updateTopic).toHaveBeenCalledTimes(1)
  })

  it('offers retry after a list failure', async () => {
    db.failOnce = 'courses'
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được khóa học')
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByRole('article', { name: 'Viết học thuật' })).toBeInTheDocument()
  })

  it('opens course and topic forms in a right drawer, one at a time', async () => {
    show()
    await pickChild('Diễn đạt lại', 'Sửa chủ đề')
    const drawer = screen.getByRole('dialog', { name: 'Sửa chủ đề' })
    expect(drawer).toHaveClass('adm-drawer')
    expect(within(drawer).getByRole('form', { name: 'Sửa chủ đề' })).toBeInTheDocument()
    // The page behind the drawer is out of reach, so a second form cannot be opened over it.
    expect(screen.queryByRole('button', { name: 'Sửa khóa học' })).not.toBeInTheDocument()
    fireEvent.click(within(drawer).getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sửa khóa học' }))
    expect(screen.getByRole('dialog', { name: 'Sửa khóa học' })).toHaveClass('adm-drawer')
  })

  it('reloads the list and closes the drawer after a course is saved', async () => {
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa khóa học' }))
    fireEvent.submit(screen.getByRole('form', { name: 'Sửa khóa học' }))
    await waitFor(() => expect(courseListLoads()).toBe(2))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not move the only topic of a group, up or down', async () => {
    db.topics = [{ ...topics[0]!, hasChildren: false }]
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Thao tác với Viết học thuật' }))
    expect(screen.getByRole('menuitem', { name: 'Đưa lên' })).toBeDisabled()
    expect(screen.getByRole('menuitem', { name: 'Đưa xuống' })).toBeDisabled()
    expect(api.reorderTopics).not.toHaveBeenCalled()
  })

  it('does not move a topic while only part of its group is loaded', async () => {
    db.topics = [{ ...topics[0]!, hasChildren: false }, { ...topics[0]!, id: 't9', code: 'SECOND', name: 'Chủ đề hai', sortOrder: 2, hasChildren: false }]
    db.pageSize = 1
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Thao tác với Viết học thuật' }))
    expect(screen.getByRole('menuitem', { name: 'Đưa xuống' })).toBeDisabled()
    expect(screen.getByRole('menuitem', { name: 'Đưa lên' })).toBeDisabled()
    expect(api.reorderTopics).not.toHaveBeenCalled()
    expect(api.updateTopic).not.toHaveBeenCalled()
  })

  it('locks reorder and other editors while a topic form is open', async () => {
    show()
    await pickChild('Diễn đạt lại', 'Sửa chủ đề')
    expect(screen.getByRole('button', { hidden: true, name: 'Thao tác với Diễn đạt lại' })).toBeDisabled()
    expect(screen.getByRole('button', { hidden: true, name: 'Thao tác với Liên kết câu' })).toBeDisabled()
    fireEvent.click(within(screen.getByRole('form', { name: 'Sửa chủ đề' })).getByRole('button', { name: 'Hủy' }))
    expect(screen.getByRole('button', { name: 'Thao tác với Diễn đạt lại' })).toBeEnabled()
  })

  it('shows the skill and the status of every topic, and no band range', async () => {
    show()
    const parent = await screen.findByRole('article', { name: 'Viết học thuật' })
    expect(parent).toHaveTextContent('Viết')
    expect(parent).not.toHaveTextContent('5.0 – 6.0')
    expect(parent).toHaveTextContent('1 chủ đề con')
    expect(parent).toHaveTextContent('Đang dùng')
    fireEvent.click(within(parent).getByRole('button', { name: 'Thu gọn Viết học thuật' }))
    expect(await screen.findByRole('article', { name: 'Liên kết câu' })).not.toHaveTextContent('Mọi band')
  })

  it('steps into one branch at a time and back to the top level, with no collapse-all button', async () => {
    show()
    await openBranch()
    expect(screen.getByText('Viết học thuật')).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Viết học thuật' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /tất cả/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Về cấp đầu' }))
    expect(await screen.findByRole('article', { name: 'Viết học thuật' })).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Diễn đạt lại' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Về cấp đầu' })).not.toBeInTheDocument()
  })

  describe('skill groups', () => {
    const mixed: TopicRow[] = [
      { id: 'r1', code: 'R1', name: 'Đọc một', parentTopicId: null, courseId: 'c1', sortOrder: 1, status: 'ACTIVE', skill: 'READING', bandMin: null, bandMax: null },
      { id: 'l1', code: 'L1', name: 'Nghe một', parentTopicId: null, courseId: 'c1', sortOrder: 2, status: 'ACTIVE', skill: 'LISTENING', bandMin: null, bandMax: null },
      { id: 'r2', code: 'R2', name: 'Đọc hai', parentTopicId: null, courseId: 'c1', sortOrder: 3, status: 'INACTIVE', skill: 'READING', bandMin: null, bandMax: null },
      { id: 'w1', code: 'W1', name: 'Viết một', parentTopicId: null, courseId: 'c1', sortOrder: 4, status: 'ACTIVE', skill: 'WRITING', bandMin: null, bandMax: null },
    ]
    beforeEach(() => { db.topics = mixed })

    it('groups the topics by skill in the order a learner sees them, with a count and how many are stopped', async () => {
      show()
      await screen.findByRole('article', { name: 'Đọc một' })
      const headers = screen.getAllByRole('heading', { level: 3 })
      expect(headers.map((heading) => heading.textContent)).toEqual([
        expect.stringContaining('Listening'), expect.stringContaining('Reading'), expect.stringContaining('Writing'),
      ])
      expect(screen.getByRole('button', { name: /^Reading/ })).toHaveTextContent('2 chủ đề')
      expect(screen.getByRole('button', { name: /^Reading/ })).toHaveTextContent('1 ngừng dùng')
      expect(screen.getByRole('button', { name: /^Listening/ })).not.toHaveTextContent('ngừng dùng')
    })

    it('folds one skill away without touching the others, and opens it again', async () => {
      show()
      const reading = await screen.findByRole('button', { name: /^Reading/ })
      expect(reading).toHaveAttribute('aria-expanded', 'true')
      fireEvent.click(reading)
      expect(reading).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByRole('article', { name: 'Đọc một' })).not.toBeInTheDocument()
      expect(screen.getByRole('article', { name: 'Nghe một' })).toBeInTheDocument()
      fireEvent.click(reading)
      expect(screen.getByRole('article', { name: 'Đọc một' })).toBeInTheDocument()
    })

    it('folds and opens every skill at once', async () => {
      show()
      await screen.findByRole('article', { name: 'Đọc một' })
      expect(screen.getByRole('button', { name: 'Mở tất cả' })).toBeDisabled()
      fireEvent.click(screen.getByRole('button', { name: 'Thu gọn tất cả' }))
      expect(screen.queryByRole('article')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Thu gọn tất cả' })).toBeDisabled()
      fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả' }))
      expect(screen.getAllByRole('article')).toHaveLength(4)
    })

    it('moves a topic past the next topic of its own skill, not past one of another skill', async () => {
      show()
      await pick('Đọc một', 'Đưa xuống')
      await waitFor(() => expect(api.reorderTopics).toHaveBeenCalledWith(null, ['r2', 'l1', 'r1', 'w1']))
    })

    it('leaves out the skill chip on a row because its group names the skill', async () => {
      show()
      const row = await screen.findByRole('article', { name: 'Đọc một' })
      expect(row.querySelector('.adm-topic-skill')).toBeNull()
    })
  })

  it('puts Thêm chủ đề in the course header beside Sửa khóa học, not above the table', async () => {
    show()
    const add = await screen.findByRole('button', { name: 'Thêm chủ đề' })
    const edit = screen.getByRole('button', { name: 'Sửa khóa học' })
    expect(add.parentElement).toBe(edit.parentElement)
    expect(add.closest('.adm-course-head')).not.toBeNull()
    expect(within(screen.getByRole('region', { name: 'Danh sách chủ đề' })).queryByRole('button', { name: 'Thêm chủ đề' })).not.toBeInTheDocument()
  })

  it('closes a row menu with Esc and gives the focus back to its button', async () => {
    show()
    const trigger = await screen.findByRole('button', { name: 'Thao tác với Viết học thuật' })
    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menu', { name: 'Thao tác với Viết học thuật' })).toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Sửa chủ đề' }), { key: 'Escape' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu', { name: 'Thao tác với Viết học thuật' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('closes a row menu when the pointer goes down outside it', async () => {
    show()
    const trigger = await screen.findByRole('button', { name: 'Thao tác với Viết học thuật' })
    fireEvent.click(trigger)
    fireEvent.pointerDown(document.body)
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('switches between course tabs with a count each, and lists topics that belong to no course', async () => {
    const other = { ...course, id: 'c2', code: 'INTENSIVE', name: 'Cấp tốc 7.0', bandLevel: 7, status: 'INACTIVE', topicCount: 0 }
    db.courses = [{ ...course, topicCount: 3 }, other]
    db.topics = [...topics, { ...topics[0]!, id: 't9', code: 'LOOSE', name: 'Chủ đề lẻ', parentTopicId: null, courseId: null, skill: null, hasChildren: false }]
    show()
    const tablist = await screen.findByRole('tablist', { name: 'Khóa học' })
    await waitFor(() => expect(within(tablist).getAllByRole('tab')).toHaveLength(3))
    const tabs = within(tablist).getAllByRole('tab')
    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    expect(within(tabs[0]!).getByLabelText('3 chủ đề')).toBeInTheDocument()
    expect(tabs[1]).toHaveTextContent('Ngừng dùng')
    await waitFor(() => expect(within(tabs[2]!).getByLabelText('1 chủ đề')).toBeInTheDocument())
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName(/Nền tảng 5.5/)
    fireEvent.click(tabs[2]!)
    expect(screen.getByRole('heading', { name: 'Chủ đề chưa gán khóa' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Chưa chọn kỹ năng/ })).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByRole('article', { name: 'Chủ đề lẻ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sửa khóa học' })).not.toBeInTheDocument()
    fireEvent.click(tabs[1]!)
    expect(await screen.findByText('Khóa này chưa có chủ đề. Bấm “Thêm chủ đề” ở trên để bắt đầu.')).toBeInTheDocument()
  })

  it('moves between course tabs with the arrow keys, wrapping around', async () => {
    db.courses = [course, { ...course, id: 'c2', code: 'INTENSIVE', name: 'Cấp tốc 7.0' }]
    show()
    const tablist = await screen.findByRole('tablist', { name: 'Khóa học' })
    await waitFor(() => expect(within(tablist).getAllByRole('tab')).toHaveLength(3))
    const tabs = within(tablist).getAllByRole('tab')
    tabs[0]!.focus()
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowLeft' })
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[2]).toHaveFocus()
    fireEvent.keyDown(tabs[2]!, { key: 'ArrowRight' })
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(tabs[0]!, { key: 'End' })
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(tabs[2]!, { key: 'Home' })
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[1]).toHaveAttribute('tabindex', '-1')
  })

  it('stops a topic after confirmation in a popup, with its whole record and only the status changed', async () => {
    show()
    await pickChild('Diễn đạt lại', 'Ngừng dùng')
    const popup = await screen.findByRole('alertdialog')
    expect(popup).toHaveTextContent('Ngừng dùng chủ đề?')
    expect(popup).toHaveTextContent('Diễn đạt lại')
    expect(api.updateTopic).not.toHaveBeenCalled()
    fireEvent.click(within(popup).getByRole('button', { name: 'Ngừng dùng' }))
    await waitFor(() => expect(api.updateTopic).toHaveBeenCalledExactlyOnceWith('t2', {
      parentTopicId: 't1', courseId: 'c1', name: 'Diễn đạt lại', description: null, skill: 'WRITING', bandMin: 5, bandMax: 6, sortOrder: 1, status: 'INACTIVE',
    }))
    await waitFor(() => expect(branchLoads('t1')).toBe(2))
  })

  it('keeps a topic when the popup is declined', async () => {
    show()
    await pickChild('Diễn đạt lại', 'Ngừng dùng')
    await answerConfirm(false)
    expect(api.updateTopic).not.toHaveBeenCalled()
    expect(branchLoads('t1')).toBe(1)
  })

  it('offers to resume a stopped topic without asking, and draws only the stopping action in red', async () => {
    db.topics = [topics[0]!, { ...topics[1]!, status: 'INACTIVE' }, topics[2]!]
    show()
    await openBranch()
    fireEvent.click(await screen.findByRole('button', { name: 'Thao tác với Diễn đạt lại' }))
    expect(screen.queryByRole('menuitem', { name: 'Ngừng dùng' })).not.toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Dùng lại' })).not.toHaveClass('is-danger')
    fireEvent.click(screen.getByRole('menuitem', { name: 'Dùng lại' }))
    await waitFor(() => expect(api.updateTopic).toHaveBeenCalledExactlyOnceWith('t2', expect.objectContaining({ status: 'ACTIVE', name: 'Diễn đạt lại' })))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(branchLoads('t1')).toBe(2))
    const next = await screen.findByRole('button', { name: 'Thao tác với Liên kết câu' })
    await waitFor(() => expect(next).toBeEnabled())
    fireEvent.click(next)
    const stop = screen.getByRole('menuitem', { name: 'Ngừng dùng' })
    expect(stop).toHaveClass('is-danger')
    expect(stop.querySelector('svg')).not.toBeNull()
  })

  it('shows why a topic could not be stopped', async () => {
    api.updateTopic.mockRejectedValue(new HttpError(503, 'Chưa lưu được'))
    show()
    await pickChild('Diễn đạt lại', 'Ngừng dùng')
    await answerConfirm(true)
    expect(await screen.findByRole('alert')).toHaveTextContent('Không đổi được trạng thái của “Diễn đạt lại”. Chưa lưu được')
  })
})
