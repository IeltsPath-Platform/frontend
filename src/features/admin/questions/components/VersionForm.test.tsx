import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cursorPage } from '@/test/cursor-fixtures'
import type { ContentFilters } from '../../course-drafts/api/contentSearchApi'
import { initialFormState, type VersionFormState } from '../lib/versionForm'
import type { VersionRequest } from '../types'
import { VersionForm } from './VersionForm'

const { content } = vi.hoisted(() => ({ content: { searchContent: vi.fn() } }))
vi.mock('../../course-drafts/api/contentSearchApi', () => content)

const NODES = [
  { id: 'kp1', code: 'W11_OVERVIEW', name: 'Overview', kind: 'STRATEGY', status: 'ACTIVE' },
  { id: 'kp2', code: 'W12_COMPARE', name: 'Compare', kind: 'STRATEGY', status: 'ACTIVE' },
  { id: 'kp3', code: 'W99_OTHER', name: 'Other', kind: 'STRATEGY', status: 'ACTIVE' },
]

function renderForm(props: { initialState?: VersionFormState; onSubmit?: (body: VersionRequest) => Promise<void> } = {}) {
  const onSubmit = props.onSubmit ?? vi.fn().mockResolvedValue(undefined)
  render(<VersionForm initialState={props.initialState} nextVersionNumber={1} onCancel={() => undefined} onSubmit={onSubmit} questionType="ESSAY" />)
  return onSubmit
}

async function linkKnowledgePoints(...codes: string[]) {
  fireEvent.click(await screen.findByRole('button', { name: 'Chọn điểm kiến thức' }))
  const picker = await screen.findByRole('dialog', { name: 'Chọn điểm kiến thức' })
  for (const code of codes) fireEvent.click(await within(picker).findByRole('checkbox', { name: new RegExp(code) }))
  fireEvent.click(within(picker).getByRole('button', { name: 'Xong' }))
}

function shortState(overrides: Partial<VersionFormState> = {}): VersionFormState {
  return {
    ...initialFormState('ESSAY', 1),
    stem: 'Write two sentences about the trend.',
    essayTask: 'SHORT',
    minWords: '20',
    maxWords: '80',
    knowledgePoints: [{ knowledgePointId: 'kp1', weight: 1 }],
    ...overrides,
  }
}

describe('VersionForm short writing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // The linked points are looked up by id; the picker's own list searches every point.
    content.searchContent.mockReset().mockImplementation(async (resource: string, _schema: unknown, filters: ContentFilters) => {
      expect(resource).toBe('knowledge-points')
      const ids = filters.ids === undefined ? null : [filters.ids].flat()
      return cursorPage(ids ? NODES.filter((node) => ids.includes(node.id)) : NODES)
    })
  })

  it('offers the short writing fields instead of the band, with a default word range', () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('Dạng bài'), { target: { value: 'SHORT' } })

    expect(screen.getByLabelText('Hình thức viết ngắn')).toHaveValue('PARAGRAPH')
    expect(screen.getByLabelText('Số từ tối thiểu')).toHaveValue('20')
    expect(screen.getByLabelText('Số từ tối đa')).toHaveValue('80')
    expect(screen.queryByLabelText('Band đạt')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Thêm mục checklist' })).toBeInTheDocument()
  })

  it('adds, removes and reorders checklist items', () => {
    renderForm({ initialState: shortState() })
    const add = screen.getByRole('button', { name: 'Thêm mục checklist' })
    fireEvent.click(add)
    fireEvent.click(add)
    fireEvent.change(screen.getByLabelText('Tiêu chí mục 1'), { target: { value: 'FIRST' } })
    fireEvent.change(screen.getByLabelText('Tiêu chí mục 2'), { target: { value: 'SECOND' } })

    fireEvent.click(screen.getByRole('button', { name: 'Chuyển mục checklist 2 lên' }))
    expect(screen.getByLabelText('Tiêu chí mục 1')).toHaveValue('SECOND')
    expect(screen.getByLabelText('Tiêu chí mục 2')).toHaveValue('FIRST')

    fireEvent.click(screen.getByRole('button', { name: 'Xóa mục checklist 1' }))
    expect(screen.getByLabelText('Tiêu chí mục 1')).toHaveValue('FIRST')
    expect(screen.queryByLabelText('Tiêu chí mục 2')).not.toBeInTheDocument()
  })

  it('lets an item pick only among the knowledge points linked to the question', async () => {
    renderForm({ initialState: shortState({ knowledgePoints: [] }) })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm mục checklist' }))
    await linkKnowledgePoints('W11_OVERVIEW', 'W12_COMPARE')

    const select = screen.getByLabelText('KP của mục 1')
    await waitFor(() => expect(within(select).getAllByRole('option').map((option) => option.textContent))
      .toEqual(['Chọn KP', 'W11_OVERVIEW – Overview', 'W12_COMPARE – Compare']))
  })

  it('sends the SHORT answer spec with the checklist and no band', async () => {
    const onSubmit = renderForm({ initialState: shortState({ checklist: [{ code: '', knowledgePointCode: '', criterion: '' }] }) })
    await waitFor(() => expect(within(screen.getByLabelText('KP của mục 1')).getAllByRole('option')).toHaveLength(2))
    fireEvent.change(screen.getByLabelText('KP của mục 1'), { target: { value: 'W11_OVERVIEW' } })
    fireEvent.change(screen.getByLabelText('Tiêu chí mục 1'), { target: { value: 'Nêu được xu hướng chính' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    const body = (onSubmit as ReturnType<typeof vi.fn>).mock.calls[0][0] as VersionRequest
    expect(JSON.parse(body.answerSpecJson ?? '')).toEqual({
      type: 'ESSAY', task: 'SHORT', format: 'PARAGRAPH', minWords: 20, maxWords: 80,
      checklist: [{ code: 'ITEM_1', knowledgePointCode: 'W11_OVERVIEW', criterion: 'Nêu được xu hướng chính' }],
    })
    expect(body.knowledgePoints).toEqual([{ knowledgePointId: 'kp1', weight: 1 }])
  })

  it('shows each checklist problem under its field and sends nothing', async () => {
    const onSubmit = renderForm({ initialState: shortState({ checklist: [{ code: '', knowledgePointCode: '', criterion: '' }] }) })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))

    expect(await screen.findByText('Chọn KP cho mục 1.')).toBeInTheDocument()
    expect(screen.getByText('Tiêu chí mục 1 không được để trống.')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('refuses an empty checklist and a word range that is upside down', async () => {
    const onSubmit = renderForm({ initialState: shortState({ minWords: '90', maxWords: '80' }) })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))

    expect(await screen.findByText('Checklist cần ít nhất một mục.')).toBeInTheDocument()
    expect(screen.getByText('Số từ tối đa phải lớn hơn hoặc bằng số từ tối thiểu.')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('refuses an item whose knowledge point is not linked to the question', async () => {
    const onSubmit = renderForm({
      initialState: shortState({ checklist: [{ code: 'OV_TREND', knowledgePointCode: 'W99_OTHER', criterion: 'Nêu xu hướng' }] }),
    })
    await waitFor(() => expect(screen.getByRole('option', { name: 'W11_OVERVIEW – Overview' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }))

    expect(await screen.findByText('KP của mục 1 không thuộc câu hỏi.')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('keeps the Task 2 form on the band, without the checklist', () => {
    renderForm()

    expect(screen.getByLabelText('Band đạt')).toBeInTheDocument()
    expect(screen.queryByLabelText('Hình thức viết ngắn')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thêm mục checklist' })).not.toBeInTheDocument()
  })
})
