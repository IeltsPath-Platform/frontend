import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SectionRunnerProps } from './PlacementExamShell'
import { WritingSectionRunner } from './WritingSectionRunner'

const learning = vi.hoisted(() => ({ submitLearnerSubmission: vi.fn() }))
vi.mock('../api', () => ({ learningApi: learning, toApiError: (reason: unknown) => reason }))
vi.mock('../lib/reviewGate', () => ({ reportApiError: vi.fn() }))

const item = { id: 'item-1', sortOrder: 0, question: { number: 1, prompt: 'Describe your town.' } }
const draft = (text: string) => JSON.stringify({ parts: [text, '', '', ''] })

function props(text: string, saveAnswer: SectionRunnerProps['saveAnswer']) {
  return {
    attemptId: 'attempt-1',
    group: {
      id: 'section-1', skill: 'WRITING',
      sections: [{ id: 'section-1', sortOrder: 0, partNo: 1,
        snapshot: { skill: 'WRITING', title: 'Writing', instructions: null }, items: [item], startedAt: null, completedAt: null }],
    },
    answers: { 'item-1': draft(text) }, saveStates: {}, setAnswer: vi.fn(), saveAnswer,
    onOpenPart: vi.fn(), onExit: vi.fn(), onComplete: vi.fn(),
  } as unknown as SectionRunnerProps
}

describe('WritingSectionRunner autosave', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('saves the draft once the learner pauses, without leaving the box', () => {
    const save = vi.fn().mockResolvedValue(true)
    const view = render(<WritingSectionRunner {...props('My town', save)} />)

    act(() => { vi.advanceTimersByTime(2000) })
    view.rerender(<WritingSectionRunner {...props('My town is small', save)} />)
    act(() => { vi.advanceTimersByTime(2000) })
    expect(save).not.toHaveBeenCalled()

    act(() => { vi.advanceTimersByTime(1000) })
    expect(save.mock.calls).toEqual([['item-1', draft('My town is small')]])
  })
})

describe('WritingSectionRunner when the exam time is up', () => {
  it('sends the essay and hands the skill in without asking, once', async () => {
    learning.submitLearnerSubmission.mockResolvedValue(undefined)
    const save = vi.fn().mockResolvedValue(true)
    const onComplete = vi.fn().mockResolvedValue(undefined)
    const base = props('My town is small', save)
    const view = render(<WritingSectionRunner {...base} onComplete={onComplete} />)
    expect(onComplete).not.toHaveBeenCalled()

    view.rerender(<WritingSectionRunner {...base} onComplete={onComplete} timeUp />)
    await vi.waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1))
    expect(learning.submitLearnerSubmission).toHaveBeenCalledWith(
      expect.objectContaining({ attemptItemId: 'item-1', skill: 'WRITING', textPayload: 'My town is small' }))
    // Later renders while handing in do not send it a second time.
    view.rerender(<WritingSectionRunner {...base} onComplete={onComplete} timeUp />)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })
})

describe('WritingSectionRunner Task 1', () => {
  it('shows the chart that came with the question', () => {
    const base = props('', vi.fn())
    const question = { number: 1, prompt: 'The chart shows sales.', images: [{ url: 'https://media.example/chart.webp', altText: 'Sales chart' }] }
    base.group.sections[0].items = [{ ...item, question }] as unknown as typeof base.group.sections[0]['items']
    const view = render(<WritingSectionRunner {...base} />)

    expect(view.getByRole('img', { name: 'Sales chart' })).toHaveAttribute('src', 'https://media.example/chart.webp')
  })
})
