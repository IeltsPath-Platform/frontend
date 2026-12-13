import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { learningApi } from '../api'
import { useAttemptAnswers } from './useAttemptAnswers'

const saved = [{ attemptItemId: 'item-1', payload: JSON.stringify({ answer: 'library' }), revision: 3 }]

function setup() {
  const save = vi.fn(async (_attemptId: string, _itemId: string, _answer: string, expectedRevision: number) => ({
    revision: expectedRevision + 1,
  }))
  const hook = renderHook(() => useAttemptAnswers('attempt-1', saved as never, save))
  const saveAnswer = (itemId: string, value: string) => act(async () => { await hook.result.current.saveAnswer(itemId, value) })
  return { save, saveAnswer }
}

describe('useAttemptAnswers', () => {
  it('tells the server when a saved answer is erased, once', async () => {
    const { save, saveAnswer } = setup()

    await saveAnswer('item-1', '  ')
    await saveAnswer('item-1', '')

    expect(save.mock.calls).toEqual([['attempt-1', 'item-1', '', 3]])
  })

  it('sends nothing for a question never answered or an unchanged answer', async () => {
    const { save, saveAnswer } = setup()

    await saveAnswer('item-2', '')
    await saveAnswer('item-1', 'library')

    expect(save).not.toHaveBeenCalled()
  })

  it('sends the answer again on top of a revision saved elsewhere', async () => {
    const list = vi.spyOn(learningApi, 'listAttemptResponses').mockResolvedValue([{ attemptItemId: 'item-1', revision: 5 }] as never)
    const { save, saveAnswer } = setup()
    save.mockRejectedValueOnce(new HttpError(409, 'conflict'))

    await saveAnswer('item-1', 'museum')

    expect(save.mock.calls.map((call) => call[3])).toEqual([3, 5])
    list.mockRestore()
  })
})
