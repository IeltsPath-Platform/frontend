import { cursorPage } from '@/test/cursor-fixtures'
import type { ContentFilters } from '../../course-drafts/api/contentSearchApi'
import type { KnowledgePoint } from '../types'
import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { KnowledgePointDrawer } from './KnowledgePointDrawer'

const { points, settings, content } = vi.hoisted(() => ({
  points: { createKnowledgePoint: vi.fn(), updateKnowledgePoint: vi.fn(), replacePrerequisites: vi.fn() },
  settings: { fetchCodeSettings: vi.fn(), fetchCodeSuggestion: vi.fn() },
  content: { searchContent: vi.fn() },
}))
vi.mock('../api/knowledgePointApi', () => points)
vi.mock('../../code-settings/api/codeSettingsApi', () => settings)
vi.mock('../../course-drafts/api/contentSearchApi', () => content)

function renderDrawer() {
  return render(<KnowledgePointDrawer node={null} topics={[{ id: 'topic-1', code: 'READING_1', name: 'Reading', skill: 'READING', courseId: null, status: 'ACTIVE', sortOrder: 1 }]} onClose={vi.fn()} onSaved={vi.fn()} />)
}

async function fillRequiredFields() {
  fireEvent.change(await screen.findByLabelText('Tên'), { target: { value: 'Read short texts' } })
  fireEvent.click(screen.getByRole('button', { name: 'Chủ đề' }))
  fireEvent.click(await screen.findByRole('button', { name: 'READING_1 · Reading' }))
  fireEvent.click(screen.getByRole('radio', { name: 'Ngữ pháp' }))
  fireEvent.click(screen.getByRole('radio', { name: 'Khái niệm' }))
  fireEvent.change(screen.getByLabelText('Khả năng đạt được'), { target: { value: 'Read short texts accurately.' } })
}

