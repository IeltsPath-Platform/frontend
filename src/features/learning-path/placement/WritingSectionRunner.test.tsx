import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SectionRunnerProps } from './PlacementExamShell'
import { WritingSectionRunner } from './WritingSectionRunner'

vi.mock('../api', () => ({ learningApi: {}, toApiError: (reason: unknown) => reason }))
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
