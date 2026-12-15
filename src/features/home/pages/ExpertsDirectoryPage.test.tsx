import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAccessToken, setAccessToken } from '@/lib/httpClient'
import { ExpertsDirectoryPage } from './ExpertsDirectoryPage'

vi.mock('@/components/SiteNavbar', () => ({
  SiteNavbar: () => <header data-testid="site-navbar" />,
}))

const session = vi.hoisted(() => ({ isLoggedIn: true }))
vi.mock('@/features/auth/authSession', () => ({ useAuthSession: () => session }))

const fetchMock = vi.fn<typeof fetch>()
const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const MOCK_API_EXAMINERS = [
  {
    id: '00000000-0000-0000-0000-000000000003',
    displayName: 'THẠC SĨ LINH PHƯƠNG',
    avatarUrl: 'Buckets/avatars/images/00000000-0000-0000-0000-000000000003/linh-phuong.png',
    bio: 'Chuyên sâu chấm chữa Writing học thuật & Listening.',
    ieltsBand: 8.5,
    certificates: [
      { name: 'IELTS Academic', issuer: 'IDP Education', year: 2023, score: '8.5 Overall' },
      { name: 'CELTA', issuer: 'Cambridge', year: 2018, score: 'Pass A' },
    ],
    acceptingSubmissions: true,
  },
  {
    id: '00000000-0000-0000-0000-000000000004',
    displayName: 'GIẢNG VIÊN YẾN CHI',
    avatarUrl: 'Buckets/avatars/images/00000000-0000-0000-0000-000000000004/yen-chi.webp',
    bio: 'Chuyên gia Speaking & Coherence.',
    ieltsBand: 8.5,
    certificates: [
      { name: 'IELTS Academic (2x 8.5)', issuer: 'IDP Education', year: 2023, score: '8.5 Overall' },
    ],
    acceptingSubmissions: false,
  },
]

