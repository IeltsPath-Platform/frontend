import { render, screen, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearAccessToken, setAccessToken } from '@/lib/httpClient'
import { menuEntriesFor } from './adminMenu'
import { AdminSidebar } from './AdminSidebar'

function renderSidebar(path = '/content-author') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AdminSidebar entries={menuEntriesFor(['CONTENT_AUTHOR'])} />
    </MemoryRouter>,
  )
}

const flyout = (name: string) => screen.getByRole('list', { name })

describe('AdminSidebar groups', () => {
  it('shows one button per group and keeps single screens as links', () => {
    renderSidebar()
    expect(screen.getByRole('link', { name: 'Tổng quan nội dung' })).toHaveAttribute('href', '/content-author')
    expect(screen.getByRole('link', { name: 'Thiết lập tham số' })).toHaveAttribute('href', '/content-author/settings')
    for (const label of ['Chương trình học', 'Câu hỏi & đề', 'Chất lượng chấm']) {
      expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-expanded', 'false')
    }
  })

  it('lists every screen of a group as a link inside its sub-menu', () => {
    renderSidebar()
    const links = within(flyout('Câu hỏi & đề')).getAllByRole('link').map((link) => link.getAttribute('href'))
    expect(links).toEqual(['/content-author/questions', '/content-author/packages', '/content-author/practice-tests', '/content-author/placement-tests', '/content-author/mock-tests', '/content-author/ai-drafts'])
    const curriculum = within(flyout('Chương trình học')).getAllByRole('link').map((link) => link.getAttribute('href'))
    expect(curriculum).toEqual(['/content-author/courses', '/content-author/knowledge-graph', '/content-author/course-import'])
  })

  it('opens the sub-menu when the pointer rests on the icon and closes it when the pointer leaves', async () => {
    const user = userEvent.setup()
    renderSidebar()
    const button = screen.getByRole('button', { name: 'Chương trình học' })

    await user.hover(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(flyout('Chương trình học')).toHaveClass('is-open')

    await user.unhover(button)
    await new Promise((resolve) => setTimeout(resolve, 250))
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(flyout('Chương trình học')).not.toHaveClass('is-open')
  })

  it('keeps the sub-menu open while the pointer moves from the icon onto it', async () => {
    const user = userEvent.setup()
    renderSidebar()
    const button = screen.getByRole('button', { name: 'Chương trình học' })

    await user.hover(button)
    await user.unhover(button)
    await user.hover(within(flyout('Chương trình học')).getByRole('link', { name: 'Cây tri thức' }))
    await new Promise((resolve) => setTimeout(resolve, 250))

    expect(button).toHaveAttribute('aria-expanded', 'true')
  })

  it('opens on click for keyboard users and closes on Escape', async () => {
    const user = userEvent.setup()
    renderSidebar()
    const button = screen.getByRole('button', { name: 'Chất lượng chấm' })

    button.focus()
    await user.keyboard('{Enter}')
    expect(button).toHaveAttribute('aria-expanded', 'true')

    await user.keyboard('{Escape}')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
  })

  it('closes when the user clicks elsewhere', async () => {
    const user = userEvent.setup()
    renderSidebar()
    const button = screen.getByRole('button', { name: 'Chương trình học' })

    await user.hover(button)
    await user.click(document.body)

    expect(button).toHaveAttribute('aria-expanded', 'false')
  })

  it('marks the group of the current screen as active and highlights the screen inside it', () => {
    renderSidebar('/content-author/packages/123')
    expect(screen.getByRole('button', { name: 'Câu hỏi & đề' })).toHaveClass('is-active')
    expect(screen.getByRole('button', { name: 'Chương trình học' })).not.toHaveClass('is-active')
    expect(screen.getByRole('link', { name: 'Đề & gói câu hỏi' })).toHaveClass('is-active')
  })

  it('closes the sub-menu after a screen is chosen', async () => {
    const user = userEvent.setup()
    renderSidebar('/content-author')
    const button = screen.getByRole('button', { name: 'Chương trình học' })

    await user.hover(button)
    await user.click(within(flyout('Chương trình học')).getByRole('link', { name: 'Cây tri thức' }))

    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveClass('is-active')
  })
})

describe('AdminSidebar count of waiting reports', () => {
  afterEach(() => { clearAccessToken(); vi.unstubAllGlobals() })

  function examinerWith(response: () => Response) {
    const fetchMock = vi.fn<typeof fetch>(async () => response())
    vi.stubGlobal('fetch', fetchMock)
    setAccessToken('test-access-token')
    render(
      <MemoryRouter initialEntries={['/examiner']}>
        <AdminSidebar entries={menuEntriesFor(['EXAMINER'])} />
      </MemoryRouter>,
    )
    return fetchMock
  }

  const page = (total: number) => new Response(JSON.stringify({ content: [], page: 0, size: 1, totalElements: total, totalPages: 1 }),
    { status: 200, headers: { 'Content-Type': 'application/json' } })

  it('shows on the examiner work link how many reports wait, asking only for open report items', async () => {
    const fetchMock = examinerWith(() => page(4))

    expect(await screen.findByRole('link', { name: 'Việc cần làm, 4 báo cáo kết quả AI đang chờ' })).toHaveAttribute('href', '/examiner/work-items')
    const [url] = reportCountCalls(fetchMock)
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ queue: 'EXAMINER', kind: 'AI_RESULT_REPORT', status: 'ACTIVE', size: '1' })
  })

  it('shows no number when nothing waits or the count cannot be read', async () => {
    const fetchMock = examinerWith(() => page(0))
    await waitForCalls(fetchMock)
    expect(screen.getByRole('link', { name: 'Việc cần làm' })).toBeInTheDocument()
  })

  it('shows no number when the count cannot be read', async () => {
    const fetchMock = examinerWith(() => new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } }))
    await waitForCalls(fetchMock)
    expect(screen.getByRole('link', { name: 'Việc cần làm' })).toBeInTheDocument()
  })

  it('reads the count again once a report is decided', async () => {
    let total = 2
    const fetchMock = examinerWith(() => page(total))
    expect(await screen.findByRole('link', { name: 'Việc cần làm, 2 báo cáo kết quả AI đang chờ' })).toBeInTheDocument()
    total = 1
    window.dispatchEvent(new Event('ai-result-reports-changed'))
    expect(await screen.findByRole('link', { name: 'Việc cần làm, 1 báo cáo kết quả AI đang chờ' })).toBeInTheDocument()
    expect(reportCountCalls(fetchMock)).toHaveLength(2)
  })

  it('asks nothing for staff without the examiner work item', () => {
    const fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)
    renderSidebar()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

/** The examiner menu also counts the essays and speaking tests waiting for grading, so pick out the report count. */
function reportCountCalls(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input)))
    .filter((url) => url.pathname === '/api/learning/admin/work-items')
}

async function waitForCalls(fetchMock: ReturnType<typeof vi.fn>) {
  const { waitFor } = await import('@/test/render')
  await waitFor(() => expect(fetchMock).toHaveBeenCalled())
  await new Promise((resolve) => setTimeout(resolve, 0))
}
