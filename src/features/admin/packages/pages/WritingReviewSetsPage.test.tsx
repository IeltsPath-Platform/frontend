import { fireEvent, render, screen, within } from '@/test/render'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { makeCatalogPackage } from '../testFixtures'
import { WritingReviewSetsPage } from './WritingReviewSetsPage'

const api = vi.hoisted(() => ({ listAllPackages: vi.fn(), previewVersion: vi.fn() }))
const graph = vi.hoisted(() => ({ fetchKnowledgeTree: vi.fn() }))
vi.mock('../api/packageApi', () => api)
vi.mock('../../knowledge-graph/api/knowledgeGraphApi', () => graph)

const versionA = '00000000-0000-4000-8000-0000000000b1'
const standalone = makeCatalogPackage({
  id: '00000000-0000-4000-8000-0000000000a1', code: 'WR-REVIEW-1', title: 'Ôn Writing 1', packageType: 'PRACTICE_SET',
  lessonId: null, status: 'PUBLISHED', currentPublishedVersionId: versionA,
})
const lessonBound = makeCatalogPackage({
  id: '00000000-0000-4000-8000-0000000000a2', code: 'WR-LESSON-1', title: 'Bài tập bài học', packageType: 'PRACTICE_SET',
  lessonId: '00000000-0000-4000-8000-0000000000c1', status: 'PUBLISHED', currentPublishedVersionId: '00000000-0000-4000-8000-0000000000b2',
})
const unpublished = makeCatalogPackage({
  id: '00000000-0000-4000-8000-0000000000a3', code: 'WR-REVIEW-2', title: 'Ôn Writing 2', packageType: 'PRACTICE_SET',
  lessonId: null, status: 'DRAFT', currentPublishedVersionId: null,
})

const shortSpec = (...codes: string[]) => ({
  type: 'ESSAY', task: 'SHORT', format: 'PARAGRAPH', minWords: 20, maxWords: 80,
  checklist: codes.map((code, index) => ({ code: `C${index}`, knowledgePointCode: code, criterion: `Criterion ${index}` })),
})
const item = (id: string, spec: unknown) => ({ questionVersionId: id, answerSpec: spec, explanation: null, hint: null })

const previewOfStandalone = {
  answers: [{
    sectionId: 's1', audioTranscript: null,
    items: [
      item('q1', shortSpec('W11_OVERVIEW')),
      item('q2', shortSpec('W11_OVERVIEW')),
      item('q3', shortSpec('W11_OVERVIEW', 'W12_COMPARE')),
      item('q4', shortSpec('W12_COMPARE')),
      item('q5', { type: 'CHOICE', correct: 'A' }),
    ],
  }],
}

const node = (id: string, code: string, name: string, skill: string, status = 'ACTIVE') => ({ id, code, name, kind: 'STRATEGY', skill, status })

function show() {
  return render(<MemoryRouter initialEntries={['/content-author/writing-review-sets']}><WritingReviewSetsPage /></MemoryRouter>)
}
function bodyRows() {
  return screen.getAllByRole('row').slice(1)
}

describe('WritingReviewSetsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listAllPackages.mockResolvedValue([standalone, lessonBound, unpublished])
    api.previewVersion.mockResolvedValue(previewOfStandalone)
    graph.fetchKnowledgeTree.mockResolvedValue({
      nodes: [
        node('kp1', 'W11_OVERVIEW', 'Overview', 'WRITING'),
        node('kp2', 'W12_COMPARE', 'Compare', 'WRITING'),
        node('kp3', 'W13_TREND', 'Trend', 'WRITING'),
        node('kp4', 'W14_OLD', 'Old', 'WRITING', 'INACTIVE'),
        node('kp5', 'R21_SCAN', 'Scanning', 'READING'),
      ],
      edges: [],
    })
  })

  it('counts the short prompts of the standalone review packages per knowledge point, fewest first', async () => {
    show()

    expect(await screen.findByText('W13_TREND · Trend')).toBeInTheDocument()
    expect(api.listAllPackages).toHaveBeenCalledWith({ type: 'PRACTICE_SET', skill: 'WRITING' }, expect.any(AbortSignal))
    expect(api.previewVersion).toHaveBeenCalledTimes(1)
    expect(api.previewVersion).toHaveBeenCalledWith(standalone.id, versionA, expect.any(AbortSignal))
    const rows = bodyRows()
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('W13_TREND · Trend')
    expect(within(rows[0]).getAllByRole('cell')[2]).toHaveTextContent('0')
    expect(rows[1]).toHaveTextContent('W12_COMPARE · Compare')
    expect(within(rows[1]).getAllByRole('cell')[2]).toHaveTextContent('2')
    expect(rows[2]).toHaveTextContent('W11_OVERVIEW · Overview')
    expect(within(rows[2]).getAllByRole('cell')[2]).toHaveTextContent('3')
    expect(rows[2]).toHaveTextContent('WR-REVIEW-1')
    expect(screen.queryByText(/W14_OLD|R21_SCAN/)).not.toBeInTheDocument()
  })

  it('warns on a knowledge point with fewer than 3 prompts and on none that has 3', async () => {
    show()
    await screen.findByText('W13_TREND · Trend')

    const rows = bodyRows()
    expect(within(rows[0]).getByText('Dưới 3 đề')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Dưới 3 đề')).toBeInTheDocument()
    expect(within(rows[2]).queryByText('Dưới 3 đề')).not.toBeInTheDocument()
    expect(screen.getByText(/2 KP dưới 3 đề/)).toBeInTheDocument()
  })

  it('sums up the packages and leaves unpublished ones out of the count', async () => {
    show()

    expect(await screen.findByText('2 gói ôn · 4 đề viết ngắn · 2 KP dưới 3 đề · 1 gói chưa xuất bản (chưa tính)')).toBeInTheDocument()
  })

  it('shows only the knowledge points short of prompts when asked', async () => {
    show()
    await screen.findByText('W13_TREND · Trend')

    fireEvent.click(screen.getByRole('switch', { name: 'Chỉ hiện KP dưới 3 đề' }))

    const rows = bodyRows()
    expect(rows).toHaveLength(2)
    expect(screen.queryByText('W11_OVERVIEW · Overview')).not.toBeInTheDocument()
  })

  it('still lists the knowledge points by code when their names cannot be loaded', async () => {
    graph.fetchKnowledgeTree.mockRejectedValue(new HttpError(500, 'Không đọc được cây tri thức'))
    show()

    expect(await screen.findByText('Không tải được tên knowledge point, chỉ hiện mã.')).toBeInTheDocument()
    expect(await screen.findByText('W11_OVERVIEW')).toBeInTheDocument()
    expect(screen.getByText('W12_COMPARE')).toBeInTheDocument()
  })

  it('shows the load error with a retry', async () => {
    api.listAllPackages.mockRejectedValueOnce(new HttpError(500, 'Máy chủ lỗi'))
    show()

    expect(await screen.findByText('Máy chủ lỗi')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('W13_TREND · Trend')).toBeInTheDocument()
  })

  it('shows an empty table when there is no review package and no known point', async () => {
    api.listAllPackages.mockResolvedValue([lessonBound])
    graph.fetchKnowledgeTree.mockResolvedValue({ nodes: [], edges: [] })
    show()

    expect(await screen.findByText('Chưa có knowledge point nào.')).toBeInTheDocument()
    expect(api.previewVersion).not.toHaveBeenCalled()
  })
})
