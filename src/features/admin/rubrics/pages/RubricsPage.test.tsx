import { act, fireEvent, render, screen, waitFor, within } from '@/test/render'
import { answerConfirm } from '@/test/confirm'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cursorPage } from '@/test/cursor-fixtures'
import type { Rubric } from '../types'
import { RubricsPage } from './RubricsPage'

const { api, content } = vi.hoisted(() => ({
  api: { fetchAuthorRubric: vi.fn(), latestRubricVersion: vi.fn(), createRubric: vi.fn(), updateRubric: vi.fn(), activateRubric: vi.fn() },
  content: { searchContent: vi.fn() },
}))
vi.mock('../api/rubricApi', () => api)
vi.mock('../../course-drafts/api/contentSearchApi', () => content)
const active: Rubric = {
  code: 'IELTS_WRITING_T2', task: 'TASK_2', version: 1, status: 'ACTIVE', sourceNote: 'Rubric học thuật',
  criteria: (['TR', 'CC', 'LR', 'GRA'] as const).map((code, index) => ({ code, name: `Tiêu chí ${code}`, description: `Mô tả ${code}`, sortOrder: index + 1, knowledgePointId: `kp${index}`, bandDescriptors: Array.from({ length: 11 }, (_, step) => ({ band: 4 + step * 0.5, descriptor: `Mô tả band ${4 + step * 0.5}` })) })),
  examples: [{ band: 6.5, prompt: 'Đề bài học thuật', essay: 'Bài mẫu học thuật', commentary: 'Nhận xét bài mẫu' }],
}
const draft = { ...active, version: 2, status: 'DRAFT' as const }
const taskOne: Rubric = { ...active, code: 'IELTS_WRITING_T1', task: 'TASK_1' }

/** A row of the version lists, which carry counts instead of the whole rubric. */
const versionRow = (rubric: Rubric) => ({ code: rubric.code, task: rubric.task, version: rubric.version, status: rubric.status, criterionCount: rubric.criteria.length, exampleCount: rubric.examples.length })
/** The rubrics the version lists return, and the ones their detail request returns. */
let activeRubrics: Rubric[]
let draftRubrics: Rubric[]
let detailed: Rubric[]

function show() { return render(<MemoryRouter initialEntries={['/content-author/rubrics?task=TASK_2']}><RubricsPage /></MemoryRouter>) }
/** Waits for the active rubric and the next version number, so a draft can be started. */
async function openActive() {
  await waitFor(() => expect(screen.getByRole('button', { name: /^Tạo bản nháp/ })).toBeEnabled())
}// The editor has dozens of labelled fields and jsdom finds a field by its label slowly, so a test that edits it needs time.
vi.setConfig({ testTimeout: 30_000 })

