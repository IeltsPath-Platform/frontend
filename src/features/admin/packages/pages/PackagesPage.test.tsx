import { useState } from 'react'
import { cursorPage } from '@/test/cursor-fixtures'
import { AdminSearchContext } from '../../adminSearch'
import type { ContentFilters } from '../../course-drafts/api/contentSearchApi'
import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import { answerConfirm } from '@/test/confirm'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { courseId, makeCatalogPackage, makePackage, packageId, topicId } from '../testFixtures'
import { PackagesPage } from './PackagesPage'

const api = vi.hoisted(() => ({ searchPackages: vi.fn(), getPackage: vi.fn(), previewVersion: vi.fn(), listSchedules: vi.fn(), archivePackage: vi.fn(), restorePackage: vi.fn() }))
const content = vi.hoisted(() => ({ searchContent: vi.fn() }))
vi.mock('../api/packageApi', () => api)
vi.mock('../../course-drafts/api/contentSearchApi', () => content)
function Location() { const location = useLocation(); return <output data-testid="location">{location.pathname + location.search}</output> }
function SearchHarness() {
  const [query, setQuery] = useState('')
  return <AdminSearchContext.Provider value={{ query, setQuery }}><input aria-label="Tìm mã hoặc tiêu đề" value={query} onChange={(event) => setQuery(event.target.value)} /><PackagesPage /><Location /></AdminSearchContext.Provider>
}
function show(path = '/content-author/packages') { render(<MemoryRouter initialEntries={[path]}><SearchHarness /></MemoryRouter>) }
async function choose(label: string, name: string) {
  fireEvent.click(screen.getByRole('button', { name: label }))
  fireEvent.click(await within(screen.getByRole('group', { name: label })).findByRole('button', { name }))
}

