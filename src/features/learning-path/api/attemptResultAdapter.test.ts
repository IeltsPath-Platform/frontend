import { describe, expect, it } from 'vitest'
import { mapAttemptResult } from './learningAdapters'

describe('mapAttemptResult', () => {
  it('keeps pending examiner items and never treats the interim percent as a pass', () => {
    const mapped = mapAttemptResult({ id: 'r', attemptId: 'a', score: 1, maxScore: 1, percent: 100, awaitingExaminer: true,
      items: [{ attemptItemId: 'i', questionVersionId: 'q', correct: null, examinerReview: { status: 'PENDING' } }],
    }, 'topic')
    expect(mapped).toMatchObject({ awaitingExaminer: true, passed: false, topicStatus: 'COMPLETED' })
    expect(mapped.items[0]).toMatchObject({ correct: null, examinerReview: { status: 'PENDING' } })
  })
})
