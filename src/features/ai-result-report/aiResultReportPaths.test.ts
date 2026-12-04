import { describe, expect, it } from 'vitest'
import { AI_RESULT_SUBJECT_KIND_LABEL, AI_RESULT_SUBJECT_LABEL, AI_RESULT_SUBJECT_TYPES } from './aiResultReportApi'
import { resultPathOf } from './aiResultReportPaths'

describe('resultPathOf', () => {
  it('opens each kind of reported result on its own page', () => {
    expect(resultPathOf({ subjectType: 'WRITING_SUBMISSION', subjectId: 'w1' })).toBe('/practice/writing/submissions/w1/result')
    expect(resultPathOf({ subjectType: 'SPEAKING_SUBMISSION', subjectId: 's1' })).toBe('/practice/speaking/submissions/s1/result')
    expect(resultPathOf({ subjectType: 'ASSESSMENT_ESSAY', subjectId: 'i1', attemptId: 'a1' })).toBe('/learn/results/a1')
    expect(resultPathOf({ subjectType: 'ASSESSMENT_ESSAY', subjectId: 'i1' })).toBeNull()
  })

  it('opens the Speaking of a placement test on the placement result of its attempt', () => {
    expect(resultPathOf({ subjectType: 'PLACEMENT_SPEAKING', subjectId: 'a 1' })).toBe('/placement/results/a%201')
  })

  it('has no page for an unknown kind', () => {
    expect(resultPathOf({ subjectType: 'SOMETHING_ELSE', subjectId: 'x' })).toBeNull()
  })
})

describe('report subject labels', () => {
  it('names every kind of reported result', () => {
    for (const type of AI_RESULT_SUBJECT_TYPES) {
      expect(AI_RESULT_SUBJECT_KIND_LABEL[type]).toBeTruthy()
      expect(AI_RESULT_SUBJECT_LABEL[type]).toBeTruthy()
    }
    expect(AI_RESULT_SUBJECT_TYPES).toContain('PLACEMENT_SPEAKING')
  })
})
