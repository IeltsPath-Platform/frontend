import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ExamClockContext } from './examClock'
import type { SectionRunnerProps } from './PlacementExamShell'
import { SpeakingSectionRunner } from './SpeakingSectionRunner'
import { readSpeakingTakes } from './speakingTakes'

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  submit: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  reset: vi.fn(),
  onStopped: null as ((length: number, recording: Blob) => void) | null,
  recorderState: 'idle' as 'idle' | 'recording' | 'recorded',
}))

vi.mock('./useMicRecorder', () => ({
  useMicRecorder: () => ({
    state: mocks.recorderState,
    seconds: 0,
    audioUrl: null,
    start: mocks.start,
    stop: mocks.stop,
    reset: mocks.reset,
  }),
}))

vi.mock('./speakingRecordingApi', () => ({ uploadSpeakingRecording: mocks.upload }))
vi.mock('../api', () => ({
  learningApi: { submitLearnerSubmission: mocks.submit },
  toApiError: (reason: unknown) => ({ message: reason instanceof Error ? reason.message : 'Failed' }),
}))
vi.mock('../lib/reviewGate', () => ({ reportApiError: vi.fn() }))

const recording = new Blob(['audio'], { type: 'audio/webm' })
const item = { id: 'item-1', sortOrder: 0, question: { number: 1, prompt: 'Tell me about your home.' } }
const props = {
  attemptId: 'attempt-1',
  group: {
    id: 'section-1', skill: 'SPEAKING',
    sections: [{ id: 'section-1', sortOrder: 0, partNo: 1,
      snapshot: { skill: 'SPEAKING', title: 'Part 1', instructions: null }, items: [item], startedAt: null, completedAt: null }],
  },
  answers: { 'item-1': '{"spokenSeconds":3}' }, saveStates: {}, setAnswer: vi.fn(), saveAnswer: vi.fn().mockResolvedValue(true),
  onOpenPart: vi.fn(), onExit: vi.fn(), onComplete: vi.fn().mockResolvedValue(undefined),
} as unknown as SectionRunnerProps

