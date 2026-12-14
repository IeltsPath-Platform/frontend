import { cursorPage } from '@/test/cursor-fixtures'
import type { ContentFilters } from '../../course-drafts/api/contentSearchApi'
import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeCatalogPackage } from '../testFixtures'
import { PracticeLibraryPage } from './PracticeLibraryPage'

const api = vi.hoisted(() => ({
  packageSummary: vi.fn(), listPracticeSources: vi.fn(), updatePackageInfo: vi.fn(), archivePackage: vi.fn(), restorePackage: vi.fn(),
  createPackage: vi.fn(), createDraftVersion: vi.fn(),
}))
const content = vi.hoisted(() => ({ searchContent: vi.fn() }))
vi.mock('../../course-drafts/api/contentSearchApi', () => content)
vi.mock('../api/packageApi', () => api)

const reading = makeCatalogPackage({
  id: '00000000-0000-4000-8000-0000000000a1', code: 'PT-R-1', title: 'Reading one', packageType: 'PRACTICE_TEST', skill: 'READING',
  partNos: [1, 2, 3], sectionCount: 3, questionCount: 40, accessLevel: 'FREE', sourceCode: 'IELTS_SPACE_PRO', status: 'PUBLISHED',
})
const listening = makeCatalogPackage({
  id: '00000000-0000-4000-8000-0000000000a2', code: 'PT-L-3', title: 'Listening three', packageType: 'PRACTICE_TEST', skill: 'LISTENING',
  partNos: [1], sectionCount: 1, questionCount: 20, accessLevel: 'PREMIUM', sourceCode: 'ACTUAL_TESTS', status: 'PUBLISHED',
})
const hidden = makeCatalogPackage({
  id: '00000000-0000-4000-8000-0000000000a3', code: 'PT-W-1', title: 'Writing one', packageType: 'PRACTICE_TEST', skill: 'WRITING',
  partNos: [1], sectionCount: 1, questionCount: 2, accessLevel: 'FREE', sourceCode: null, status: 'ARCHIVED', currentPublishedVersionId: null,
})

function show() {
  return render(<MemoryRouter initialEntries={['/content-author/practice-tests']}><PracticeLibraryPage /></MemoryRouter>)
}
function menuOf(code: string) {
  fireEvent.click(screen.getByRole('button', { name: `Hành động của ${code}` }))
}

describe('PracticeLibraryPage', () => {
  beforeEach(() => {
    content.searchContent.mockReset().mockImplementation(async (resource: string, _schema: unknown, filters: ContentFilters, cursor: string | null) => {
      expect(resource).toBe('packages')
      if (filters.skill === 'LISTENING') return cursorPage([listening])
      return cursor === 'practice-next' ? cursorPage([hidden], { totalElements: null }) : cursorPage([reading, listening], { totalElements: 3, hasMore: true, nextCursor: 'practice-next' })
    })
    api.packageSummary.mockReset().mockImplementation(async (filters: ContentFilters) => filters.skill === 'LISTENING'
      ? { skill: { ALL: 1, LISTENING: 1 }, accessLevel: { PREMIUM: 1 }, status: { ARCHIVED: 0 } }
      : { skill: { ALL: 3, READING: 1, LISTENING: 1, WRITING: 1 }, accessLevel: { PREMIUM: 1 }, status: { ARCHIVED: 1 } })
    api.listPracticeSources.mockReset().mockResolvedValue([{ code: 'IELTS_SPACE_PRO', name: 'IELTS Space Pro' }, { code: 'ACTUAL_TESTS', name: 'Actual Tests' }])
    api.updatePackageInfo.mockReset().mockResolvedValue(reading)
    api.archivePackage.mockReset().mockResolvedValue({ ...reading, status: 'ARCHIVED' })
    api.restorePackage.mockReset().mockResolvedValue({ ...hidden, status: 'PUBLISHED' })
  })

  it('lists the practice tests with their skill counts, access and source without attempt statistics', async () => {
    show()

    expect(await screen.findByText('Reading one')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Nghe/ })).toHaveTextContent('1')
    expect(await screen.findByText('3 đề · 1 Premium · 1 đang ẩn')).toBeInTheDocument()
    expect(screen.queryByText('Writing one')).not.toBeInTheDocument()
    expect(api.packageSummary).toHaveBeenCalledWith(expect.objectContaining({ type: 'PRACTICE_TEST' }), expect.any(AbortSignal))
    expect(screen.getByText('IELTS Space Pro')).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Lượt làm' })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Điểm TB' })).not.toBeInTheDocument()
  })

  it('filters the table by the skill tab', async () => {
    show()
    await screen.findByText('Reading one')

    fireEvent.click(screen.getByRole('tab', { name: /Nghe/ }))

    expect(await screen.findByText('Listening three')).toBeInTheDocument()
    expect(screen.queryByText('Reading one')).not.toBeInTheDocument()
    expect(content.searchContent).toHaveBeenLastCalledWith('packages', expect.anything(), expect.objectContaining({ skill: 'LISTENING' }), null, expect.any(AbortSignal), undefined)
  })

  it('hides a test only after confirmation, and brings a hidden one back', async () => {
    show()
    await screen.findByText('Reading one')

    menuOf('PT-R-1')
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ẩn Reading one' }))
    expect(api.archivePackage).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: 'Ẩn' }))
    await waitFor(() => expect(api.archivePackage).toHaveBeenCalledWith(reading.id))

    // The dialog closes and the list reloads: the rest of the page is inert until then.
    await screen.findByText('Reading one')
    fireEvent.click(await screen.findByRole('button', { name: 'Tải thêm' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Hành động của PT-W-1' }))
    expect(content.searchContent).toHaveBeenLastCalledWith('packages', expect.anything(), expect.objectContaining({ type: 'PRACTICE_TEST' }), 'practice-next', expect.any(AbortSignal), undefined)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Khôi phục Writing one' }))
    await waitFor(() => expect(api.restorePackage).toHaveBeenCalledWith(hidden.id))
  })

  it('sends only the fields that changed from the edit drawer', async () => {
    show()
    await screen.findByText('Listening three')

    menuOf('PT-L-3')
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sửa thông tin Listening three' }))
    const premium = await screen.findByRole('switch', { name: 'Chỉ học viên Premium làm được' })
    expect(premium).toBeChecked()
    fireEvent.click(premium)
    const dialog = screen.getByRole('form', { name: 'Sửa thông tin gói' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))

    await waitFor(() => expect(api.updatePackageInfo).toHaveBeenCalledWith(listening.id, { accessLevel: 'FREE' }))
  })
})