describe('KnowledgePointDrawer generated codes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    content.searchContent.mockReset().mockImplementation(async (resource: string) => cursorPage(resource === 'topics' ? [{ id: 'topic-1', code: 'READING_1', name: 'Reading' }] : []))
    points.createKnowledgePoint.mockResolvedValue({ id: 'new-id', topicId: 'topic-1', code: 'R55_READ_SHORT_TEXTS', name: 'Read short texts', kind: 'STRATEGY', learningType: 'CONCEPT', skill: 'READING', status: 'ACTIVE' })
    points.replacePrerequisites.mockResolvedValue(undefined)
    settings.fetchCodeSettings.mockResolvedValue([{ kind: 'KNOWLEDGE_POINT', applied: true, pattern: '{PREFIX}{LEVEL}_{NAME}', startNumber: 1, editable: false }])
    settings.fetchCodeSuggestion.mockImplementation(async (context) => ({ code: `R${context.level}_${context.name.toUpperCase().replaceAll(' ', '_')}`, applied: true, editable: false }))
  })

  it('updates the suggestion from the form context, keeps a typed code, and puts code first', async () => {
    renderDrawer()
    const code = await screen.findByLabelText('Mã')
    const level = await screen.findByRole('group', { name: /Mức band/ })
    expect(code.compareDocumentPosition(level) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Ngữ pháp' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Reading' }))
    fireEvent.click(screen.getByRole('radio', { name: '5.5' }))
    fireEvent.change(screen.getByLabelText('Tên'), { target: { value: 'Read texts' } })

    await waitFor(() => expect(code).toHaveValue('R55_READ_TEXTS'))
    fireEvent.change(code, { target: { value: 'CUSTOM_CODE' } })
    fireEvent.change(screen.getByLabelText('Tên'), { target: { value: 'Read passages' } })
    await waitFor(() => expect(settings.fetchCodeSuggestion).toHaveBeenCalledWith(
      expect.objectContaining({ kpKind: 'GRAMMAR', skill: 'READING', level: 55, name: 'Read passages' }), expect.any(AbortSignal),
    ))
    expect(code).toHaveValue('CUSTOM_CODE')
  })

  it('hides the level when generation is off and preserves manual code validation', async () => {
    settings.fetchCodeSettings.mockResolvedValue([{ kind: 'KNOWLEDGE_POINT', applied: false, pattern: '{PREFIX}{LEVEL}_{NAME}', startNumber: 1, editable: true }])
    renderDrawer()
    await screen.findByLabelText('Mã')
    expect(screen.queryByLabelText('Mức band')).not.toBeInTheDocument()
    expect(settings.fetchCodeSuggestion).not.toHaveBeenCalled()
    await fillRequiredFields()
    fireEvent.change(screen.getByLabelText('Mã'), { target: { value: 'R55_READ_SHORT_TEXTS' } })
    fireEvent.submit(screen.getByRole('form', { name: 'Điểm kiến thức mới' }))
    await waitFor(() => expect(points.createKnowledgePoint).toHaveBeenCalledWith(expect.objectContaining({ code: 'R55_READ_SHORT_TEXTS' })))
    expect(points.createKnowledgePoint.mock.calls[0]?.[0]).not.toHaveProperty('codeLevel')
  })

  it('locks code, sends no code field, and includes the selected code level', async () => {
    renderDrawer()
    await screen.findByLabelText('Mã')
    fireEvent.click(screen.getByRole('radio', { name: 'Ngữ pháp' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Reading' }))
    fireEvent.click(screen.getByRole('radio', { name: '5.5' }))
    fireEvent.change(await screen.findByLabelText('Tên'), { target: { value: 'Read short texts' } })
    await waitFor(() => expect(screen.getByLabelText('Mã')).toHaveValue('R55_READ_SHORT_TEXTS'))
    expect(screen.getByLabelText('Mã')).toBeDisabled()
    await fillRequiredFields()
    fireEvent.submit(screen.getByRole('form', { name: 'Điểm kiến thức mới' }))
    await waitFor(() => expect(points.createKnowledgePoint).toHaveBeenCalled())
    expect(points.createKnowledgePoint.mock.calls[0]?.[0]).not.toHaveProperty('code')
    expect(points.createKnowledgePoint.mock.calls[0]?.[0]).toHaveProperty('codeLevel', 55)
  })

  it('shows a field error when a generated suggestion does not match the code rule', async () => {
    settings.fetchCodeSuggestion.mockResolvedValue({ code: 'BAD-CODE', applied: true, editable: true })
    renderDrawer()
    await screen.findByLabelText('Mã')
    fireEvent.click(screen.getByRole('radio', { name: 'Ngữ pháp' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Reading' }))
    fireEvent.click(screen.getByRole('radio', { name: '5.5' }))
    fireEvent.change(await screen.findByLabelText('Tên'), { target: { value: 'Read short texts' } })
    await waitFor(() => expect(screen.getByLabelText('Mã')).toHaveValue('BAD-CODE'))
    await fillRequiredFields()
    fireEvent.submit(screen.getByRole('form', { name: 'Điểm kiến thức mới' }))
    expect(await screen.findByText(/Mã phải có dạng/)).toBeInTheDocument()
    expect(points.createKnowledgePoint).not.toHaveBeenCalled()
  })
  it('waits for every prerequisite page, retains rows on a failed continuation, and replaces the complete edited set', async () => {
    const point: KnowledgePoint = { id: 'edited', topicId: 'topic-1', code: 'R55_EDITED', name: 'Edited', kind: 'STRATEGY', learningType: 'CONCEPT', skill: 'READING', status: 'ACTIVE', canDo: 'Read.', description: null, cefrLevel: null, scopeIn: null, scopeOut: null }
    const first = { ...point, id: 'first', code: 'R55_FIRST', name: 'First' }
    const last = { ...point, id: 'last', code: 'R55_LAST', name: 'Last' }
    let failMore = true
    content.searchContent.mockImplementation(async (resource: string, _schema: unknown, filters: ContentFilters, cursor: string | null) => {
      if (resource.endsWith('/relations')) {
        if (!cursor) return cursorPage([first], { size: 50, totalElements: 2, hasMore: true, nextCursor: 'prerequisites-next' })
        if (failMore) { failMore = false; throw new Error('failed continuation') }
        return cursorPage([last], { size: 50, totalElements: null })
      }
      if (resource === 'topics') return cursorPage([{ id: 'topic-1', code: 'READING_1', name: 'Reading' }])
      return cursorPage(filters.ids ? [point] : [first, last])
    })
    points.updateKnowledgePoint.mockResolvedValue(point)
    render(<KnowledgePointDrawer node={{ ...point, status: 'ACTIVE' }} topics={[]} onClose={vi.fn()} onSaved={vi.fn()} />)
    await screen.findByText('Tải đầy đủ tiên quyết trước khi sửa danh sách.')
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(points.replacePrerequisites).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Tải thêm' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }))
    expect(screen.getByText('R55_FIRST · First')).toBeInTheDocument()
    const form = await screen.findByRole('form', { name: 'Sửa R55_EDITED' })
    expect(content.searchContent).toHaveBeenCalledWith('knowledge-points/edited/relations', expect.anything(), { direction: 'PREREQUISITES', includeInactive: true }, 'prerequisites-next', expect.any(AbortSignal), 50)
    const selected = within(form).getByRole('list', { name: 'Tiên quyết đã chọn' })
    expect(selected).toHaveTextContent('R55_FIRST · First')
    expect(selected).toHaveTextContent('R55_LAST · Last')
    fireEvent.click(within(selected).getAllByRole('button', { name: 'Bỏ chọn' })[0]!)
    fireEvent.click(within(form).getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(points.replacePrerequisites).toHaveBeenCalledWith('edited', ['last']))
  })

  it('keeps a newly selected prerequisite label when the remote query changes', async () => {
    content.searchContent.mockImplementation(async (resource: string, _schema: unknown, filters: ContentFilters) => {
      if (resource === 'topics') return cursorPage([])
      return cursorPage(filters.q === 'other' ? [] : [{ id: 'remote', code: 'R55_REMOTE', name: 'Remote prerequisite' }])
    })
    renderDrawer()
    fireEvent.click(await screen.findByRole('checkbox', { name: /R55_REMOTE/ }))
    fireEvent.change(screen.getByLabelText('Tìm điểm kiến thức tiên quyết'), { target: { value: 'other' } })
    await screen.findByText('Không có điểm nào khớp.')
    expect(screen.getByRole('list', { name: 'Tiên quyết đã chọn' })).toHaveTextContent('R55_REMOTE · Remote prerequisite')
  })

})
