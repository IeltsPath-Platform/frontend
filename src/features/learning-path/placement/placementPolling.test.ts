import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/apiError'
import { PLACEMENT_GRADING_WAIT_MS, PLACEMENT_MAX_FAILURES, PLACEMENT_POLL_INTERVAL_MS, PLACEMENT_SLOW_POLL_INTERVAL_MS, waitForPlacementResult } from './placementPolling'

const notYet = new ApiError(404, 'NOT_FOUND', 'Không tìm thấy bài thi đầu vào.')
const offline = new ApiError(0, 'SERVER_ERROR', 'Không kết nối được máy chủ.')

describe('waiting for the placement result', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('still finds a result that takes four minutes', async () => {
    const ready = Date.now() + 4 * 60_000
    const wait = waitForPlacementResult(async () => { if (Date.now() < ready) throw notYet }, () => true)
    await vi.advanceTimersByTimeAsync(4 * 60_000 + PLACEMENT_POLL_INTERVAL_MS)
    await expect(wait).resolves.toEqual({ outcome: 'graded' })
  })

  it('stops asking after the longest wait', async () => {
    const wait = waitForPlacementResult(() => Promise.reject(notYet), () => true)
    await vi.advanceTimersByTimeAsync(PLACEMENT_GRADING_WAIT_MS + PLACEMENT_POLL_INTERVAL_MS)
    await expect(wait).resolves.toEqual({ outcome: 'slow' })
  })

  it('finds a result that comes long after the longest wait, asking rarely', async () => {
    const ready = Date.now() + 20 * 60_000
    const load = vi.fn(async () => { if (Date.now() < ready) throw notYet })
    const wait = waitForPlacementResult(load, () => true, true)
    await vi.advanceTimersByTimeAsync(20 * 60_000 + PLACEMENT_SLOW_POLL_INTERVAL_MS)
    await expect(wait).resolves.toEqual({ outcome: 'graded' })
    expect(load.mock.calls.length).toBeLessThanOrEqual(42)
  })

  it('keeps asking through a short loss of connection', async () => {
    const load = vi.fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(notYet).mockRejectedValueOnce(offline).mockRejectedValueOnce(offline).mockResolvedValue({})
    const wait = waitForPlacementResult(load, () => true)
    await vi.advanceTimersByTimeAsync(4 * PLACEMENT_POLL_INTERVAL_MS)
    await expect(wait).resolves.toEqual({ outcome: 'graded' })
  })

  it('reports a connection that stays lost', async () => {
    const load = vi.fn(() => Promise.reject(offline))
    const wait = waitForPlacementResult(load, () => true)
    await vi.advanceTimersByTimeAsync(PLACEMENT_MAX_FAILURES * PLACEMENT_POLL_INTERVAL_MS)
    await expect(wait).resolves.toEqual({ outcome: 'failed', message: 'Không kết nối được máy chủ.' })
    expect(load).toHaveBeenCalledTimes(PLACEMENT_MAX_FAILURES)
  })

  it('reports a refusal at once', async () => {
    const load = vi.fn(() => Promise.reject(new ApiError(403, 'SERVER_ERROR', 'Bạn không có quyền xem kết quả này.')))
    await expect(waitForPlacementResult(load, () => true)).resolves.toEqual({ outcome: 'failed', message: 'Bạn không có quyền xem kết quả này.' })
    expect(load).toHaveBeenCalledTimes(1)
  })
})