describe('PackagesPage', () => {
  beforeEach(() => {
    api.searchPackages.mockReset().mockResolvedValue(cursorPage([makeCatalogPackage()]))
    api.listSchedules.mockReset().mockResolvedValue([])
    content.searchContent.mockReset().mockImplementation(async (resource: string, _schema: unknown, filters: ContentFilters) => {
      const rows = resource === 'courses' ? [{ id: courseId, code: 'COURSE', name: 'Foundation' }]
        : resource === 'topics' ? [{ id: topicId, code: 'TOPIC', name: 'Reading topic', courseId }]
        : resource === `topics/${topicId}/lessons` ? [{ id: 'lesson-one', code: 'LESSON', title: 'Reading lesson' }] : []
      return cursorPage(filters.ids ? rows.filter((row) => row.id === filters.ids) : rows)
    })
  })
  afterEach(() => vi.useRealTimers())
  async function pick(name: string) {
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: 'Hành động của gói READING-PRACTICE-1' }))
    fireEvent.click(screen.getByRole('menuitem', { name }))
  }
  it('hides a published package from learners only after the author confirms', async () => {
    api.searchPackages.mockResolvedValue(cursorPage([{ ...makeCatalogPackage(), status: 'PUBLISHED' }]))
    api.archivePackage.mockReset().mockResolvedValue({})
    show()
    await pick('Lưu trữ gói READING-PRACTICE-1')
    await answerConfirm(false)
    expect(api.archivePackage).not.toHaveBeenCalled()
    await pick('Lưu trữ gói READING-PRACTICE-1')
    await answerConfirm(true)
    await waitFor(() => expect(api.archivePackage).toHaveBeenCalledWith(packageId))
  })
  it('brings an archived package back', async () => {
    api.searchPackages.mockResolvedValue(cursorPage([{ ...makeCatalogPackage(), status: 'ARCHIVED' }]))
    api.restorePackage.mockReset().mockResolvedValue({})
    show()
    await pick('Khôi phục gói READING-PRACTICE-1')
    await waitFor(() => expect(api.restorePackage).toHaveBeenCalledWith(packageId))
    expect(screen.queryByRole('menuitem', { name: 'Lưu trữ gói READING-PRACTICE-1' })).not.toBeInTheDocument()
  })
  it('opens the editor of a package in a side drawer from the actions menu, keeping the catalog behind it', async () => {
    api.getPackage.mockResolvedValue(makePackage())
    show()
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: 'Hành động của gói READING-PRACTICE-1' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Chỉnh sửa gói READING-PRACTICE-1' }))
    expect(screen.getByTestId('location')).toHaveTextContent(`/content-author/packages?package=${packageId}`)
    const drawer = await screen.findByRole('dialog', { name: 'Reading practice' })
    expect(api.getPackage).toHaveBeenCalledWith(packageId, expect.any(AbortSignal))
    expect(await within(drawer).findByRole('button', { name: 'Thêm phần' })).toBeInTheDocument()
    expect(screen.getByRole('table', { hidden: true })).toBeInTheDocument()
    fireEvent.click(within(drawer).getByRole('button', { name: 'Đóng' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Reading practice' })).not.toBeInTheDocument())
    expect(screen.getByTestId('location')).not.toHaveTextContent('package=')
  })
  it('reopens the drawer from the address, so a refresh or a shared link lands on the same package', async () => {
    api.getPackage.mockResolvedValue(makePackage())
    show(`/content-author/packages?package=${packageId}`)
    expect(await screen.findByRole('dialog', { name: 'Reading practice' })).toBeInTheDocument()
  })
  it('ignores a package address that is not an ID', async () => {
    show('/content-author/packages?package=not-a-uuid')
    await screen.findByRole('table')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.getPackage).not.toHaveBeenCalled()
  })
  it('shows the detail of a package from the actions menu without leaving the catalog, on the draft version', async () => {
    api.getPackage.mockResolvedValue(makePackage())
    api.previewVersion.mockResolvedValue({
      sections: [{ sectionId: 's1', title: 'Phần đọc', instructions: null, passage: 'The passage.', audio: null,
        items: [{ questionVersionId: 'qv1', stem: 'Which option is correct?', options: [] }] }],
      answers: [],
    })
    show()
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: 'Hành động của gói READING-PRACTICE-1' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Chi tiết gói READING-PRACTICE-1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Chi tiết gói' })
    expect(await within(dialog).findByText('Which option is correct?')).toBeInTheDocument()
    expect(api.getPackage).toHaveBeenCalledWith(packageId, expect.any(AbortSignal))
    // The draft (version 2) is the one the editor opens on.
    expect(api.previewVersion).toHaveBeenCalledWith(packageId, makePackage().versions.find((version) => version.status === 'DRAFT')!.id, expect.any(AbortSignal))
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/content-author\/packages$/)
  })
  it('folds each section of a preview under its title with the number of questions, and opens it on a click', async () => {
    api.getPackage.mockResolvedValue(makePackage())
    api.previewVersion.mockResolvedValue({
      sections: [
        { sectionId: 's1', title: 'Phần đọc', instructions: null, passage: null, audio: null, items: [{ questionVersionId: 'qv1', stem: 'First stem?', options: [] }] },
        { sectionId: 's2', title: 'Phần nghe', instructions: null, passage: null, audio: null,
          items: [{ questionVersionId: 'qv2', stem: 'Second stem?', options: [] }, { questionVersionId: 'qv3', stem: 'Third stem?', options: [] }] },
      ],
      answers: [],
    })
    show()
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: 'Hành động của gói READING-PRACTICE-1' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Chi tiết gói READING-PRACTICE-1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Chi tiết gói' })
    await within(dialog).findByText('Phần nghe')
    expect(within(dialog).getByText('1 câu')).toBeInTheDocument()
    expect(within(dialog).getByText('2 câu')).toBeInTheDocument()
    expect(within(dialog).getByText('Third stem?')).not.toBeVisible()
    fireEvent.click(within(dialog).getByText('Phần nghe'))
    expect(within(dialog).getByText('Third stem?')).toBeVisible()
    // The numbering runs on across sections.
    expect(within(dialog).getByText('3', { selector: '.adm-pv-question__number' })).toBeInTheDocument()
  })
  it('says so when a package has no version to preview', async () => {
    api.getPackage.mockResolvedValue(makePackage([]))
    show()
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: 'Hành động của gói READING-PRACTICE-1' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Chi tiết gói READING-PRACTICE-1' }))
    expect(await screen.findByText('Gói chưa có phiên bản nào để xem trước.')).toBeInTheDocument()
    expect(api.previewVersion).not.toHaveBeenCalled()
  })
  it('renders the catalog and sends type, status and dependent filters to the server', async () => {
    show()
    expect(await screen.findByRole('link', { name: /READING-PRACTICE-1 · Reading practice/ })).toHaveAttribute('href', `/content-author/packages?package=${packageId}`)
    expect(screen.getByText('Có bản nháp')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Loại gói'), { target: { value: 'TOPIC_TEST' } })
    fireEvent.change(screen.getByLabelText('Trạng thái gói'), { target: { value: 'DRAFT' } })
    await choose('Lọc khóa học', 'COURSE · Foundation')
    await choose('Lọc chủ đề', 'TOPIC · Reading topic')
    await waitFor(() => expect(screen.getByLabelText('Lọc bài học')).toBeEnabled())
    await choose('Lọc bài học', 'LESSON · Reading lesson')
    await waitFor(() => expect(api.searchPackages).toHaveBeenLastCalledWith({ type: 'TOPIC_TEST', status: 'DRAFT', courseId, topicId, lessonId: 'lesson-one', q: undefined, excludeTypes: ['PRACTICE_TEST', 'PLACEMENT_TEST', 'MOCK_TEST'], size: 25 }, null, expect.any(AbortSignal)))
    expect(content.searchContent).toHaveBeenCalledWith('courses', expect.anything(), { ids: courseId }, null, expect.any(AbortSignal), 1)
    await choose('Lọc khóa học', 'Tất cả')
    await waitFor(() => expect(api.searchPackages).toHaveBeenLastCalledWith({ type: 'TOPIC_TEST', status: 'DRAFT', courseId: undefined, topicId: undefined, lessonId: undefined, q: undefined, excludeTypes: ['PRACTICE_TEST', 'PLACEMENT_TEST', 'MOCK_TEST'], size: 25 }, null, expect.any(AbortSignal)))
  })
  it('debounces search for 300 milliseconds and keeps literal percent and underscore text', async () => {
    vi.useFakeTimers()
    show()
    await act(async () => { await Promise.resolve() })
    fireEvent.change(screen.getByLabelText('Tìm mã hoặc tiêu đề'), { target: { value: '  X%_Final  ' } })
    await act(async () => { await vi.advanceTimersByTimeAsync(299) })
    expect(api.searchPackages).toHaveBeenCalledTimes(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    expect(api.searchPackages).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'X%_Final' }), null, expect.any(AbortSignal))
  })
  it('offers retry for catalog failures and then shows the empty state', async () => {
    api.searchPackages.mockRejectedValueOnce(new HttpError(503, 'Chưa tải được gói')).mockResolvedValue(cursorPage([]))
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa tải được gói')
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('Chưa có gói phù hợp')).toBeInTheDocument()
    expect(api.searchPackages).toHaveBeenCalledTimes(2)
  })
  it('leaves practice and placement tests to their own screens by asking the server to exclude them', async () => {
    show()
    expect(await screen.findByRole('link', { name: 'Thư viện luyện đề' })).toHaveAttribute('href', '/content-author/practice-tests')
    expect(screen.getByRole('link', { name: 'Đề đầu vào' })).toHaveAttribute('href', '/content-author/placement-tests')
    const offered = Array.from(screen.getByLabelText('Loại gói').querySelectorAll('option')).map((option) => option.textContent)
    expect(offered).not.toContain('Đề luyện tập')
    expect(offered).not.toContain('Kiểm tra đầu vào')
    expect(screen.queryByLabelText('Lọc kho')).not.toBeInTheDocument()
    expect(api.searchPackages).toHaveBeenCalledWith(expect.objectContaining({ excludeTypes: ['PRACTICE_TEST', 'PLACEMENT_TEST', 'MOCK_TEST'], size: 25 }), null, expect.any(AbortSignal))
  })
  it('loads more catalog rows and starts again from the first page when a filter changes', async () => {
    api.searchPackages.mockImplementation(async (_filters, cursor: string | null) => {
      const page = cursor === 'catalog-third' ? 2 : cursor === 'catalog-second' ? 1 : 0
      return cursorPage([makeCatalogPackage({ id: `00000000-0000-4000-8000-00000000010${page}`, code: `PAGE-${page}`, title: 'Row' })],
        { size: 25, totalElements: cursor ? null : 3, hasMore: page < 2, nextCursor: page === 0 ? 'catalog-second' : page === 1 ? 'catalog-third' : null })
    })
    show()
    expect(await screen.findByRole('table')).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Tải thêm' }))
    expect(api.searchPackages).toHaveBeenLastCalledWith(expect.objectContaining({ size: 25 }), 'catalog-second', expect.any(AbortSignal))
    expect(await screen.findByRole('cell', { name: '2' })).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Tải thêm' }))
    await waitFor(() => expect(api.searchPackages).toHaveBeenLastCalledWith(expect.objectContaining({ size: 25 }), 'catalog-third', expect.any(AbortSignal)))
    await screen.findByRole('link', { name: 'PAGE-2 · Row' })
    fireEvent.change(screen.getByLabelText('Trạng thái gói'), { target: { value: 'DRAFT' } })
    await waitFor(() => expect(api.searchPackages).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'DRAFT' }), null, expect.any(AbortSignal)))
    expect(await screen.findByRole('link', { name: 'PAGE-0 · Row' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'PAGE-1 · Row' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'PAGE-2 · Row' })).not.toBeInTheDocument()
  })
})
