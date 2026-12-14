import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import { cursorPage } from '@/test/cursor-fixtures'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import type { ContentFilters } from '../../course-drafts/api/contentSearchApi'
import { makeCatalogPackage } from '../testFixtures'
import { WritingReviewSetsPage } from './WritingReviewSetsPage'

const content = vi.hoisted(() => ({ searchContent: vi.fn(), contentSummary: vi.fn() }))
const api = vi.hoisted(() => ({ previewVersion: vi.fn(), getPackage: vi.fn() }))
vi.mock('../../course-drafts/api/contentSearchApi', () => content)
vi.mock('../api/packageApi', () => api)
const coverage = [
  { code: 'W13_TREND', name: 'Trend', promptCount: 0, packageCount: 0, short: true },
  { code: 'W12_COMPARE', name: 'Compare', promptCount: 2, packageCount: 1, short: true },
  { code: 'W11_OVERVIEW', name: 'Overview', promptCount: 3, packageCount: 1, short: false },
]
const standalone = makeCatalogPackage({ code: 'WR-REVIEW-1', title: 'Ôn Writing 1', packageType: 'PRACTICE_SET', lessonId: null, status: 'PUBLISHED' })
function show() { return render(<MemoryRouter initialEntries={['/content-author/writing-review-sets']}><WritingReviewSetsPage /></MemoryRouter>) }
function bodyRows() { return within(screen.getByRole('table', { name: 'Đề ôn Writing theo KP' })).getAllByRole('row').slice(1) }
async function loadRemaining() {
  await screen.findByText('W13_TREND · Trend')
  fireEvent.click(screen.getByRole('button', { name: 'Tải thêm' }))
  await screen.findByText('W11_OVERVIEW · Overview')
}

describe('WritingReviewSetsPage', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    content.searchContent.mockImplementation(async (resource: string, _schema: unknown, filters: ContentFilters, cursor: string | null) => {
      if (resource === 'writing-review-coverage/W11_OVERVIEW/packages') return cursorPage([standalone])
      expect(resource).toBe('writing-review-coverage')
      if (filters.coverage === 'SHORTAGE') return cursorPage(coverage.slice(0, 2))
      return cursor === 'coverage-next' ? cursorPage(coverage.slice(2), { totalElements: null }) : cursorPage(coverage.slice(0, 2), { totalElements: 3, hasMore: true, nextCursor: 'coverage-next' })
    })
    content.contentSummary.mockResolvedValue({ coverage: { ALL: 3, SHORTAGE: 2 } })
  })

  it('renders server prompt and package counts in order and loads contributing packages on demand', async () => {
    show()
    await screen.findByText('W13_TREND · Trend')
    expect(content.searchContent).toHaveBeenCalledWith('writing-review-coverage', expect.anything(), { q: '', coverage: 'ALL' }, null, expect.any(AbortSignal), undefined)
    expect(api.previewVersion).not.toHaveBeenCalled()
    expect(content.searchContent).toHaveBeenCalledTimes(1)
    await loadRemaining()
    expect(content.searchContent).toHaveBeenLastCalledWith('writing-review-coverage', expect.anything(), { q: '', coverage: 'ALL' }, 'coverage-next', expect.any(AbortSignal), undefined)
    const rows = bodyRows()
    expect(rows).toHaveLength(3)
    for (const [index, count] of [0, 2, 3].entries()) expect(within(rows[index]!).getAllByRole('cell')[2]).toHaveTextContent(String(count))
    expect(rows[0]).toHaveTextContent('W13_TREND · Trend')
    expect(rows[1]).toHaveTextContent('W12_COMPARE · Compare')
    expect(rows[2]).toHaveTextContent('W11_OVERVIEW · Overview')
    expect(within(rows[0]!).getByRole('button', { name: 'Xem gói' })).toBeDisabled()
    fireEvent.click(within(rows[2]!).getByRole('button', { name: 'Xem gói' }))
    const drawer = await screen.findByRole('dialog', { name: 'Gói đóng góp · W11_OVERVIEW' })
    expect(await within(drawer).findByText('WR-REVIEW-1 · Ôn Writing 1')).toBeInTheDocument()
    expect(content.searchContent).toHaveBeenLastCalledWith('writing-review-coverage/W11_OVERVIEW/packages', expect.anything(), { q: '' }, null, expect.any(AbortSignal), undefined)
  })

  it('warns below three prompts but not at three', async () => {
    show()
    await loadRemaining()
    const rows = bodyRows()
    expect(within(rows[0]!).getByText('Dưới 3 đề')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('Dưới 3 đề')).toBeInTheDocument()
    expect(within(rows[2]!).queryByText('Dưới 3 đề')).not.toBeInTheDocument()
    expect(screen.getByText(/2 KP dưới 3 đề/)).toBeInTheDocument()
  })

  it('uses the separate coverage summary even before all point rows are loaded', async () => {
    show()
    expect(await screen.findByText('3 KP · 2 KP dưới 3 đề')).toBeInTheDocument()
    expect(content.contentSummary).toHaveBeenCalledWith('writing-review-coverage', { q: '' }, expect.any(AbortSignal))
    expect(bodyRows()).toHaveLength(2)
    expect(screen.queryByText('W11_OVERVIEW · Overview')).not.toBeInTheDocument()
    expect(api.previewVersion).not.toHaveBeenCalled()
  })

  it('requests only points short of prompts when asked', async () => {
    show()
    await loadRemaining()
    fireEvent.click(screen.getByRole('switch', { name: 'Chỉ hiện KP dưới 3 đề' }))
    await screen.findByText('W13_TREND · Trend')
    expect(content.searchContent).toHaveBeenLastCalledWith('writing-review-coverage', expect.anything(), { q: '', coverage: 'SHORTAGE' }, null, expect.any(AbortSignal), undefined)
    expect(bodyRows()).toHaveLength(2)
    expect(screen.queryByText('W11_OVERVIEW · Overview')).not.toBeInTheDocument()
  })

  it('still lists counts by code when the server has no name for a point', async () => {
    content.searchContent.mockResolvedValue(cursorPage(coverage.map((row) => ({ ...row, name: null }))))
    show()
    expect(await screen.findByText('W11_OVERVIEW')).toBeInTheDocument()
    expect(screen.getByText('W12_COMPARE')).toBeInTheDocument()
    expect(within(bodyRows()[2]!).getAllByRole('cell')[2]).toHaveTextContent('3')
  })

  it('shows a load error and retries the first page', async () => {
    content.searchContent.mockRejectedValueOnce(new HttpError(500, 'Máy chủ lỗi'))
    show()
    expect(await screen.findByText('Máy chủ lỗi')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('W13_TREND · Trend')).toBeInTheDocument()
    expect(content.searchContent).toHaveBeenLastCalledWith('writing-review-coverage', expect.anything(), expect.anything(), null, expect.any(AbortSignal), undefined)
  })

  it('shows an empty table for an empty coverage response without previewing packages', async () => {
    content.searchContent.mockResolvedValue(cursorPage([]))
    content.contentSummary.mockResolvedValue({ coverage: { ALL: 0, SHORTAGE: 0 } })
    show()
    await waitFor(() => expect(screen.getByText('0 KP · 0 KP dưới 3 đề')).toBeInTheDocument())
    expect(screen.getByText('Chưa có knowledge point nào.')).toBeInTheDocument()
    expect(api.previewVersion).not.toHaveBeenCalled()
  })
})
