import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { cursorPage } from '@/test/cursor-fixtures'
import type { BatchDto, CountsDto, KeyDto, Product } from './data/types'
import { PointManagementRoutes } from './routes'

const { session, api } = vi.hoisted(() => ({
  session: vi.fn(),
  api: {
    searchProducts: vi.fn(),
    search: {
      counts: vi.fn(),
      batches: vi.fn(),
      keys: vi.fn(),
      salesByIds: vi.fn(),
      sales: vi.fn(),
      issued: vi.fn(),
      learners: vi.fn(),
    },
    manager: {
      batch: vi.fn(),
      createBatch: vi.fn(),
      allocate: vi.fn(),
      revokeUnused: vi.fn(),
      reassign: vi.fn(),
      withdraw: vi.fn(),
      revoke: vi.fn(),
      reveal: vi.fn(),
      issueDirect: vi.fn(),
      exportBatch: vi.fn(),
      adjustPoints: vi.fn(),
    },
    sale: {
      issue: vi.fn(),
      reveal: vi.fn(),
    },
  },
}))

vi.mock('@/features/auth/authSession', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/authSession')>()),
  useAuthSession: session,
  logoutSession: vi.fn(),
}))

vi.mock('./api/pointApi', () => ({
  searchProducts: api.searchProducts,
  pointSearch: api.search,
  managerApi: api.manager,
  saleApi: api.sale,
}))

const pointsProduct: Product = { id: 'p-100', name: 'Gói 100 AI Points', kind: 'POINTS', points: 100 }

function signedIn(roles: string[]) {
  session.mockReturnValue({ isLoggedIn: true, hydrated: true, roles, userName: 'Tester', points: 0, tier: 'FREE' })
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<PointManagementRoutes />} path="/point-management/*" />
        <Route element={<p>Trang đăng nhập</p>} path="/login" />
        <Route element={<p>Trang học viên</p>} path="/overview" />
      </Routes>
    </MemoryRouter>,
  )
}

function batch(overrides: Partial<BatchDto> = {}): BatchDto {
  return {
    code: 'B-2611-001',
    label: 'Đợt 11/2026',
    productId: pointsProduct.id,
    productName: pointsProduct.name,
    quantity: 10,
    expiresOn: '2027-01-31',
    createdAt: '2026-11-20T03:00:00Z',
    byState: { READY: 6, ISSUED: 2, ACTIVATED: 2, REVOKED: 0, EXPIRED: 0 },
    pool: 4,
    ...overrides,
  }
}

function key(overrides: Partial<KeyDto> = {}): KeyDto {
  return {
    id: 'k-1',
    batchCode: 'B-2611-001',
    seq: 1,
    productId: pointsProduct.id,
    productName: pointsProduct.name,
    maskedCode: 'IP-****-****-ABCD',
    state: 'READY',
    saleId: null,
    issuedAt: null,
    activatedAt: null,
    revokedAt: null,
    expiresAt: null,
    note: null,
    codeStored: true,
    ...overrides,
  }
}

const stockRow: CountsDto = { key: pointsProduct.id, label: pointsProduct.name, byState: { READY: 2, ISSUED: 0, ACTIVATED: 0, REVOKED: 0, EXPIRED: 0 } }

beforeEach(() => {
  vi.clearAllMocks()
  api.searchProducts.mockResolvedValue(cursorPage([pointsProduct]))
  api.search.counts.mockImplementation((scope: string, group: string) => Promise.resolve(cursorPage(scope === 'sale' && group === 'products' ? [stockRow] : [])))
  api.search.batches.mockResolvedValue(cursorPage([]))
  api.search.keys.mockResolvedValue(cursorPage([]))
  api.search.salesByIds.mockResolvedValue([])
  api.search.sales.mockResolvedValue(cursorPage([]))
  api.search.issued.mockResolvedValue(cursorPage([]))
  api.search.learners.mockResolvedValue(cursorPage([]))
})

