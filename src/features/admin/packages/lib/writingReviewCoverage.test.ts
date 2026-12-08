import { describe, expect, it } from 'vitest'
import { coverageByKnowledgePoint, shortChecklistKnowledgePoints, type ReviewPrompt } from './writingReviewCoverage'

const prompt = (questionVersionId: string, packageCode: string, ...knowledgePointCodes: string[]): ReviewPrompt => (
  { packageId: `id-${packageCode}`, packageCode, questionVersionId, knowledgePointCodes }
)

describe('shortChecklistKnowledgePoints', () => {
  it('lists the distinct knowledge points of a short writing checklist', () => {
    const spec = {
      type: 'ESSAY', task: 'SHORT',
      checklist: [{ knowledgePointCode: 'A' }, { knowledgePointCode: ' B ' }, { knowledgePointCode: 'A' }, { knowledgePointCode: '' }, { code: 'no-kp' }, null],
    }

    expect(shortChecklistKnowledgePoints(spec)).toEqual(['A', 'B'])
  })

  it('is null for any other answer spec', () => {
    expect(shortChecklistKnowledgePoints({ type: 'ESSAY', task: 'TASK_2' })).toBeNull()
    expect(shortChecklistKnowledgePoints({ type: 'CHOICE', correct: 'A' })).toBeNull()
    expect(shortChecklistKnowledgePoints(null)).toBeNull()
    expect(shortChecklistKnowledgePoints([])).toBeNull()
  })
})

describe('coverageByKnowledgePoint', () => {
  it('counts each question once per knowledge point, fewest first, with the packages that hold them', () => {
    const rows = coverageByKnowledgePoint(
      [prompt('q1', 'P1', 'A'), prompt('q2', 'P1', 'A', 'B'), prompt('q3', 'P2', 'A'), prompt('q3', 'P2', 'A')],
      new Map([['A', 'Alpha'], ['B', 'Beta'], ['C', 'Gamma']]),
    )

    expect(rows.map((row) => [row.code, row.name, row.promptCount, row.short])).toEqual([
      ['C', 'Gamma', 0, true],
      ['B', 'Beta', 1, true],
      ['A', 'Alpha', 3, false],
    ])
    expect(rows[2]!.packageCodes).toEqual(['P1', 'P2'])
  })

  it('keeps a knowledge point that only a checklist mentions, with no name', () => {
    const rows = coverageByKnowledgePoint([prompt('q1', 'P1', 'Z')], new Map())

    expect(rows).toEqual([{ code: 'Z', name: null, promptCount: 1, packageCodes: ['P1'], short: true }])
  })
})
