import { cursorPage } from '@/test/cursor-fixtures'
import type { ContentFilters } from '../../course-drafts/api/contentSearchApi'
import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeCatalogPackage } from '../testFixtures'
import { MockTestsPage } from './MockTestsPage'

const api = vi.hoisted(() => ({
  packageSummary: vi.fn(), listPracticeSources: vi.fn(), updatePackageInfo: vi.fn(), archivePackage: vi.fn(), restorePackage: vi.fn(),
  createPackage: vi.fn(), createDraftVersion: vi.fn(),
}))
const stats = vi.hoisted(() => ({ listPackageStats: vi.fn() }))
const codes = vi.hoisted(() => ({ fetchCodeSettings: vi.fn(), fetchCodeSuggestion: vi.fn() }))
const content = vi.hoisted(() => ({ searchContent: vi.fn() }))
vi.mock('../../course-drafts/api/contentSearchApi', () => content)
vi.mock('../api/packageApi', () => api)
vi.mock('../api/packageStatsApi', () => stats)
vi.mock('../../code-settings/api/codeSettingsApi', () => codes)

const free = makeCatalogPackage({
  id: '00000000-0000-4000-8000-0000000000c1', code: 'MOCK-1', title: 'Mock one', packageType: 'MOCK_TEST',
  sectionCount: 4, questionCount: 80, status: 'PUBLISHED', accessLevel: 'FREE', sourceCode: null,
})
const premium = makeCatalogPackage({
  id: '00000000-0000-4000-8000-0000000000c2', code: 'MOCK-2', title: 'Mock two', packageType: 'MOCK_TEST',
  sectionCount: 5, questionCount: 90, status: 'DRAFT', currentPublishedVersionId: null, accessLevel: 'PREMIUM', sourceCode: null,
})

function show() {
  return render(<MemoryRouter initialEntries={['/content-author/mock-tests']}><MockTestsPage /></MemoryRouter>)
}

describe('MockTestsPage', () => {
  beforeEach(() => {
    content.searchContent.mockReset().mockImplementation(async (resource: string, _schema: unknown, _filters: ContentFilters, cursor: string | null) => {
      expect(resource).toBe('packages')
      return cursor === 'mock-next' ? cursorPage([premium], { totalElements: null }) : cursorPage([free], { totalElements: 2, hasMore: true, nextCursor: 'mock-next' })
    })
    api.packageSummary.mockReset().mockResolvedValue({ status: { PUBLISHED: 1, DRAFT: 1 }, accessLevel: { FREE: 1, PREMIUM: 1 } })
    api.archivePackage.mockReset().mockResolvedValue(free)
    api.restorePackage.mockReset().mockResolvedValue(free)
    stats.listPackageStats.mockReset().mockResolvedValue([])
    api.listPracticeSources.mockReset().mockResolvedValue([])
    codes.fetchCodeSettings.mockReset().mockResolvedValue([])
    codes.fetchCodeSuggestion.mockReset().mockResolvedValue({ code: '', applied: true, editable: true })
  })

  it('lists only the mock tests with their sections, questions and access level', async () => {
    show()

    expect(await screen.findByRole('link', { name: /Mock one/ })).toBeInTheDocument()
    expect(content.searchContent).toHaveBeenCalledWith('packages', expect.anything(), { type: 'MOCK_TEST', q: '', status: '' }, null, expect.any(AbortSignal), undefined)
    expect(api.packageSummary).toHaveBeenCalledWith({ type: 'MOCK_TEST', q: '', status: '' }, expect.any(AbortSignal))
    expect(screen.queryByRole('link', { name: /Mock two/ })).not.toBeInTheDocument()
    expect(content.searchContent).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Tải thêm' }))
    await screen.findByRole('link', { name: /Mock two/ })
    expect(content.searchContent).toHaveBeenLastCalledWith('packages', expect.anything(), expect.objectContaining({ type: 'MOCK_TEST' }), 'mock-next', expect.any(AbortSignal), undefined)
    const row = screen.getByRole('link', { name: /Mock two/ }).closest('tr')!
    expect(within(row).getByText('Premium')).toBeInTheDocument()
    expect(within(row).getByText('5')).toBeInTheDocument()
    expect(within(row).getByText('90')).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /Mock one/ }).closest('tr')!).getByText('Miễn phí')).toBeInTheDocument()
  })

  it('states the usual clock of each skill for the author', async () => {
    show()
    await screen.findByRole('link', { name: /Mock one/ })

    expect(screen.getByText(/Nghe 30 phút, Đọc 60 phút, Viết 60 phút, Nói 14 phút/)).toBeInTheDocument()
  })

  it('hides a published mock test after the author confirms', async () => {
    show()
    await screen.findByRole('link', { name: /Mock one/ })

    fireEvent.click(screen.getByRole('button', { name: 'Hành động của MOCK-1' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ẩn Mock one' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ẩn' }))

    await waitFor(() => expect(api.archivePackage).toHaveBeenCalledWith(free.id))
  })

  it('creates a mock test only, with no choice of another package type', async () => {
    show()
    await screen.findByRole('link', { name: /Mock one/ })

    fireEvent.click(screen.getByRole('button', { name: 'Tạo đề thi thử' }))
    const form = await screen.findByRole('form', { name: 'Tạo gói câu hỏi' })

    expect(within(form).getByRole('combobox', { name: 'Loại gói' })).toBeDisabled()
    expect(within(form).getByRole('option', { name: 'Thi thử' })).toBeInTheDocument()
  })
})
