import { cursorPage } from '@/test/cursor-fixtures'
import type { ContentFilters } from '../../course-drafts/api/contentSearchApi'
import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminSearchContext } from '../../adminSearch'
import type { KnowledgeTree } from '../types'
import { KnowledgeGraphPage } from './KnowledgeGraphPage'

const { content, graph, points, settings, auth } = vi.hoisted(() => ({
  graph: { fetchKnowledgeTree: vi.fn() },
  content: { searchContent: vi.fn() },
  points: {
    createKnowledgePoint: vi.fn(), updateKnowledgePoint: vi.fn(),
    replacePrerequisites: vi.fn(), deactivateKnowledgePoint: vi.fn(), activateKnowledgePoint: vi.fn(),
  },
  settings: { fetchCodeSettings: vi.fn(), fetchCodeSuggestion: vi.fn() },
  auth: vi.fn(),
}))
vi.mock('../../course-drafts/api/contentSearchApi', () => content)
vi.mock('../api/knowledgeGraphApi', () => graph)
vi.mock('../api/knowledgePointApi', () => points)
vi.mock('../../code-settings/api/codeSettingsApi', () => settings)
vi.mock('@/features/auth/authSession', () => ({ useAuthSession: auth }))
const tree: KnowledgeTree = {
  nodes: [
    { id: 'a', code: 'R55_SCANNING', name: 'Scanning', skill: 'READING', kind: 'STRATEGY', status: 'ACTIVE', cefrLevel: 'B1', canDo: 'Scan for dates.', scopeIn: 'Short texts.', scopeOut: null, courseId: 'c1', courseName: 'IELTS 5.5', relationCount: 1, band: 5.5, lessonIds: ['l1', 'l2'] },
    { id: 'b', code: 'R60_SKIMMING', name: 'Skimming', skill: 'READING', kind: 'STRATEGY', status: 'ACTIVE', cefrLevel: 'B2', canDo: 'Skim a passage.', relationCount: 1 },
    { id: 'c', code: 'S60_PART2', name: 'Long turn', skill: 'SPEAKING', kind: 'STRATEGY', status: 'INACTIVE', cefrLevel: 'B2', canDo: 'Talk for two minutes.', relationCount: 0 },
  ],
  edges: [{ from: 'a', to: 'b' }],
}

const record = (id: string, code: string, name: string, extra: object = {}) => ({
  id, topicId: 't1', code, name, kind: 'STRATEGY', learningType: 'PROCEDURE', skill: 'READING', description: 'Old description',
  status: 'ACTIVE', cefrLevel: 'B1', canDo: 'Scan for dates.', scopeIn: 'Short texts.', scopeOut: null, ...extra,
})
const allPoints = [record('a', 'R55_SCANNING', 'Scanning'), record('b', 'R60_SKIMMING', 'Skimming', { cefrLevel: 'B2' })]


let editPrerequisites: typeof allPoints = []
async function searchFixture(resource: string, _schema: unknown, filters: ContentFilters, _cursor: string | null, _signal?: AbortSignal, size?: number) {
  if (resource === 'courses') return cursorPage([{ id: 'c1', code: 'IELTS_5_5', name: 'IELTS 5.5' }])
  if (resource === 'topics') return cursorPage([{ id: 't1', code: 'READING_1', name: 'Reading basics' }])
  if (resource.endsWith('/relations')) {
    if (size === 50) return cursorPage(editPrerequisites)
    const related = resource.includes('/a/') && filters.direction === 'DEPENDENTS' ? [tree.nodes[1]!]
      : resource.includes('/b/') && filters.direction === 'PREREQUISITES' ? [tree.nodes[0]!] : []
    return cursorPage(related)
  }
  expect(resource).toBe('knowledge-points')
  if (filters.ids) return cursorPage(tree.nodes.filter((node) => node.id === filters.ids).map((node) => ({ ...node, ...allPoints.find((point) => point.id === node.id) })))
  if (filters.flagged) return cursorPage(filters.skill === 'READING' ? [] : [tree.nodes[2]!])
  if (filters.q === 'zzz') return cursorPage([])
  if (filters.q === 'scan') return cursorPage([tree.nodes[0]!])
  if (filters.q === 'skim') return cursorPage([tree.nodes[1]!])
  return cursorPage(tree.nodes.filter((node) => (!filters.skill || node.skill === filters.skill) && node.id !== filters.excludeId && (filters.includeInactive || node.status === 'ACTIVE')))
}
const pointTable = () => screen.getByRole('table', { name: 'Danh sách knowledge point' })
async function openChart() {
  fireEvent.click(await screen.findByRole('button', { name: 'Sơ đồ Reading' }))
  return screen.findByRole('dialog', { name: 'Sơ đồ Reading' })
}

