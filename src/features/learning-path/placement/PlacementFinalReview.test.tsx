import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlacementFinalReview } from './PlacementFinalReview'
import type { TestGroup } from './placementGroups'
import { forgetSpeakingTakes, rememberSpeakingTake } from './speakingTakes'

const recordingUrl = vi.hoisted(() => vi.fn())
vi.mock('./speakingRecordingApi', () => ({ getSpeakingRecordingUrl: recordingUrl }))
vi.mock('../api', () => ({ toApiError: (reason: unknown) => reason }))

const group = (skill: string, items: unknown[]) => ({
  id: skill, skill, sections: [{ id: skill, sortOrder: 1, partNo: 1, snapshot: null, items, startedAt: null, completedAt: 'done' }],
})
const item = (id: string, number: number, prompt: string, options: { value: string; label: string }[] | null = null) => ({
  id, sortOrder: number, question: { id, number, prompt, options },
})

const groups = [
  group('READING', [item('r1', 1, 'Pick one.', [{ value: 'B', label: 'The harbour' }]), item('r2', 2, 'Fill ______.')]),
  group('WRITING', [item('w1', 1, 'Describe the chart.')]),
  group('SPEAKING', [item('s1', 1, 'Tell me about your home.'), item('s2', 2, 'Describe a trip.')]),
] as unknown as TestGroup[]

const answers = { r1: 'B', w1: '{"parts":["Sales rose.","Then fell.","",""]}', s1: '{"spokenSeconds":8}' }

function show(onSubmit = vi.fn()) {
  render(<PlacementFinalReview answers={answers} attemptId="attempt-1" error={null} groups={groups} onSubmit={onSubmit} submitting={false} />)
  return onSubmit
}

describe('PlacementFinalReview', () => {
  afterEach(() => { forgetSpeakingTakes('attempt-1'); recordingUrl.mockReset() })

  it('shows what the learner chose, wrote and recorded, and hands in only when asked', async () => {
    rememberSpeakingTake('attempt-1', 's1', 'submission-1')
    recordingUrl.mockResolvedValue('https://storage.test/take.wav')
    const onSubmit = show()

    const skills = [...document.querySelectorAll('details')]
    expect(skills).toHaveLength(3)
    expect(skills.every((skill) => !skill.open)).toBe(true)
    skills.forEach((skill) => { skill.open = true })

    expect(screen.getByText('B. The harbour')).toBeInTheDocument()
    expect(screen.getByText('Chưa trả lời')).toBeInTheDocument()
    expect(screen.getByText(/Sales rose\./)).toHaveTextContent('Then fell.')
    expect(screen.getByText('4 từ')).toBeInTheDocument()
    expect(screen.getByText('Bạn chưa ghi âm câu này.')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Nghe lại câu 1' }))
    await waitFor(() => expect(document.querySelector('audio')).toHaveAttribute('src', 'https://storage.test/take.wav'))
    expect(recordingUrl).toHaveBeenCalledWith('submission-1')

    fireEvent.click(screen.getByRole('button', { name: 'Nộp bài' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('says so when a recording cannot be played from this browser', () => {
    show()

    expect(screen.getByText('Đã ghi âm, nhưng không nghe lại được trên trình duyệt này.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Nghe lại/ })).not.toBeInTheDocument()
  })
})
