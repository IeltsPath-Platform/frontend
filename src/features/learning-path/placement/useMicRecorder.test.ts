import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMicRecorder } from './useMicRecorder'

/** A recorder that only records what is asked of it, so the test can see which take was stopped and when. */
class FakeRecorder {
  static made: FakeRecorder[] = []
  state: 'inactive' | 'recording' = 'inactive'
  mimeType = 'audio/webm'
  ondataavailable: ((event: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  constructor() { FakeRecorder.made.push(this) }
  start() { this.state = 'recording' }
  stop() {
    this.state = 'inactive'
    this.onstop?.()
  }
}

const track = () => ({ stop: vi.fn() })

describe('useMicRecorder', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FakeRecorder.made = []
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [track()] })) },
    })
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:take') })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('lets an answer run its full length after the microphone check was started twice', async () => {
    const { result } = renderHook(() => useMicRecorder())

    // Two clicks on "check the microphone" before the browser has handed over the microphone.
    await act(async () => { await Promise.all([result.current.start(20), result.current.start(20)]) })
    act(() => { result.current.reset() })

    const stopped = vi.fn()
    await act(async () => { await result.current.start(45, stopped) })
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })

    expect(stopped).not.toHaveBeenCalled()
    expect(result.current.state).toBe('recording')

    await act(async () => { await vi.advanceTimersByTimeAsync(16_000) })
    expect(stopped).toHaveBeenCalledTimes(1)
    expect(stopped.mock.calls[0][0]).toBe(45)
  })

  it('does not start recording when the take was cancelled while waiting for the microphone', async () => {
    const { result } = renderHook(() => useMicRecorder())

    let pending!: Promise<boolean>
    act(() => { pending = result.current.start(20) })
    // "Skip" pressed while the browser still asks for permission.
    act(() => { result.current.reset() })
    await act(async () => { await pending })

    expect(FakeRecorder.made.every((recorder) => recorder.state === 'inactive')).toBe(true)
    expect(result.current.state).toBe('idle')
  })
})