describe('ExpertsDirectoryPage (/mentors)', () => {
  beforeEach(() => {
    clearAccessToken()
    setAccessToken('learner-token')
    session.isLoggedIn = true
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('renders the list of examiners from mock API and links cards to /mentors/{id}', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(MOCK_API_EXAMINERS))

    render(
      <MemoryRouter initialEntries={['/mentors']}>
        <ExpertsDirectoryPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: /Học cùng những chuyên gia IELTS tận tâm nhất/i })).toBeInTheDocument()

    const list = await screen.findByRole('list', { name: 'Danh sách chuyên gia' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)

    const firstCardLink = within(list).getByRole('link', { name: /Xem hồ sơ THẠC SĨ LINH PHƯƠNG/i })
    expect(firstCardLink).toHaveAttribute('href', `/mentors/${MOCK_API_EXAMINERS[0].id}`)

    const secondCardLink = within(list).getByRole('link', { name: /Xem hồ sơ GIẢNG VIÊN YẾN CHI/i })
    expect(secondCardLink).toHaveAttribute('href', `/mentors/${MOCK_API_EXAMINERS[1].id}`)
  })

  it('filters examiners by skill chip and leaves the featured block above the filter bar alone', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValueOnce(jsonResponse(MOCK_API_EXAMINERS))

    render(
      <MemoryRouter initialEntries={['/mentors']}>
        <ExpertsDirectoryPage />
      </MemoryRouter>,
    )

    await screen.findByRole('list', { name: 'Danh sách chuyên gia' })
    expect(screen.getByTestId('featured-examiner-card')).toBeInTheDocument()

    const speakingChip = screen.getByRole('button', { name: 'Speaking' })
    expect(speakingChip).toHaveAttribute('aria-pressed', 'false')

    await user.click(speakingChip)
    expect(speakingChip).toHaveAttribute('aria-pressed', 'true')

    const list = screen.getByRole('list', { name: 'Danh sách chuyên gia' })
    expect(within(list).getByText('GIẢNG VIÊN YẾN CHI')).toBeInTheDocument()
    expect(within(list).queryByText('THẠC SĨ LINH PHƯƠNG')).not.toBeInTheDocument()

    const featured = screen.getByTestId('featured-examiner-card')
    expect(featured).toHaveTextContent('THẠC SĨ LINH PHƯƠNG')
    expect(featured.compareDocumentPosition(speakingChip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('keeps every examiner in the list for each sort option and reorders them', async () => {
    const user = userEvent.setup()
    const examiner = (id: number, displayName: string, ieltsBand: number, bio: string) => (
      { id: `00000000-0000-0000-0000-00000000000${id}`, displayName, ieltsBand, bio, certificates: [], acceptingSubmissions: true })
    fetchMock.mockResolvedValueOnce(jsonResponse([
      examiner(1, 'Mr Minh Quân', 7.5, '12 năm kinh nghiệm'),
      examiner(2, 'Ms Lan Phương', 8, '10 năm kinh nghiệm'),
      examiner(3, 'Mai Thu Trang', 8.5, 'Hơn 3 năm kinh nghiệm'),
    ]))

    render(
      <MemoryRouter initialEntries={['/mentors']}>
        <ExpertsDirectoryPage />
      </MemoryRouter>,
    )

    const list = await screen.findByRole('list', { name: 'Danh sách chuyên gia' })
    const names = () => within(list).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
    const sort = screen.getByRole('combobox', { name: 'Sắp xếp:' })

    expect(names()).toEqual(['Mai Thu Trang', 'Ms Lan Phương', 'Mr Minh Quân'])
    await user.selectOptions(sort, 'experience')
    expect(names()).toEqual(['Mr Minh Quân', 'Ms Lan Phương', 'Mai Thu Trang'])
    await user.selectOptions(sort, 'name')
    expect(names()).toEqual(['Ms Lan Phương', 'Mai Thu Trang', 'Mr Minh Quân'])
    expect(screen.getByTestId('featured-examiner-card')).toHaveTextContent('Mai Thu Trang')
  })

  it('shows initials, never another examiner, when there is no photo', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([{ ...MOCK_API_EXAMINERS[0], avatarUrl: null }]))

    render(
      <MemoryRouter initialEntries={['/mentors']}>
        <ExpertsDirectoryPage />
      </MemoryRouter>,
    )

    const list = await screen.findByRole('list', { name: 'Danh sách chuyên gia' })
    const portrait = within(list).getByRole('img', { name: 'THẠC SĨ LINH PHƯƠNG' }) as HTMLImageElement
    expect(decodeURIComponent(portrait.src)).toContain('>LP</text>')
  })

  it('filters examiners using the "Chỉ hiện chuyên gia đang nhận bài" switch', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValueOnce(jsonResponse(MOCK_API_EXAMINERS))

    render(
      <MemoryRouter initialEntries={['/mentors']}>
        <ExpertsDirectoryPage />
      </MemoryRouter>,
    )

    await screen.findByRole('list', { name: 'Danh sách chuyên gia' })

    const acceptingSwitch = screen.getByRole('switch', { name: /Chỉ hiện chuyên gia đang nhận bài/i })
    expect(acceptingSwitch).toHaveAttribute('aria-checked', 'false')

    await user.click(acceptingSwitch)
    expect(acceptingSwitch).toHaveAttribute('aria-checked', 'true')

    const list = screen.getByRole('list', { name: 'Danh sách chuyên gia' })
    expect(within(list).getByText('THẠC SĨ LINH PHƯƠNG')).toBeInTheDocument()
    expect(within(list).queryByText('GIẢNG VIÊN YẾN CHI')).not.toBeInTheDocument()
  })

  it('asks a guest to sign in and requests no examiners', () => {
    session.isLoggedIn = false

    render(
      <MemoryRouter initialEntries={['/mentors']}>
        <ExpertsDirectoryPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Đăng nhập để xem chuyên gia' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('list', { name: 'Danh sách chuyên gia' })).not.toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports a failed load without sample examiners and loads again on retry', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Lỗi máy chủ' }, 500))
    fetchMock.mockResolvedValueOnce(jsonResponse(MOCK_API_EXAMINERS))

    render(
      <MemoryRouter initialEntries={['/mentors']}>
        <ExpertsDirectoryPage />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa tải được danh sách')
    expect(screen.queryByRole('list', { name: 'Danh sách chuyên gia' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    const list = await screen.findByRole('list', { name: 'Danh sách chuyên gia' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  })

  it('ranks by the certified band alone and shows no invented figures', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([
      { id: '00000000-0000-0000-0000-000000000003', displayName: 'Cô Hương', certificates: [], acceptingSubmissions: true },
      { id: '00000000-0000-0000-0000-000000000009', displayName: 'ST Examiner 2', ieltsBand: 8, certificates: [], acceptingSubmissions: true },
    ]))

    render(
      <MemoryRouter initialEntries={['/mentors']}>
        <ExpertsDirectoryPage />
      </MemoryRouter>,
    )

    const list = await screen.findByRole('list', { name: 'Danh sách chuyên gia' })
    const cards = within(list).getAllByRole('listitem')
    expect(cards[0]).toHaveTextContent('ST Examiner 2')
    expect(cards[0]).toHaveTextContent('OVERALL 8.0')
    expect(cards[1]).toHaveTextContent('Chưa cập nhật band')
    expect(list).not.toHaveTextContent('Bài đã chấm')
  })

  it('shows empty filter state and resets filters when clicking "Xóa bộ lọc"', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValueOnce(jsonResponse(MOCK_API_EXAMINERS))

    render(
      <MemoryRouter initialEntries={['/mentors']}>
        <ExpertsDirectoryPage />
      </MemoryRouter>,
    )

    await screen.findByRole('list', { name: 'Danh sách chuyên gia' })

    const readingChip = screen.getByRole('button', { name: 'Reading' })
    await user.click(readingChip)

    expect(screen.getByText(/Không tìm thấy chuyên gia phù hợp/i)).toBeInTheDocument()
    const resetBtn = screen.getByRole('button', { name: /Xóa bộ lọc/i })
    await user.click(resetBtn)

    expect(readingChip).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Tất cả' })).toHaveAttribute('aria-pressed', 'true')
    const listAfterReset = screen.getByRole('list', { name: 'Danh sách chuyên gia' })
    expect(within(listAfterReset).getAllByRole('listitem')).toHaveLength(2)
  })
})