describe('RubricsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    activeRubrics = [active, taskOne]
    draftRubrics = []
    detailed = [active, draft, taskOne]
    content.searchContent.mockImplementation(async (resource: string, _schema: unknown, filters: { task: string }) => {
      const source = resource === 'rubrics/versions' ? activeRubrics : draftRubrics
      return cursorPage(source.filter((rubric) => rubric.task === filters.task).map(versionRow))
    })
    api.fetchAuthorRubric.mockImplementation(async (code: string, version: number) => detailed.find((rubric) => rubric.code === code && rubric.version === version))
    api.latestRubricVersion.mockResolvedValue(1)
    api.createRubric.mockResolvedValue(draft)
    api.updateRubric.mockResolvedValue(draft)
    api.activateRubric.mockResolvedValue({ ...draft, status: 'ACTIVE' })
  })
  it('shows the criteria of the active rubric and reads the task from the URL', async () => {
    show()
    expect(await screen.findByText('IELTS_WRITING_T2 · Phiên bản 1')).toBeInTheDocument()
    expect(content.searchContent).toHaveBeenCalledWith('rubrics/versions', expect.anything(), { task: 'TASK_2', status: 'ACTIVE', q: '' }, null, expect.any(AbortSignal), undefined)

    expect(await screen.findByText('Tiêu chí TR')).toBeInTheDocument()
    expect(api.fetchAuthorRubric).toHaveBeenCalledWith('IELTS_WRITING_T2', 1, expect.any(AbortSignal))
    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết' }))
    expect(await screen.findByText('Bài mẫu học thuật')).toBeInTheDocument()
    expect(within(screen.getByRole('dialog')).getByText('Đang dùng')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    fireEvent.click(screen.getByRole('button', { name: 'Writing Task 1' }))
    await waitFor(() => expect(content.searchContent).toHaveBeenCalledWith('rubrics', expect.anything(), { task: 'TASK_1', q: '' }, null, expect.any(AbortSignal), undefined))
  })
  it('lists the drafts of the task with their counts', async () => {
    draftRubrics = [draft]
    show()
    const row = (await screen.findByText('Bản nháp 2')).closest('tr')!
    expect(row).toHaveTextContent('IELTS_WRITING_T2')
    expect(row).toHaveTextContent('4 tiêu chí · 1 bài mẫu')
    expect(content.searchContent).toHaveBeenCalledWith('rubrics', expect.anything(), { task: 'TASK_2', q: '' }, null, expect.any(AbortSignal), undefined)
  })
  it('posts a new draft then puts subsequent edits under the same code and version', async () => {
    show()
    await openActive()
    fireEvent.click(screen.getByRole('button', { name: /^Tạo bản nháp/ }))
    const form = screen.getByRole('form', { name: 'Soạn rubric' })
    fireEvent.change(within(form).getByLabelText('Nguồn rubric'), { target: { value: 'Đã kiểm tra chuyên môn' } })
    fireEvent.submit(form)
    await waitFor(() => expect(api.createRubric).toHaveBeenCalledWith(expect.objectContaining({ code: active.code, task: 'TASK_2', version: 2, sourceNote: 'Đã kiểm tra chuyên môn' })))
    expect(api.createRubric.mock.calls[0]![0]).not.toHaveProperty('status')
    expect(api.createRubric.mock.calls[0]![0].criteria[0]).not.toHaveProperty('knowledgePointId')
    await screen.findByText('Đã lưu bản nháp.')
    fireEvent.change(within(form).getByLabelText('Nguồn rubric'), { target: { value: 'Hiệu chỉnh lần hai' } })
    fireEvent.submit(form)
    await waitFor(() => expect(api.updateRubric).toHaveBeenCalledWith(expect.objectContaining({ code: active.code, version: 2, sourceNote: 'Hiệu chỉnh lần hai' })))
    expect(api.createRubric).toHaveBeenCalledTimes(1)
  })

  it('numbers the next version after the latest one in the history, retired or not, whatever drafts are loaded', async () => {
    draftRubrics = [{ ...draft, version: 7 }, { ...draft, version: 3 }]
    api.latestRubricVersion.mockResolvedValue(8)
    api.createRubric.mockResolvedValue({ ...draft, version: 9 })
    show()
    await openActive()
    expect(screen.getByRole('button', { name: 'Tạo bản nháp 9' })).toBeEnabled()
    expect(api.latestRubricVersion).toHaveBeenCalledWith(active.code, expect.any(AbortSignal))
    fireEvent.click(screen.getByRole('button', { name: /^Tạo bản nháp/ }))
    fireEvent.submit(screen.getByRole('form', { name: 'Soạn rubric' }))
    await waitFor(() => expect(api.createRubric).toHaveBeenCalledWith(expect.objectContaining({ code: active.code, version: 9 })))
  })

  it('blocks creation during history loading and failure, then retries without guessing', async () => {
    let rejectHistory!: (reason: Error) => void
    api.latestRubricVersion.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectHistory = reject }))
    show()
    expect(await screen.findByText('Đang tải lịch sử phiên bản rubric…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Tạo bản nháp/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /^Tạo bản nháp \d/ })).not.toBeInTheDocument()
    await act(async () => rejectHistory(new Error('Mất kết nối')))
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được lịch sử phiên bản.')
    expect(screen.getByRole('button', { name: /^Tạo bản nháp/ })).toBeDisabled()
    expect(api.createRubric).not.toHaveBeenCalled()
    let resolveHistory!: (value: number) => void
    api.latestRubricVersion.mockReturnValueOnce(new Promise((resolve) => { resolveHistory = resolve }))
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Tạo bản nháp/ })).toBeDisabled()
    await act(async () => resolveHistory(5))
    expect(await screen.findByRole('button', { name: 'Tạo bản nháp 6' })).toBeEnabled()
    expect(screen.getByRole('button', { name: /^Tạo bản nháp/ })).toBeEnabled()
    expect(api.latestRubricVersion).toHaveBeenCalledTimes(2)
  })

  it('loads the current task code and ignores history that arrives after switching tasks', async () => {
    let resolveOldHistory!: (value: number) => void
    api.latestRubricVersion.mockReturnValueOnce(new Promise((resolve) => { resolveOldHistory = resolve }))
    show()
    await waitFor(() => expect(api.latestRubricVersion).toHaveBeenCalledWith(active.code, expect.any(AbortSignal)))
    const oldSignal = api.latestRubricVersion.mock.calls[0]![1] as AbortSignal
    api.latestRubricVersion.mockResolvedValue(4)
    fireEvent.click(screen.getByRole('button', { name: 'Writing Task 1' }))
    expect(await screen.findByRole('button', { name: 'Tạo bản nháp 5' })).toBeEnabled()
    expect(api.latestRubricVersion).toHaveBeenLastCalledWith(taskOne.code, expect.any(AbortSignal))
    expect(oldSignal.aborted).toBe(true)
    await act(async () => resolveOldHistory(99))
    expect(screen.queryByRole('button', { name: 'Tạo bản nháp 100' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Tạo bản nháp/ }))
    expect(screen.getByRole('heading', { name: 'IELTS_WRITING_T1 · Bản nháp 5' })).toBeInTheDocument()
  })

  it('reloads the lists after saving while keeping subsequent draft edits', async () => {
    api.createRubric.mockResolvedValue({ ...draft, sourceNote: 'Đã kiểm tra chuyên môn' })
    show()
    await openActive()
    fireEvent.click(screen.getByRole('button', { name: /^Tạo bản nháp/ }))
    const form = screen.getByRole('form', { name: 'Soạn rubric' })
    fireEvent.change(within(form).getByLabelText('Nguồn rubric'), { target: { value: 'Đã kiểm tra chuyên môn' } })
    const listCalls = content.searchContent.mock.calls.length
    draftRubrics = [draft]
    api.latestRubricVersion.mockResolvedValue(2)
    fireEvent.submit(form)
    await screen.findByText('Đã lưu bản nháp.')
    await waitFor(() => expect(content.searchContent.mock.calls.length).toBeGreaterThan(listCalls))
    expect(await screen.findByText('Bản nháp 2', { selector: 'td' })).toBeInTheDocument()
    expect(within(form).getByLabelText('Nguồn rubric')).toHaveValue('Đã kiểm tra chuyên môn')
    fireEvent.change(within(form).getByLabelText('Nguồn rubric'), { target: { value: 'Đang sửa tiếp' } })
    fireEvent.submit(form)
    await waitFor(() => expect(api.updateRubric).toHaveBeenCalledWith(expect.objectContaining({ version: 2, sourceNote: 'Đang sửa tiếp' })))
    expect(api.createRubric).toHaveBeenCalledTimes(1)
  })
  it('does not save a criterion without any band descriptors', async () => {
    detailed = [{ ...active, criteria: [{ ...active.criteria[0], bandDescriptors: [] }] }]
    show()
    await openActive()
    fireEvent.click(screen.getByRole('button', { name: /^Tạo bản nháp/ }))
    fireEvent.submit(screen.getByRole('form', { name: 'Soạn rubric' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Mỗi tiêu chí cần ít nhất một band.')
    expect(api.createRubric).not.toHaveBeenCalled()
  })
  it('blocks duplicate bands inside a criterion and lets one of them be removed', async () => {
    const [first] = active.criteria
    detailed = [{ ...active, criteria: [{ ...first!, bandDescriptors: [...first!.bandDescriptors, { band: 4, descriptor: 'Trùng' }] }] }]
    show()
    await openActive()
    fireEvent.click(screen.getByRole('button', { name: /^Tạo bản nháp/ }))
    fireEvent.submit(screen.getByRole('form', { name: 'Soạn rubric' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Band trong một tiêu chí không được trùng.')
    expect(screen.getByRole('tab', { name: /TR.*có lỗi/ })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Xóa band 4.0' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
  it('edits one criterion and one band at a time, keeping the band across criteria', async () => {
    show()
    await openActive()
    fireEvent.click(screen.getByRole('button', { name: /^Tạo bản nháp/ }))
    expect(screen.getByLabelText('Nguồn rubric')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'TR · Tiêu chí TR' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'TR' }))
    expect(screen.getByRole('heading', { name: 'TR · Tiêu chí TR' })).toBeInTheDocument()
    expect(screen.getByLabelText('Mô tả band 4.0 của tiêu chí 1')).toHaveValue('Mô tả band 4')
    fireEvent.click(screen.getByRole('button', { name: 'Band 5.5' }))
    expect(screen.getByLabelText('Mô tả band 5.5 của tiêu chí 1')).toHaveValue('Mô tả band 5.5')
    expect(screen.queryByLabelText('Mô tả band 4.0 của tiêu chí 1')).not.toBeInTheDocument()

    fireEvent.keyDown(screen.getByRole('tab', { name: 'TR' }), { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'CC' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByLabelText('Mô tả band 5.5 của tiêu chí 2')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Band 3.0, chưa có mô tả' }))
    fireEvent.click(screen.getByRole('button', { name: 'Thêm mô tả band 3.0' }))
    expect(screen.getByLabelText('Mô tả band 3.0 của tiêu chí 2')).toHaveValue('')
  })
  it('opens the tab and band of the first mistake when saving', async () => {
    show()
    await openActive()
    fireEvent.click(screen.getByRole('button', { name: /^Tạo bản nháp/ }))
    fireEvent.click(screen.getByRole('tab', { name: 'CC' }))
    fireEvent.click(screen.getByRole('button', { name: 'Band 6.0' }))
    fireEvent.change(screen.getByLabelText('Mô tả band 6.0 của tiêu chí 2'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Band 4.0' }))
    fireEvent.click(screen.getByRole('tab', { name: /^Chung/ }))

    fireEvent.submit(screen.getByRole('form', { name: 'Soạn rubric' }))

    const field = await screen.findByLabelText('Mô tả band 6.0 của tiêu chí 2')
    expect(field).toHaveAccessibleDescription(/không được để trống/)
    await waitFor(() => expect(field).toHaveFocus())
    expect(screen.getByRole('button', { name: 'Band 6.0, chưa có mô tả, có lỗi' })).toHaveAttribute('aria-pressed', 'true')
    expect(api.createRubric).not.toHaveBeenCalled()
  })
  it('keeps the criteria of the task fixed', async () => {
    show()
    await openActive()
    fireEvent.click(screen.getByRole('button', { name: /^Tạo bản nháp/ }))
    fireEvent.click(screen.getByRole('tab', { name: 'TR' }))
    const form = screen.getByRole('form', { name: 'Soạn rubric' })
    expect(within(form).queryByLabelText(/Mã tiêu chí|Tên tiêu chí/)).not.toBeInTheDocument()
    expect(within(form).queryByRole('button', { name: /Thêm tiêu chí|Xóa tiêu chí/ })).not.toBeInTheDocument()
  })
  it('puts back a criterion that a saved draft lacks, under its standard name', async () => {
    detailed = [{ ...active, criteria: active.criteria.slice(0, 3) }]
    show()
    await openActive()
    fireEvent.click(screen.getByRole('button', { name: /^Tạo bản nháp/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Thêm tiêu chí GRA' }))
    expect(screen.getByRole('heading', { name: 'GRA · Grammatical Range and Accuracy' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Thêm tiêu chí/ })).not.toBeInTheDocument()
  })
  it('confirms the grading impact before activating a saved draft', async () => {
    draftRubrics = [draft]
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Hành động của bản nháp 2' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sửa bản nháp 2' }))
    expect(api.fetchAuthorRubric).toHaveBeenCalledWith(active.code, 2)
    fireEvent.click(await screen.findByRole('button', { name: 'Kích hoạt' }))
    const popup = await answerConfirm(false)
    expect(popup).toHaveTextContent('Rubric này sẽ được dùng để chấm mọi bài Writing Task 2 từ bây giờ.')
    expect(api.activateRubric).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Kích hoạt' }))
    await answerConfirm(true)
    await waitFor(() => expect(api.activateRubric).toHaveBeenCalledWith(active.code, 2))
  })
  it('requires saving changes before activation', async () => {
    draftRubrics = [draft]
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Hành động của bản nháp 2' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sửa bản nháp 2' }))
    fireEvent.change(await screen.findByLabelText('Nguồn rubric'), { target: { value: 'Nguồn mới' } })
    expect(screen.getByRole('button', { name: 'Kích hoạt' })).toBeDisabled()
  })
})