describe('who may open which area', () => {
  it('tells a sale who opens the manager area that the page is not theirs', async () => {
    signedIn(['SALES_STAFF'])
    renderAt('/point-management/sale-manager/overview')

    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn không có quyền truy cập trang này.')
    expect(screen.queryByRole('heading', { name: 'Tổng quan kho key' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Phát hành key' })).not.toBeInTheDocument()
  })

  it('shows the manager overview to the staff manager', async () => {
    signedIn(['STAFF_MANAGER'])
    renderAt('/point-management/sale-manager/overview')

    expect(await screen.findByRole('heading', { name: 'Tổng quan kho key' })).toBeInTheDocument()
  })

  it('tells a learner who opens either area that the page is not theirs', async () => {
    signedIn(['CUSTOMER'])
    renderAt('/point-management/sale/issue')

    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn không có quyền truy cập trang này.')
  })

  it('sends a user who opens the bare address to the page their role starts on', async () => {
    signedIn(['CUSTOMER'])
    renderAt('/point-management/unknown')

    expect(await screen.findByText('Trang học viên')).toBeInTheDocument()
  })
})

describe('sale issuing keys', () => {
  it('issues one key per press and shows its full code once', async () => {
    signedIn(['SALES_STAFF'])
    api.sale.issue.mockResolvedValue({ keyId: 'k-9', code: 'IP-ABCD-2345-WXYZ', batchCode: 'B-2611-001', key: key({ id: 'k-9' }) })
    renderAt('/point-management/sale/issue')

    await userEvent.click(await screen.findByRole('button', { name: 'Phát hành key' }))
    await agree('Phát hành')

    expect(await screen.findByText('IP-ABCD-2345-WXYZ')).toBeInTheDocument()
    expect(api.sale.issue).toHaveBeenCalledTimes(1)
    expect(api.sale.issue.mock.calls[0][0]).toBe(pointsProduct.id)
  })

  it('a second press while the first is waiting sends nothing new', async () => {
    signedIn(['SALES_STAFF'])
    let answer: (value: unknown) => void = () => {}
    api.sale.issue.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    renderAt('/point-management/sale/issue')

    const button = await screen.findByRole('button', { name: 'Phát hành key' })
    fireEvent.click(button)
    fireEvent.click(button)
    await agree('Phát hành')

    expect(api.sale.issue).toHaveBeenCalledTimes(1)
    answer({ keyId: 'k-1', code: 'IP-AAAA-BBBB-CCCC', batchCode: 'B-2611-001', key: key() })
    await screen.findByText('IP-AAAA-BBBB-CCCC')
  })

  it('a retry after a lost connection reuses the same idempotency key', async () => {
    signedIn(['SALES_STAFF'])
    api.sale.issue
      .mockRejectedValueOnce(new HttpError(0, 'Không kết nối được máy chủ.'))
      .mockResolvedValueOnce({ keyId: 'k-2', code: 'IP-DDDD-EEEE-FFFF', batchCode: 'B-2611-001', key: key({ id: 'k-2' }) })
    renderAt('/point-management/sale/issue')

    const button = await screen.findByRole('button', { name: 'Phát hành key' })
    await userEvent.click(button)
    await agree('Phát hành')
    await screen.findByText('Không kết nối được máy chủ.')
    await userEvent.click(button)
    await agree('Phát hành')
    await screen.findByText('IP-DDDD-EEEE-FFFF')

    expect(api.sale.issue).toHaveBeenCalledTimes(2)
    expect(api.sale.issue.mock.calls[1][1]).toBe(api.sale.issue.mock.calls[0][1])
  })

  it('a refused press (no key left) gets a new key next time', async () => {
    signedIn(['SALES_STAFF'])
    api.sale.issue
      .mockRejectedValueOnce(new HttpError(409, 'Hết key của gói này.'))
      .mockResolvedValueOnce({ keyId: 'k-3', code: 'IP-GGGG-HHHH-JJJJ', batchCode: 'B-2611-001', key: key({ id: 'k-3' }) })
    renderAt('/point-management/sale/issue')

    const button = await screen.findByRole('button', { name: 'Phát hành key' })
    await userEvent.click(button)
    await agree('Phát hành')
    await screen.findByText('Hết key của gói này.')
    await userEvent.click(button)
    await agree('Phát hành')
    await screen.findByText('IP-GGGG-HHHH-JJJJ')

    expect(api.sale.issue.mock.calls[1][1]).not.toBe(api.sale.issue.mock.calls[0][1])
  })
})

describe('manager batch detail', () => {
  it('lists the keys with masked codes and keeps revoke disabled until a key is picked', async () => {
    signedIn(['STAFF_MANAGER'])
    api.manager.batch.mockResolvedValue(batch())
    api.search.keys.mockResolvedValue(cursorPage([key()]))
    renderAt('/point-management/sale-manager/batches/B-2611-001')

    expect(await screen.findByText('IP-****-****-ABCD')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Thu hồi key chưa dùng' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Thu hồi' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('checkbox', { name: 'Chọn key IP-****-****-ABCD' }))
    expect(screen.getByRole('button', { name: 'Thu hồi' })).toBeEnabled()
  })

  it('revokes the unused keys with the note typed in the confirmation', async () => {
    signedIn(['STAFF_MANAGER'])
    api.manager.batch.mockResolvedValue(batch())
    api.search.keys.mockResolvedValue(cursorPage([key()]))
    api.manager.revokeUnused.mockResolvedValue({ changed: 8, skipped: 2 })
    renderAt('/point-management/sale-manager/batches/B-2611-001')

    await userEvent.click(await screen.findByRole('button', { name: 'Thu hồi key chưa dùng' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Ghi chú/ }), 'Đợt bị hủy')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Thu hồi 8 key' }))

    expect(api.manager.revokeUnused).toHaveBeenCalledWith('B-2611-001', 'Đợt bị hủy')
    expect(await screen.findByText(/Đã thu hồi 8 key; bỏ qua 2 key đã kích hoạt, hết hạn hoặc đã thu hồi\./)).toBeInTheDocument()
  })

  it('reveals a full code only when asked, and then shows it', async () => {
    signedIn(['STAFF_MANAGER'])
    api.manager.batch.mockResolvedValue(batch())
    api.search.keys.mockResolvedValue(cursorPage([key()]))
    api.manager.reveal.mockResolvedValue({ code: 'IP-KKKK-LLLL-MMMM' })
    renderAt('/point-management/sale-manager/batches/B-2611-001')

    await chooseAction('Hành động của key IP-****-****-ABCD', 'Xem chi tiết')
    const dialog = await screen.findByRole('dialog')
    expect(api.manager.reveal).not.toHaveBeenCalled()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Hiện mã đầy đủ' }))
    expect(await within(dialog).findByText('IP-KKKK-LLLL-MMMM')).toBeInTheDocument()
    expect(api.manager.reveal).toHaveBeenCalledWith('k-1')
  })
})

describe('manager issuing a key directly', () => {
  it('hands out one key from the shared pool and shows its code', async () => {
    signedIn(['STAFF_MANAGER'])
    api.manager.issueDirect.mockResolvedValue({ keyId: 'k-7', code: 'IP-QQQQ-RRRR-SSSS', batchCode: 'B-2611-001', key: key({ id: 'k-7' }) })
    renderAt('/point-management/sale-manager/issue')

    await userEvent.click(await screen.findByRole('button', { name: 'Phát một key' }))
    await agree('Phát key')

    expect(await screen.findByText('IP-QQQQ-RRRR-SSSS')).toBeInTheDocument()
    expect(api.manager.issueDirect).toHaveBeenCalledTimes(1)
    expect(api.manager.issueDirect.mock.calls[0][0]).toBe(pointsProduct.id)
  })
})

/** Answers the question asked before a key is handed out. */
async function agree(label: 'Phát hành' | 'Phát key') {
  await userEvent.click(await screen.findByRole('button', { name: label }))
}

/** Opens the "..." menu of a row and picks one of its actions. */
async function chooseAction(row: string, action: string) {
  await userEvent.click(await screen.findByRole('button', { name: row }))
  await userEvent.click(await screen.findByRole('menuitem', { name: action }))
}

async function chooseProduct() {
  const form = await screen.findByRole('dialog', { name: 'Đợt key mới' })
  await userEvent.click(within(form).getByRole('button', { name: 'Sản phẩm: Chọn sản phẩm' }))
  await userEvent.click(await within(form).findByRole('button', { name: pointsProduct.name }))
}

describe('creating a batch', () => {
  it('asks for a product under its field before it shows the review', async () => {
    signedIn(['STAFF_MANAGER'])
    renderAt('/point-management/sale-manager/batches?create=1')

    await userEvent.click(await screen.findByRole('button', { name: 'Xem lại & tạo' }))

    expect(await screen.findByText('Chọn sản phẩm.')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Tôi đã kiểm tra/ })).not.toBeInTheDocument()
  })

  it('refuses a quantity above the limit before it sends anything', async () => {
    signedIn(['STAFF_MANAGER'])
    renderAt('/point-management/sale-manager/batches/new')

    await chooseProduct()
    const quantity = await screen.findByRole('textbox', { name: 'Số lượng key' })
    await userEvent.clear(quantity)
    await userEvent.type(quantity, '1001')
    await userEvent.click(screen.getByRole('button', { name: 'Xem lại & tạo' }))

    expect(await screen.findByText('Số lượng key phải từ 1 đến 1.000.')).toBeInTheDocument()
    expect(api.manager.createBatch).not.toHaveBeenCalled()
  })

  it('sends the chosen product, quantity and expiry once confirmed', async () => {
    signedIn(['STAFF_MANAGER'])
    api.manager.createBatch.mockResolvedValue(batch({ code: 'B-2611-002' }))
    api.manager.batch.mockResolvedValue(batch({ code: 'B-2611-002' }))
    renderAt('/point-management/sale-manager/batches/new')

    await chooseProduct()
    await userEvent.click(await screen.findByRole('button', { name: 'Xem lại & tạo' }))
    await userEvent.click(await screen.findByRole('checkbox', { name: /Tôi đã kiểm tra/ }))
    await userEvent.click(screen.getByRole('button', { name: /Tạo 1.000 key/ }))

    await waitFor(() => expect(api.manager.createBatch).toHaveBeenCalledTimes(1))
    const sent = api.manager.createBatch.mock.calls[0][0]
    expect(sent).toMatchObject({ productId: pointsProduct.id, quantity: 1000 })
    expect(sent.expiresOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(await screen.findByRole('button', { name: 'Phân bổ cho sale' })).toBeInTheDocument()
  })
})

describe('the sales manager adjusts points', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    signedIn(['STAFF_MANAGER'])
    api.search.learners.mockResolvedValue(cursorPage([{ id: 'u-1', email: 'hoc@example.com', fullName: 'Học Viên', status: 'ACTIVE' }]))
  })

  it('asks for a reason, then reports the new balance', async () => {
    api.manager.adjustPoints.mockResolvedValue({ id: 'ledger-1', delta: -20, balanceAfter: 80 })
    renderAt('/point-management/sale-manager/points')

    await chooseAction('Hành động của hoc@example.com', 'Điều chỉnh điểm')
    const dialog = await screen.findByRole('dialog', { name: 'Điều chỉnh điểm' })
    await userEvent.type(within(dialog).getByLabelText('Số điểm (âm để trừ)'), '-20')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Điều chỉnh điểm' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Lý do không được để trống.')
    expect(api.manager.adjustPoints).not.toHaveBeenCalled()

    await userEvent.type(within(dialog).getByLabelText('Lý do'), 'Thu hồi điểm tặng nhầm')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Điều chỉnh điểm' }))

    expect(await screen.findByText('Đã trừ 20 điểm của hoc@example.com. Số dư mới: 80.')).toBeInTheDocument()
    expect(api.manager.adjustPoints).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u-1', delta: -20, reason: 'Thu hồi điểm tặng nhầm' }))
    expect(api.manager.adjustPoints.mock.calls[0]![0].idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('shows what the server refused', async () => {
    api.manager.adjustPoints.mockRejectedValue(new HttpError(400, 'Ví chỉ giữ tối đa 1000 point.'))
    renderAt('/point-management/sale-manager/points')

    await chooseAction('Hành động của hoc@example.com', 'Điều chỉnh điểm')
    const dialog = await screen.findByRole('dialog', { name: 'Điều chỉnh điểm' })
    await userEvent.type(within(dialog).getByLabelText('Số điểm (âm để trừ)'), '5000')
    await userEvent.type(within(dialog).getByLabelText('Lý do'), 'Tặng điểm')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Điều chỉnh điểm' }))

    expect(await screen.findByText('Ví chỉ giữ tối đa 1000 point.')).toBeInTheDocument()
  })
})
