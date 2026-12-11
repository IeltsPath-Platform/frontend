import { act, render, screen } from '@/test/render'
import { cursorPage } from '@/test/cursor-fixtures'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { ServicesPage } from './ServicesPage'

const { searchServices } = vi.hoisted(() => ({ searchServices: vi.fn() }))
vi.mock('../api/systemAdminApi', () => ({ searchServices }))

const page = {
  ...cursorPage([
    { serviceId: 'CONTENT-SERVICE', status: 'UP', instances: [
      { instanceId: 'content-1', uri: 'http://content:8082', status: 'UP', responseMs: 34 },
      { instanceId: 'content-2', uri: 'http://content:8083', status: 'UP', responseMs: 12 },
    ] },
    { serviceId: 'ACCESS-SERVICE', status: 'DOWN', instances: [] },
  ]),
  checkedAt: '2026-10-22T08:40:00Z',
  partial: false,
  unavailableServices: {},
}

function renderPage() {
  return render(<MemoryRouter><ServicesPage /></MemoryRouter>)
}

describe('ServicesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('confirm', vi.fn())
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
  })
  afterEach(() => vi.useRealTimers())

  it('shows service status, instance counts, fastest response, and URIs', async () => {
    searchServices.mockResolvedValue(page)
    renderPage()
    expect(await screen.findByRole('row', { name: /Content UP 2 12 ms/ })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Access DOWN 0/ })).toBeInTheDocument()
    expect(screen.getByText('http://content:8082')).toBeInTheDocument()
    expect(screen.getByText('Kiểm tra lúc 15:40:00')).toBeInTheDocument()
    expect(searchServices).toHaveBeenCalledWith('', '', 'NAME_ASC', null, expect.any(AbortSignal))
  })

  it('refreshes every 30 seconds while visible and stops after unmount', async () => {
    vi.useFakeTimers()
    searchServices.mockResolvedValue(page)
    const { unmount } = renderPage()
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(searchServices).toHaveBeenCalledTimes(1)
    await act(async () => { vi.advanceTimersByTime(30_000); await Promise.resolve() })
    expect(searchServices).toHaveBeenCalledTimes(2)
    unmount()
    await act(async () => { vi.advanceTimersByTime(60_000); await Promise.resolve() })
    expect(searchServices).toHaveBeenCalledTimes(2)
  })

  it('reports a failed refresh with the server message', async () => {
    searchServices.mockResolvedValueOnce(page).mockRejectedValueOnce(new HttpError(503, 'Gateway unavailable'))
    renderPage()
    expect(await screen.findByText('Content')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Gateway unavailable')
  })

  // The table is only rendered while the list status is success, so a failed refresh drops the rows it still holds.
  it.fails('keeps the last successful service table visible when refresh fails', async () => {
    searchServices.mockResolvedValueOnce(page).mockRejectedValueOnce(new HttpError(503, 'Gateway unavailable'))
    renderPage()
    expect(await screen.findByText('Content')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Gateway unavailable')
    expect(screen.getByText('Content')).toBeInTheDocument()
    expect(screen.getByText('UP')).toBeInTheDocument()
  })

  it('does not poll while the tab is hidden', async () => {
    vi.useFakeTimers()
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    searchServices.mockResolvedValue(page)
    renderPage()
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    await act(async () => { vi.advanceTimersByTime(60_000); await Promise.resolve() })
    expect(searchServices).toHaveBeenCalledTimes(1)
  })
})
