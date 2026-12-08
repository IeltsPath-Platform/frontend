import { describe, expect, it } from 'vitest'
import { mapEssayGrade } from './learningAdapters'

describe('mapEssayGrade short writing fields', () => {
  it('maps the checklist, the rewrite, the text and whether the grade counts for mastery', () => {
    const grade = mapEssayGrade({
      submissionId: 's1', status: 'GRADED', passed: true, essayText: 'There are many trees.', rewrite: 'There are many trees.', countsForMastery: false,
      checklist: [
        { code: 'C1', judgment: 'PASS', excerpt: 'There are', reason: 'Đúng cấu trúc.', knowledgePointId: 'kp-1' },
        { code: 'C2', criterion: 'Giữ nguyên nghĩa', judgment: 'NOT_ASSESSED' },
        { code: 'C3', judgment: 'SOMETHING_NEW', fix: 'Thử lại' },
      ],
    })

    expect(grade.overallBand).toBeNull()
    expect(grade.essayText).toBe('There are many trees.')
    expect(grade.rewrite).toBe('There are many trees.')
    expect(grade.countsForMastery).toBe(false)
    expect(grade.checklist).toEqual([
      { code: 'C1', criterion: null, judgment: 'PASS', excerpt: 'There are', reason: 'Đúng cấu trúc.', fix: null, knowledgePointId: 'kp-1' },
      { code: 'C2', criterion: 'Giữ nguyên nghĩa', judgment: 'NOT_ASSESSED', excerpt: null, reason: null, fix: null, knowledgePointId: null },
      // A judgment the client does not know is read as not assessed, never as a pass or a fail.
      { code: 'C3', criterion: null, judgment: 'NOT_ASSESSED', excerpt: null, reason: null, fix: 'Thử lại', knowledgePointId: null },
    ])
  })

  it('drops a checklist item that has no code', () => {
    const grade = mapEssayGrade({ submissionId: 's1', status: 'GRADED', checklist: [{ code: '', judgment: 'PASS' }, { code: 'C1', judgment: 'FAIL' }] })
    expect(grade.checklist?.map((item) => item.code)).toEqual(['C1'])
  })

  it('leaves the short writing fields out of a whole essay grade', () => {
    const grade = mapEssayGrade({ submissionId: 's2', status: 'GRADED', overallBand: 6.5, passed: true })
    expect(grade).not.toHaveProperty('checklist')
    expect(grade).not.toHaveProperty('rewrite')
    expect(grade).not.toHaveProperty('countsForMastery')
    expect(grade.overallBand).toBe(6.5)
  })
})