describe('SpeakingSectionRunner', () => {
  it('explains examiner access before recording the first answer', () => {
    render(<SpeakingSectionRunner {...props} />)
    expect(screen.getByText('Nếu hệ thống không chấm tự động được, giáo viên IELTSPath sẽ nghe bản ghi của bạn để chấm.')).toBeInTheDocument()
    expect(mocks.start).not.toHaveBeenCalled()
  })

  beforeEach(() => {
    // Every take is uploaded as soon as it is recorded; a test that needs a failure overrides this.
    mocks.upload.mockReset().mockResolvedValue({ mediaReference: 'speaking/user/take.webm', contentType: 'audio/webm', sizeBytes: 5 })
    mocks.submit.mockReset().mockResolvedValue({ id: 'submission-1' })
    mocks.start.mockReset().mockImplementation(async (_seconds: number, onStopped: typeof mocks.onStopped) => {
      mocks.recorderState = 'recording'
      mocks.onStopped = onStopped
      return true
    })
    mocks.stop.mockReset().mockImplementation(() => {
      mocks.recorderState = 'recorded'
      mocks.onStopped?.(3, recording)
    })
    mocks.reset.mockReset()
    mocks.onStopped = null
    vi.mocked(props.onComplete).mockClear()
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:take') })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  })

  afterEach(() => { vi.restoreAllMocks() })

  it('keeps the take after upload failure and submits the returned storage reference on retry', async () => {
    // The first failure is the upload right after recording, the second the retry at the first hand-in.
    mocks.upload.mockRejectedValueOnce(new Error('network')).mockRejectedValueOnce(new Error('network')).mockResolvedValue({
      mediaReference: 'speaking/user/recording.webm', contentType: 'audio/webm', sizeBytes: 5,
    })
    render(<SpeakingSectionRunner {...props} />)

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))
    await new Promise((resolve) => window.setTimeout(resolve, 3100))
    await waitFor(() => expect(mocks.start).toHaveBeenCalled())
    act(() => { mocks.stop() })
    await screen.findByRole('heading', { name: 'Nghe lại bài nói của bạn' })

    fireEvent.click(screen.getByRole('button', { name: 'Nộp phần Speaking' }))
    await screen.findByRole('alert')
    expect(mocks.submit).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Nộp phần Speaking' }))
    await waitFor(() => expect(mocks.submit).toHaveBeenCalledWith(expect.objectContaining({
      audioReference: 'speaking/user/recording.webm', skill: 'SPEAKING',
    })))
    expect(mocks.upload).toHaveBeenCalledTimes(3)
    expect(props.onComplete).toHaveBeenCalledTimes(1)
    expect(readSpeakingTakes('attempt-1')).toEqual({ 'item-1': 'submission-1' })
  }, 10000)

  it('in a mock exam sends each take as soon as it is recorded, so the time-up hand-in only submits', async () => {
    mocks.upload.mockResolvedValue({ mediaReference: 'speaking/user/early.webm', contentType: 'audio/webm', sizeBytes: 5 })
    const view = render(
      <ExamClockContext.Provider value={{ title: 'Thi thử IELTS', remainingSeconds: 600 }}>
        <SpeakingSectionRunner {...props} />
      </ExamClockContext.Provider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))
    await new Promise((resolve) => window.setTimeout(resolve, 3100))
    await waitFor(() => expect(mocks.start).toHaveBeenCalled())
    act(() => { mocks.stop() })
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledTimes(1))
    expect(mocks.submit).not.toHaveBeenCalled()

    view.rerender(
      <ExamClockContext.Provider value={{ title: 'Thi thử IELTS', remainingSeconds: 0 }}>
        <SpeakingSectionRunner {...props} timeUp />
      </ExamClockContext.Provider>,
    )
    await waitFor(() => expect(props.onComplete).toHaveBeenCalledTimes(1))
    expect(mocks.upload).toHaveBeenCalledTimes(1)
    expect(mocks.submit).toHaveBeenCalledWith(expect.objectContaining({ audioReference: 'speaking/user/early.webm' }))
  }, 10000)

  it('opens each part on its own, gives the long turn a minute and records for as long as the question allows', async () => {
    vi.useFakeTimers()
    mocks.recorderState = 'idle'
    const part = (id: string, partNo: number, seconds: number, instructions: string) => ({
      id, sortOrder: partNo, partNo, startedAt: null, completedAt: null,
      snapshot: { skill: 'SPEAKING', title: `Part ${partNo}`, instructions, partNo },
      items: [{ id: `item-${partNo}`, sortOrder: 1, answerSeconds: seconds,
        question: { number: partNo, prompt: `Question of part ${partNo}` } }],
    })
    render(<SpeakingSectionRunner {...({
      ...props,
      answers: {},
      group: { id: 's', skill: 'SPEAKING', sections: [
        part('p1', 1, 45, 'Answer in a few sentences.'),
        part('p2', 2, 120, 'You have one minute to prepare, then speak.'),
      ] },
    } as unknown as SectionRunnerProps)} />)
    const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
    const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

    click('Tiếp tục')
    click('Bỏ qua')
    click('Bắt đầu')
    await wait(3000)
    expect(mocks.start).toHaveBeenLastCalledWith(45, expect.any(Function))

    act(() => { mocks.stop() })
    expect(screen.getByRole('heading', { name: 'Part 2' })).toBeInTheDocument()
    click('Bắt đầu')
    await wait(59_000)
    expect(screen.getByRole('timer')).toHaveTextContent('Còn 00:01')
    expect(mocks.start).toHaveBeenCalledTimes(1)

    mocks.recorderState = 'idle'
    await wait(1000)
    await wait(3000)
    expect(mocks.start).toHaveBeenLastCalledWith(120, expect.any(Function))
    vi.useRealTimers()
  })
})
