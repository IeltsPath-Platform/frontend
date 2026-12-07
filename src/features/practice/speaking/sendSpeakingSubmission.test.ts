import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RecordingMissingError, RecordingTooLongError, maxSecondsFor, sendSpeakingSubmission } from './sendSpeakingSubmission'
import type { RecordingToSend } from './sendSpeakingSubmission'
import type { SpeakingSubmission, SpeakingSubmissionRecording } from './speakingPracticeApi'

const api = vi.hoisted(() => ({
  createSpeakingSubmission: vi.fn(),
  createLessonSpeakingSubmission: vi.fn(),
  uploadSpeakingRecording: vi.fn(),
  completeSpeakingSubmission: vi.fn(),
  sendSpeakingToExaminer: vi.fn(),
}))
const wav = vi.hoisted(() => ({ toWav16kMono: vi.fn() }))

vi.mock('./speakingPracticeApi', () => api)
vi.mock('./wavEncoder', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./wavEncoder')>()),
  toWav16kMono: wav.toWav16kMono,
}))

const FIVE_MB = 5 * 1024 * 1024

const recording = (questionVersionId: string, seconds = 10): RecordingToSend => ({
  questionVersionId, label: `Câu ${questionVersionId}`,
  recording: { blob: new Blob([questionVersionId]), durationSeconds: seconds, silent: false, inputName: 'mic' },
})

const slot = (questionVersionId: string, uploaded = false): SpeakingSubmissionRecording => ({
  questionVersionId, sectionId: 's', partNo: 1, questionNo: 1, uploaded, durationMs: null,
})

const submission = (...recordings: SpeakingSubmissionRecording[]): SpeakingSubmission => ({
  id: 'sub-1', packageVersionId: 'pv', scope: 'FULL', status: 'UPLOADING', pointCost: 5, failureCode: null,
  createdAt: '2026-11-04T05:00:00Z', recordings,
})

const send = (recordings: RecordingToSend[], onProgress?: (p: { done: number; total: number }) => void) =>
  sendSpeakingSubmission({ requestId: 'req-1', packageVersionId: 'pv', partSectionIds: ['s'], recordings, maxRecordingBytes: FIVE_MB, onProgress })

