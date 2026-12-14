import { describe, expect, it } from 'vitest'
import type { QuestionVersion } from '../types'
import { buildVersionRequest, formStateFromVersion } from './versionForm'

const version = {
  id: 'v1', versionNumber: 1, status: 'PUBLISHED', stem: 'I usually ______ television.',
  options: ['watch', 'look', 'see'].map((content, index) => ({ optionKey: 'ABC'[index]!, content, sortOrder: index + 1 })),
  answerSpecJson: JSON.stringify({ type: 'CHOICE', correct: 'A', distractors: { B: 'COLLOCATION', C: 'WORD_CHOICE' } }),
} as unknown as QuestionVersion

function savedSpec(form: ReturnType<typeof formStateFromVersion>) {
  const built = buildVersionRequest('MULTIPLE_CHOICE', form)
  if (!built.ok) throw new Error(built.problems.join())
  return JSON.parse(built.body.answerSpecJson!) as Record<string, unknown>
}

describe('error codes of wrong options', () => {
  it('are carried into the next version of the question', () => {
    expect(savedSpec(formStateFromVersion('MULTIPLE_CHOICE', version, 2)).distractors).toEqual({ B: 'COLLOCATION', C: 'WORD_CHOICE' })
  })

  it('are never written for the option marked correct', () => {
    expect(savedSpec({ ...formStateFromVersion('MULTIPLE_CHOICE', version, 2), correctKey: 'B' }).distractors).toEqual({ C: 'WORD_CHOICE' })
  })
})
