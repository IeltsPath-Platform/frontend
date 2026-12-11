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
/** Opens the collapsed active rubric and waits until the next version is known, so a draft can be started. */
async function openActive() {
  fireEvent.click(await screen.findByRole('button', { name: 'Mở rubric' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Tạo bản nháp từ bản đang dùng' })).toBeEnabled())
}
// The editor has dozens of labelled fields and jsdom finds a field by its label slowly, so a test that edits it needs time.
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
  it('lists active rubrics collapsed, opens one on demand and reads the task from the URL', async () => {
    show()
    expect(await screen.findByText('IELTS_WRITING_T2 · Phiên bản 1')).toBeInTheDocument()
    expect(screen.queryByText('Tiêu chí TR')).not.toBeInTheDocument()
    expect(api.fetchAuthorRubric).not.toHaveBeenCalled()
    expect(content.searchContent).toHaveBeenCalledWith('rubrics/versions', expect.anything(), { task: 'TASK_2', status: 'ACTIVE', q: '' }, null, expect.any(AbortSignal), undefined)

    fireEvent.click(screen.getByRole('button', { name: 'Mở rubric' }))
    expect(await screen.findByText('Tiêu chí TR')).toBeInTheDocument()
    expect(api.fetchAuthorRubric).toHaveBeenCalledWith('IELTS_WRITING_T2', 1, expect.any(AbortSignal))
    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết' }))
    expect(await screen.findByText('Bài mẫu học thuật')).toBeInTheDocument()
    expect(screen.getByText('Đang dùng')).toBeInTheDocument()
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
    fireEvent.click(screen.getByRole('button', { name: 'Tạo bản nháp từ bản đang dùng' }))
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
    expect(screen.getByText('Bản tiếp theo: 9 (theo toàn bộ lịch sử phiên bản).')).toBeInTheDocument()
    expect(api.latestRubricVersion).toHaveBeenCalledWith(active.code, expect.any(AbortSignal))
    fireEvent.click(screen.getByRole('button', { name: 'Tạo bản nháp từ bản đang dùng' }))
    fireEvent.submit(screen.getByRole('form', { name: 'Soạn rubric' }))
    await waitFor(() => expect(api.createRubric).toHaveBeenCalledWith(expect.objectContaining({ code: active.code, version: 9 })))
  })

  it('blocks creation during history loading and failure, then retries without guessing', async () => {
    let rejectHistory!: (reason: Error) => void
    api.latestRubricVersion.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectHistory = reject }))
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Mở rubric' }))
    expect(await screen.findByText('Đang tải lịch sử phiên bản rubric…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tạo bản nháp từ bản đang dùng' })).toBeDisabled()
    expect(screen.queryByText(/Bản tiếp theo:/)).not.toBeInTheDocument()
    await act(async () => rejectHistory(new Error('Mất kết nối')))
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được lịch sử phiên bản.')
    expect(screen.getByRole('button', { name: 'Tạo bản nháp từ bản đang dùng' })).toBeDisabled()
    expect(api.createRubric).not.toHaveBeenCalled()
    let resolveHistory!: (value: number) => void
    api.latestRubricVersion.mockReturnValueOnce(new Promise((resolve) => { resolveHistory = resolve }))
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tạo bản nháp từ bản đang dùng' })).toBeDisabled()
    await act(async () => resolveHistory(5))
    expect(await screen.findByText('Bản tiếp theo: 6 (theo toàn bộ lịch sử phiên bản).')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tạo bản nháp từ bản đang dùng' })).toBeEnabled()
    expect(api.latestRubricVersion).toHaveBeenCalledTimes(2)
  })

  it('loads the current task code and ignores history that arrives after switching tasks', async () => {
    let resolveOldHistory!: (value: number) => void
    api.latestRubricVersion.mockReturnValueOnce(new Promise((resolve) => { resolveOldHistory = resolve }))
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Mở rubric' }))
    await waitFor(() => expect(api.latestRubricVersion).toHaveBeenCalledWith(active.code, expect.any(AbortSignal)))
    const oldSignal = api.latestRubricVersion.mock.calls[0]![1] as AbortSignal
    api.latestRubricVersion.mockResolvedValue(4)
    fireEvent.click(screen.getByRole('button', { name: 'Writing Task 1' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Mở rubric' }))
    expect(await screen.findByText('Bản tiếp theo: 5 (theo toàn bộ lịch sử phiên bản).')).toBeInTheDocument()
    expect(api.latestRubricVersion).toHaveBeenLastCalledWith(taskOne.code, expect.any(AbortSignal))
    expect(oldSignal.aborted).toBe(true)
    await act(async () => resolveOldHistory(99))
    expect(screen.queryByText(/Bản tiếp theo: 100/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tạo bản nháp từ bản đang dùng' }))
    expect(screen.getByRole('heading', { name: 'IELTS_WRITING_T1 · Bản nháp 5' })).toBeInTheDocument()
  })

  it('reloads the lists after saving while keeping subsequent draft edits', async () => {
    api.createRubric.mockResolvedValue({ ...draft, sourceNote: 'Đã kiểm tra chuyên môn' })
    show()
    await openActive()
    fireEvent.click(screen.getByRole('button', { name: 'Tạo bản nháp từ bản đang dùng' }))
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
    fireEvent.click(screen.getByRole('button', { name: 'Tạo bản nháp từ bản đang dùng' }))
    fireEvent.submit(screen.getByRole('form', { name: 'Soạn rubric' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Mỗi tiêu chí cần ít nhất một band.')
    expect(api.createRubric).not.toHaveBeenCalled()
  })
  it('blocks duplicate bands inside a criterion', async () => {
    show()
    await openActive()
    fireEvent.click(screen.getByRole('button', { name: 'Tạo bản nháp từ bản đang dùng' }))
    const form = screen.getByRole('form', { name: 'Soạn rubric' })
    fireEvent.change(within(form).getByLabelText('Band 2 của tiêu chí 1'), { target: { value: '4' } })
    fireEvent.submit(form)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(api.createRubric).not.toHaveBeenCalled()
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