describe('sendSpeakingSubmission', () => {
  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset())
    wav.toWav16kMono.mockReset()
    wav.toWav16kMono.mockImplementation(async (blob: Blob) => new Blob([`wav:${await blob.text?.()}`], { type: 'audio/wav' }))
    api.completeSpeakingSubmission.mockResolvedValue({ ...submission(), status: 'QUEUED' })
    api.uploadSpeakingRecording.mockImplementation(async () => submission())
  })

  it('for a teacher opens an examiner submission and ends by handing it to the chosen examiner, not by completing it', async () => {
    api.createSpeakingSubmission.mockResolvedValue(submission(slot('a')))
    api.sendSpeakingToExaminer.mockResolvedValue({ ...submission(), status: 'AWAITING_EXAMINER' })

    const result = await sendSpeakingSubmission({
      requestId: 'req-1', packageVersionId: 'pv', partSectionIds: ['s'], recordings: [recording('a')], maxRecordingBytes: FIVE_MB,
      gradingMode: 'EXAMINER', examinerId: 'examiner-1',
    })

    expect(api.createSpeakingSubmission).toHaveBeenCalledWith({
      requestId: 'req-1', packageVersionId: 'pv', partSectionIds: ['s'], consent: true, gradingMode: 'EXAMINER',
    })
    expect(api.sendSpeakingToExaminer).toHaveBeenCalledWith('sub-1', 'examiner-1')
    expect(api.completeSpeakingSubmission).not.toHaveBeenCalled()
    expect(result.status).toBe('AWAITING_EXAMINER')
  })

  it('sends again to another examiner without storing the recordings a second time', async () => {
    api.createSpeakingSubmission.mockResolvedValue(submission(slot('a', true)))
    api.sendSpeakingToExaminer.mockResolvedValue({ ...submission(), status: 'AWAITING_EXAMINER' })

    await sendSpeakingSubmission({
      requestId: 'req-1', packageVersionId: 'pv', partSectionIds: ['s'], recordings: [recording('a')], maxRecordingBytes: FIVE_MB,
      gradingMode: 'EXAMINER', examinerId: 'examiner-2',
    })

    expect(api.uploadSpeakingRecording).not.toHaveBeenCalled()
    expect(api.sendSpeakingToExaminer).toHaveBeenCalledWith('sub-1', 'examiner-2')
  })

  it('for a lesson practice attempt opens the answer on the attempt, as an examiner submission when a teacher grades it', async () => {
    api.createLessonSpeakingSubmission.mockResolvedValue(submission(slot('a')))
    api.sendSpeakingToExaminer.mockResolvedValue({ ...submission(), status: 'AWAITING_EXAMINER' })

    await sendSpeakingSubmission({
      requestId: 'req-1', attemptId: 'attempt-1', recordings: [recording('a')], maxRecordingBytes: FIVE_MB,
      gradingMode: 'EXAMINER', examinerId: 'examiner-1',
    })

    expect(api.createLessonSpeakingSubmission).toHaveBeenCalledWith('attempt-1', { requestId: 'req-1', consent: true, gradingMode: 'EXAMINER' })
    expect(api.createSpeakingSubmission).not.toHaveBeenCalled()
    expect(api.sendSpeakingToExaminer).toHaveBeenCalledWith('sub-1', 'examiner-1')
    expect(api.completeSpeakingSubmission).not.toHaveBeenCalled()
  })

  it('for a lesson practice attempt graded by the AI sends no grading mode and completes it', async () => {
    api.createLessonSpeakingSubmission.mockResolvedValue(submission(slot('a')))

    await sendSpeakingSubmission({
      requestId: 'req-1', attemptId: 'attempt-1', recordings: [recording('a')], maxRecordingBytes: FIVE_MB, gradingMode: 'AI',
    })

    expect(api.createLessonSpeakingSubmission).toHaveBeenCalledWith('attempt-1', { requestId: 'req-1', consent: true })
    expect(api.completeSpeakingSubmission).toHaveBeenCalledWith('sub-1')
  })

  it('does not hand an examiner submission over when no examiner was chosen', async () => {
    api.createSpeakingSubmission.mockResolvedValue(submission(slot('a', true)))

    await expect(sendSpeakingSubmission({
      requestId: 'req-1', packageVersionId: 'pv', partSectionIds: ['s'], recordings: [recording('a')], maxRecordingBytes: FIVE_MB,
      gradingMode: 'EXAMINER',
    })).rejects.toThrow('Vui lòng chọn giáo viên')
    expect(api.sendSpeakingToExaminer).not.toHaveBeenCalled()
  })

  it('opens the submission, stores each answer as WAV in order, then completes it', async () => {
    api.createSpeakingSubmission.mockResolvedValue(submission(slot('a'), slot('b')))
    const order: string[] = []
    api.uploadSpeakingRecording.mockImplementation(async (_id: string, question: string) => { order.push(question); return submission() })
    const progress: Array<[number, number]> = []

    const result = await send([recording('b'), recording('a')], (p) => progress.push([p.done, p.total]))

    expect(api.createSpeakingSubmission).toHaveBeenCalledWith({ requestId: 'req-1', packageVersionId: 'pv', partSectionIds: ['s'], consent: true })
    expect(order).toEqual(['a', 'b'])
    expect(api.uploadSpeakingRecording.mock.calls[0][0]).toBe('sub-1')
    expect((api.uploadSpeakingRecording.mock.calls[0][2] as Blob).type).toBe('audio/wav')
    expect(api.uploadSpeakingRecording.mock.calls[0][3]).toBe(10_000)
    expect(api.completeSpeakingSubmission).toHaveBeenCalledWith('sub-1')
    expect(result.status).toBe('QUEUED')
    expect(progress).toEqual([[0, 2], [1, 2], [2, 2]])
  })

  it('skips what the server already has, so sending again after a failure continues', async () => {
    api.createSpeakingSubmission.mockResolvedValue(submission(slot('a', true), slot('b')))

    await send([recording('a'), recording('b')])

    expect(api.uploadSpeakingRecording).toHaveBeenCalledTimes(1)
    expect(api.uploadSpeakingRecording.mock.calls[0][1]).toBe('b')
    expect(api.completeSpeakingSubmission).toHaveBeenCalled()
  })

  it('stores nothing and does not complete when the points are short', async () => {
    api.createSpeakingSubmission.mockRejectedValue(new Error('402'))

    await expect(send([recording('a')])).rejects.toThrow('402')

    expect(api.uploadSpeakingRecording).not.toHaveBeenCalled()
    expect(api.completeSpeakingSubmission).not.toHaveBeenCalled()
  })

  it('refuses an answer too long to store before it opens anything', async () => {
    await expect(send([recording('a', 10), recording('b', 200)])).rejects.toBeInstanceOf(RecordingTooLongError)

    expect(api.createSpeakingSubmission).not.toHaveBeenCalled()
  })

  it('also checks the size of the file that was actually written', async () => {
    api.createSpeakingSubmission.mockResolvedValue(submission(slot('a')))
    wav.toWav16kMono.mockResolvedValue({ size: FIVE_MB + 1, type: 'audio/wav' } as Blob)

    await expect(send([recording('a', 10)])).rejects.toBeInstanceOf(RecordingTooLongError)

    expect(api.uploadSpeakingRecording).not.toHaveBeenCalled()
  })

  it('does not complete when a recording cannot be stored', async () => {
    api.createSpeakingSubmission.mockResolvedValue(submission(slot('a'), slot('b')))
    api.uploadSpeakingRecording.mockRejectedValueOnce(new Error('offline'))

    await expect(send([recording('a'), recording('b')])).rejects.toThrow('offline')

    expect(api.completeSpeakingSubmission).not.toHaveBeenCalled()
  })

  it('reports a question the server expects but the browser no longer has', async () => {
    api.createSpeakingSubmission.mockResolvedValue(submission(slot('a'), slot('missing')))

    await expect(send([recording('a')])).rejects.toBeInstanceOf(RecordingMissingError)

    expect(api.completeSpeakingSubmission).not.toHaveBeenCalled()
  })
})

describe('maxSecondsFor', () => {
  it('is about two and a half minutes for five megabytes', () => {
    expect(maxSecondsFor(FIVE_MB)).toBe(163)
  })
})