function renderPage(query = '', path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AdminSearchContext.Provider value={{ query, setQuery: vi.fn() }}>
        <KnowledgeGraphPage />
      </AdminSearchContext.Provider>
    </MemoryRouter>,
  )
}

describe('KnowledgeGraphPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.mockReturnValue({ userId: 'author-1', roles: ['CONTENT_AUTHOR'] })
    content.searchContent.mockReset().mockImplementation(searchFixture)
    graph.fetchKnowledgeTree.mockResolvedValue(tree)
    settings.fetchCodeSettings.mockResolvedValue([])
    editPrerequisites = []
    tree.nodes[2]!.status = 'ACTIVE'
    points.createKnowledgePoint.mockResolvedValue(record('n', 'R55_NEW', 'New one'))
    points.updateKnowledgePoint.mockResolvedValue(allPoints[0])
    points.replacePrerequisites.mockResolvedValue(undefined)
    points.deactivateKnowledgePoint.mockResolvedValue(undefined)
    points.activateKnowledgePoint.mockResolvedValue(undefined)
  })

  it('loads bounded points with per-row warnings, and no separate list of relations', async () => {
    renderPage()
    await screen.findByText('Đã hiện tất cả 3 điểm kiến thức.')
    const row = within(pointTable()).getByText('S60_PART2').closest('tr')!
    expect(row).toHaveTextContent('Chưa nối')
    expect(within(pointTable()).queryByText('Tiên quyết vượt cấp')).not.toBeInTheDocument()
    expect(content.searchContent).toHaveBeenCalledWith('knowledge-points', expect.anything(), { q: '', skill: '', courseId: '', includeInactive: false, flagged: false, issue: '' }, null, expect.any(AbortSignal), undefined)
    expect(content.searchContent).not.toHaveBeenCalledWith('knowledge-points/context', expect.anything(), expect.anything(), expect.anything(), expect.anything(), undefined)
    expect(screen.queryByRole('heading', { name: /Quan hệ/ })).not.toBeInTheDocument()
  })

  it('preserves server point order and displays skill, CEFR and status in the search table', async () => {
    renderPage()
    await screen.findByText('Đã hiện tất cả 3 điểm kiến thức.')
    const rows = within(pointTable()).getAllByRole('row').slice(1)
    expect(rows.map((row) => row.querySelector('code')?.textContent)).toEqual(['R55_SCANNING', 'R60_SKIMMING', 'S60_PART2'])
    expect(rows[1]).toHaveTextContent('B2')
    expect(rows[1]).toHaveTextContent('Reading')
    expect(rows[2]).toHaveTextContent('Speaking')
    expect(rows[2]).toHaveTextContent('Đang dùng')
    expect(screen.queryByRole('group', { name: 'Đồ thị Reading' })).not.toBeInTheDocument()
  })

  it('opens the details of a point from the actions menu at the end of its row', async () => {
    renderPage()
    await screen.findByText('Đã hiện tất cả 3 điểm kiến thức.')
    const reading = pointTable()
    expect(within(reading).getByRole('columnheader', { name: 'Hành động' })).toBeInTheDocument()

    fireEvent.click(within(reading).getByRole('button', { name: 'Hành động của R55_SCANNING' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Xem chi tiết R55_SCANNING' }))

    // Details of a row open in a dialog in the middle of the screen, not in a panel on the page.
    expect(await screen.findByRole('dialog', { name: 'Scanning' })).toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('keeps result rows apart from filters', async () => {
    renderPage()
    await screen.findByText('Đã hiện tất cả 3 điểm kiến thức.')
    expect(pointTable().contains(screen.getByLabelText('Kỹ năng'))).toBe(false)
    expect(within(pointTable()).getAllByRole('row')).toHaveLength(4)
  })

  it('marks isolated points using server relation counts without marking connected rows', async () => {
    renderPage()
    await screen.findByText('Đã hiện tất cả 3 điểm kiến thức.')
    expect(within(pointTable()).getByText('S60_PART2').closest('tr')).toHaveTextContent('Chưa nối')
    expect(within(pointTable()).getByText('R55_SCANNING').closest('tr')).not.toHaveTextContent('Chưa nối')
  })

  it('draws the chart from the whole tree, whatever part of the list is loaded', async () => {
    renderPage('skim')
    const popup = await openChart()

    expect(within(popup).getByText('2 điểm kiến thức')).toBeInTheDocument()
    expect(graph.fetchKnowledgeTree).toHaveBeenCalledWith({ courseId: '', includeInactive: false }, expect.any(AbortSignal))
  })

  it('offers only the chart of the chosen skill', async () => {
    renderPage('', '/?skill=SPEAKING')
    await screen.findByText('Đã hiện tất cả 1 điểm kiến thức.')
    expect(screen.queryByRole('button', { name: 'Sơ đồ Reading' })).not.toBeInTheDocument()
  })

  it('folds related points in the context chart without removing search rows', async () => {
    renderPage()
    const popup = await openChart()
    fireEvent.click(within(popup).getByRole('button', { name: 'Thu gọn nhánh R60_SKIMMING' }))
    expect(within(popup).queryByRole('button', { name: 'R55_SCANNING: Scanning' })).not.toBeInTheDocument()
    fireEvent.click(within(popup).getByRole('button', { name: 'Mở nhánh R60_SKIMMING' }))
    expect(within(popup).getByRole('button', { name: 'R55_SCANNING: Scanning' })).toBeInTheDocument()
    expect(within(screen.getByRole('table', { hidden: true })).getByText('R55_SCANNING')).toBeInTheDocument()
  })

  it('opens the org chart of a skill in a popup, and the details of a chosen point in a dialog above it', async () => {
    renderPage()
    await openChart()

    const popup = await screen.findByRole('dialog', { name: 'Sơ đồ Reading' })
    expect(within(popup).getByRole('group', { name: 'Đồ thị Reading' })).toBeInTheDocument()
    expect(within(popup).getByText('2 điểm kiến thức')).toBeInTheDocument()
    expect(within(popup).getByRole('list', { name: 'Màu theo kỹ năng' })).toHaveTextContent('Reading')

    fireEvent.click(within(popup).getByRole('button', { name: 'R60_SKIMMING: Skimming' }))
    expect(await screen.findByRole('dialog', { name: 'Skimming' })).toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('folds a branch of the chart and opens them all again, with the zoom and fit buttons of React Flow', async () => {
    renderPage()
    await openChart()
    const popup = await screen.findByRole('dialog', { name: 'Sơ đồ Reading' })

    fireEvent.click(within(popup).getByRole('button', { name: 'Thu gọn nhánh R60_SKIMMING' }))
    expect(within(popup).queryByRole('button', { name: 'R55_SCANNING: Scanning' })).not.toBeInTheDocument()
    expect(within(popup).getByRole('button', { name: 'Mở nhánh R60_SKIMMING' })).toHaveTextContent('+1')
    fireEvent.click(within(popup).getByRole('button', { name: 'Mở tất cả' }))
    expect(within(popup).getByRole('button', { name: 'R55_SCANNING: Scanning' })).toBeInTheDocument()

    fireEvent.click(within(popup).getByRole('button', { name: 'Phóng to' }))
    fireEvent.click(within(popup).getByRole('button', { name: 'Thu nhỏ' }))
    expect(within(popup).getByRole('button', { name: 'Vừa khung' })).toBeInTheDocument()
  })

  it('closes the details of a point and leaves the chart popup open beneath', async () => {
    renderPage()
    await openChart()
    const popup = await screen.findByRole('dialog', { name: 'Sơ đồ Reading' })
    fireEvent.click(within(popup).getByRole('button', { name: 'R55_SCANNING: Scanning' }))
    const detail = await screen.findByRole('dialog', { name: 'Scanning' })

    fireEvent.click(within(detail).getByRole('button', { name: 'Đóng' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Scanning' })).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: 'Sơ đồ Reading' })).toBeInTheDocument()
  })

  it('opens the point named by the kp query, as a work item link does', async () => {
    renderPage('', '/content-author/knowledge-graph?kp=a')

    expect(await screen.findByRole('dialog', { name: 'Scanning' })).toBeInTheDocument()
  })

  it('opens no dialog for a kp that is not in the tree', async () => {
    renderPage('', '/content-author/knowledge-graph?kp=missing')

    await screen.findByText('Đã hiện tất cả 3 điểm kiến thức.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the details of a point with its prerequisites, dependents, course and lessons', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Hành động của R55_SCANNING' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Xem chi tiết R55_SCANNING' }))

    const panel = await screen.findByRole('dialog', { name: 'Scanning' })
    expect(within(panel).getByText('Scan for dates.')).toBeInTheDocument()
    expect(within(panel).getByText('IELTS 5.5')).toBeInTheDocument()
    expect(within(panel).getByText('2 bài học liên kết')).toBeInTheDocument()
    const dependents = within(panel).getByRole('heading', { name: /^Học tiếp sau đó/ }).closest('section') as HTMLElement
    expect(await within(dependents).findByRole('button', { name: /Skimming/ })).toBeInTheDocument()

    fireEvent.click(within(dependents).getByRole('button', { name: /Skimming/ }))
    const next = await screen.findByRole('dialog', { name: 'Skimming' })
    const before = within(next).getByRole('heading', { name: /^Cần học trước/ }).closest('section') as HTMLElement
    expect(await within(before).findByRole('button', { name: /Scanning/ })).toBeInTheDocument()
  })

  it('marks the point that is taught first but sits at a higher level, from both sides of the link', async () => {
    const harder = { ...tree.nodes[0]!, cefrLevel: 'C1' as const }
    const easier = tree.nodes[1]!
    content.searchContent.mockImplementation(async (...args: Parameters<typeof searchFixture>) => {
      const [resource, , filters] = args
      if (resource === 'knowledge-points/b/relations') return cursorPage(filters.direction === 'PREREQUISITES' ? [harder] : [])
      if (resource === 'knowledge-points/a/relations') return cursorPage(filters.direction === 'DEPENDENTS' ? [easier] : [])
      if (resource === 'knowledge-points' && filters.ids === 'a') return cursorPage([harder])
      if (resource === 'knowledge-points' && filters.ids === 'b') return cursorPage([easier])
      return searchFixture(...args)
    })
    renderPage('', '/?kp=b')

    const panel = await screen.findByRole('dialog', { name: 'Skimming' })
    const first = await within(panel).findByRole('button', { name: /Scanning/ })
    expect(first).toHaveClass('is-wrong')
    expect(first).toHaveTextContent('Vượt cấp: cao hơn B2')

    fireEvent.click(first)
    const other = await screen.findByRole('dialog', { name: 'Scanning' })
    expect(await within(other).findByRole('button', { name: /Skimming/ })).toHaveTextContent('Vượt cấp: thấp hơn C1')
  })

  it('draws the points around a search match that are outside the result rows', async () => {
    renderPage('scan')
    await screen.findByText('Đã hiện tất cả 1 điểm kiến thức.')
    expect(within(pointTable()).getByText('R55_SCANNING')).toBeInTheDocument()
    expect(within(pointTable()).queryByText('R60_SKIMMING')).not.toBeInTheDocument()
    const popup = await openChart()
    expect(within(popup).getByRole('button', { name: 'R55_SCANNING: Scanning' })).toBeInTheDocument()
    expect(within(popup).getByRole('button', { name: 'R60_SKIMMING: Skimming' })).toBeInTheDocument()
    expect(content.searchContent).toHaveBeenCalledWith('knowledge-points', expect.anything(), expect.objectContaining({ q: 'scan' }), null, expect.any(AbortSignal), undefined)
  })

  it('leaves nonmatches out of search rows', async () => {
    renderPage('skim')
    await screen.findByText('Đã hiện tất cả 1 điểm kiến thức.')
    expect(within(pointTable()).getByText('R60_SKIMMING')).toBeInTheDocument()
    expect(within(pointTable()).queryByText('R55_SCANNING')).not.toBeInTheDocument()
    expect(within(pointTable()).queryByText('S60_PART2')).not.toBeInTheDocument()
  })

  it('requests flagged points remotely and displays only the returned rows', async () => {
    renderPage()
    fireEvent.change(await screen.findByLabelText('Cảnh báo'), { target: { value: 'ANY' } })
    await screen.findByText('Đã hiện tất cả 1 điểm kiến thức.')
    expect(within(pointTable()).getByText('S60_PART2')).toBeInTheDocument()
    expect(within(pointTable()).queryByText('R55_SCANNING')).not.toBeInTheDocument()
    expect(content.searchContent).toHaveBeenCalledWith('knowledge-points', expect.anything(), expect.objectContaining({ flagged: true }), null, expect.any(AbortSignal), undefined)
  })

  it('opens with the warning filter and the skill chosen in the link from the overview', async () => {
    renderPage('', '/?flagged=1&skill=READING')

    expect(await screen.findByLabelText('Cảnh báo')).toHaveValue('ANY')
    expect(screen.getByLabelText('Kỹ năng')).toHaveValue('READING')
    expect(content.searchContent).toHaveBeenCalledWith('knowledge-points', expect.anything(), { q: '', skill: 'READING', courseId: '', includeInactive: false, flagged: true, issue: '' }, null, expect.any(AbortSignal), undefined)
  })

  it.each(['MISSING_METADATA', 'ISOLATED', 'LEVEL_VIOLATION', 'NO_QUESTION'])('opens on the points with the one problem the overview linked to: %s', async (issue) => {
    renderPage('', `/?issue=${issue}`)

    expect(await screen.findByLabelText('Cảnh báo')).toHaveValue(issue)
    expect(content.searchContent).toHaveBeenCalledWith('knowledge-points', expect.anything(), expect.objectContaining({ flagged: false, issue }), null, expect.any(AbortSignal), undefined)
  })

  it('says so when the search matches no point', async () => {
    renderPage('zzz')

    await waitFor(() => expect(content.searchContent).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByText('Đang tải cây tri thức…')).not.toBeInTheDocument())
    expect(within(pointTable()).getAllByRole('row')).toHaveLength(1)
  })

  it('asks for inactive points only when an author turns the option on', async () => {
    renderPage()
    fireEvent.click(await screen.findByLabelText('Hiện KP chưa kích hoạt'))

    await waitFor(() => expect(content.searchContent).toHaveBeenCalledWith('knowledge-points', expect.anything(), expect.objectContaining({ skill: '', courseId: '', includeInactive: true }), null, expect.any(AbortSignal), undefined))
  })

  it('does not offer inactive points to an examiner', async () => {
    auth.mockReturnValue({ userId: 'examiner-1', roles: ['EXAMINER'] })
    renderPage()

    await screen.findByText('Đã hiện tất cả 3 điểm kiến thức.')
    expect(screen.queryByLabelText('Hiện KP chưa kích hoạt')).not.toBeInTheDocument()
    expect(content.searchContent).toHaveBeenCalledWith('knowledge-points', expect.anything(), expect.objectContaining({ skill: '', courseId: '', includeInactive: false }), null, expect.any(AbortSignal), undefined)
  })

  it('sends the chosen skill and course to the API', async () => {
    renderPage()
    await screen.findByText('Đã hiện tất cả 3 điểm kiến thức.')
    fireEvent.change(screen.getByLabelText('Kỹ năng'), { target: { value: 'WRITING' } })
    await waitFor(() => expect(content.searchContent).toHaveBeenCalledWith('knowledge-points', expect.anything(), expect.objectContaining({ skill: 'WRITING', courseId: '', includeInactive: false }), null, expect.any(AbortSignal), undefined))
    fireEvent.click(screen.getByRole('button', { name: 'Khóa học' }))
    fireEvent.click(await screen.findByRole('button', { name: 'IELTS_5_5 · IELTS 5.5' }))
    await waitFor(() => expect(content.searchContent).toHaveBeenCalledWith('knowledge-points', expect.anything(), expect.objectContaining({ skill: 'WRITING', courseId: 'c1', includeInactive: false }), null, expect.any(AbortSignal), undefined))
    expect(content.searchContent).toHaveBeenCalledWith('courses', expect.anything(), { ids: 'c1' }, null, expect.any(AbortSignal), 1)
    fireEvent.click(screen.getByRole('button', { name: 'Khóa học' }))
    fireEvent.click(await screen.findByRole('button', { name: 'IELTS_5_5 · IELTS 5.5' }))
    await waitFor(() => expect(content.searchContent).toHaveBeenCalledWith('knowledge-points', expect.anything(), expect.objectContaining({ skill: 'WRITING', courseId: 'c1', includeInactive: false }), null, expect.any(AbortSignal), undefined))
    expect(content.searchContent).toHaveBeenCalledWith('courses', expect.anything(), { ids: 'c1' }, null, expect.any(AbortSignal), 1)
  })

  it('shows an error with a retry when the tree cannot be loaded', async () => {
    content.searchContent.mockRejectedValueOnce(new Error('boom'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Có lỗi xảy ra')
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('Đã hiện tất cả 3 điểm kiến thức.')).toBeInTheDocument()
  })

  it('keeps point rows and their warnings when the tree for the charts fails', async () => {
    graph.fetchKnowledgeTree.mockRejectedValue(new Error('down'))
    renderPage()
    await screen.findByText('Đã hiện tất cả 3 điểm kiến thức.')
    expect(await screen.findByRole('alert')).toHaveTextContent('Có lỗi xảy ra')
    expect(screen.queryByRole('button', { name: 'Sơ đồ Reading' })).not.toBeInTheDocument()
    expect(within(pointTable()).getByText('S60_PART2').closest('tr')).toHaveTextContent('Chưa nối')
  })

  it('says so when the filters match nothing', async () => {
    content.searchContent.mockResolvedValue(cursorPage([]))
    renderPage()

    await waitFor(() => expect(content.searchContent).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByText('Đang tải cây tri thức…')).not.toBeInTheDocument())
    expect(within(pointTable()).getAllByRole('row')).toHaveLength(1)
  })

  it('folds and opens every loaded branch in the relation chart', async () => {
    renderPage()
    const popup = await openChart()
    fireEvent.click(within(popup).getByRole('button', { name: 'Thu gọn tất cả' }))
    expect(within(popup).queryByRole('button', { name: 'R55_SCANNING: Scanning' })).not.toBeInTheDocument()
    expect(within(popup).getByRole('button', { name: 'R60_SKIMMING: Skimming' })).toBeInTheDocument()
    fireEvent.click(within(popup).getByRole('button', { name: 'Mở tất cả' }))
    expect(within(popup).getByRole('button', { name: 'R55_SCANNING: Scanning' })).toBeInTheDocument()
  })

  it('creates a point in a drawer, with the points it needs', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo điểm kiến thức' }))
    const drawer = await screen.findByRole('dialog', { name: 'Tạo điểm kiến thức' })
    await within(drawer).findByLabelText('Mã')

    fireEvent.click(within(drawer).getByRole('button', { name: 'Lưu' }))
    expect((await within(drawer).findAllByRole('alert')).map((alert) => alert.textContent)).toEqual([
      'Mã không được để trống.', 'Tên không được để trống.', 'Chọn chủ đề.', 'Chọn loại.', 'Chọn kiểu học.', 'Khả năng đạt được không được để trống.',
    ])
    expect(within(drawer).getByLabelText('Mã')).toHaveFocus()
    expect(points.createKnowledgePoint).not.toHaveBeenCalled()

    fireEvent.change(within(drawer).getByLabelText('Mã'), { target: { value: 'bad code' } })
    fireEvent.change(within(drawer).getByLabelText('Tên'), { target: { value: 'New one' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Chủ đề' }))
    fireEvent.click(await within(drawer).findByRole('button', { name: 'READING_1 · Reading basics' }))
    fireEvent.click(within(drawer).getByRole('radio', { name: 'Chiến lược' }))
    fireEvent.click(within(drawer).getByRole('radio', { name: 'Quy trình' }))
    fireEvent.change(within(drawer).getByLabelText('Khả năng đạt được'), { target: { value: 'Do a thing.' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText(/Mã phải có dạng/)).toBeInTheDocument()

    fireEvent.change(within(drawer).getByLabelText('Mã'), { target: { value: 'R55_NEW' } })
    fireEvent.click(within(drawer).getByRole('checkbox', { name: /R60_SKIMMING/ }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Lưu' }))

    await waitFor(() => expect(points.createKnowledgePoint).toHaveBeenCalledWith(expect.objectContaining({
      topicId: 't1', code: 'R55_NEW', name: 'New one', kind: 'STRATEGY', learningType: 'PROCEDURE', skill: null, cefrLevel: null, canDo: 'Do a thing.',
    })))
    expect(points.replacePrerequisites).toHaveBeenCalledWith('n', ['b'])
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tạo điểm kiến thức' })).not.toBeInTheDocument())
    await waitFor(() => expect(content.searchContent.mock.calls.filter(([resource, , filters]) => resource === 'knowledge-points' && filters.flagged === false && !filters.ids)).toHaveLength(2))
  })

  it('edits a point in a drawer, keeping the description the tree does not carry and the points it needs', async () => {
    editPrerequisites = [allPoints[1]!]
    renderPage()
    await screen.findByText('Đã hiện tất cả 3 điểm kiến thức.')
    const reading = pointTable()
    fireEvent.click(within(reading).getByRole('button', { name: 'Hành động của R55_SCANNING' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Sửa R55_SCANNING' }))

    const drawer = await screen.findByRole('dialog', { name: 'Sửa R55_SCANNING' })
    const name = await within(drawer).findByLabelText('Tên')
    expect(name).toHaveValue('Scanning')
    expect(within(drawer).getByLabelText('Mô tả')).toHaveValue('Old description')
    expect(await within(drawer).findByRole('checkbox', { name: /R60_SKIMMING/ })).toBeChecked()
    expect(within(drawer).queryByRole('checkbox', { name: /R55_SCANNING/ })).not.toBeInTheDocument()

    fireEvent.change(name, { target: { value: 'Scanning for details' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Lưu' }))

    await waitFor(() => expect(points.updateKnowledgePoint).toHaveBeenCalledWith('a', expect.objectContaining({
      name: 'Scanning for details', description: 'Old description', skill: 'READING', cefrLevel: 'B1',
    })))
    // The points it needs did not change, so they are not written again.
    expect(points.replacePrerequisites).not.toHaveBeenCalled()
  })

  it('shows the reason when a point cannot be saved and keeps the drawer open', async () => {
    points.updateKnowledgePoint.mockRejectedValue(new Error('boom'))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Hành động của R55_SCANNING' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Sửa R55_SCANNING' }))
    const drawer = await screen.findByRole('dialog', { name: 'Sửa R55_SCANNING' })
    await within(drawer).findByLabelText('Tên')

    fireEvent.click(within(drawer).getByRole('button', { name: 'Lưu' }))

    expect(await screen.findByText('Có lỗi xảy ra, vui lòng thử lại.')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Sửa R55_SCANNING' })).toBeInTheDocument()
  })

  it('stops using a point after a question, and brings an inactive one back', async () => {
    tree.nodes[2]!.status = 'INACTIVE'
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Hành động của R55_SCANNING' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Ngừng dùng R55_SCANNING' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ngừng dùng' }))
    await waitFor(() => expect(points.deactivateKnowledgePoint).toHaveBeenCalledWith('a'))

    fireEvent.click(screen.getByRole('switch', { name: 'Hiện KP chưa kích hoạt' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Hành động của S60_PART2' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Kích hoạt S60_PART2' }))
    await waitFor(() => expect(points.activateKnowledgePoint).toHaveBeenCalledWith('c'))
  })

  it('offers no create or edit to a reader who is not an author', async () => {
    auth.mockReturnValue({ userId: 'examiner-1', roles: ['EXAMINER'] })
    renderPage()
    await screen.findByText('Đã hiện tất cả 3 điểm kiến thức.')
    expect(screen.queryByRole('button', { name: 'Tạo điểm kiến thức' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Hành động của R55_SCANNING' }))
    expect(await screen.findByRole('menuitem', { name: 'Xem chi tiết R55_SCANNING' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Sửa R55_SCANNING' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Ngừng dùng R55_SCANNING' })).not.toBeInTheDocument()
  })
})
