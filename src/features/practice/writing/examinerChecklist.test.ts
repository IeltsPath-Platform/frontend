import { describe, expect, it } from 'vitest'
import { humanReviewSchema, readStudyPoints } from './examinerApi'
import { allItemsPassed, checklistOfContext, examinerChecklistRows } from './examinerChecklist'

const SPEC = [{ code: 'C1', criterion: 'Dùng đúng cấu trúc There are' }, { code: 'C2', criterion: 'Giữ nguyên nghĩa câu gốc' }]

describe('the examiner verdict of a short answer', () => {
  it('takes the wording of an item from the review, else from the prompt, else shows its code', () => {
    const rows = examinerChecklistRows([
      { code: 'C1', judgment: 'FAIL', criterion: 'Từ server' },
      { code: 'C2', judgment: 'PASS' },
      { code: 'C3', judgment: 'PASS' },
    ], SPEC)

    expect(rows.map((row) => [row.code, row.text, row.judgment])).toEqual([
      ['C1', 'Từ server', 'FAIL'], ['C2', 'Giữ nguyên nghĩa câu gốc', 'PASS'], ['C3', 'C3', 'PASS'],
    ])
    expect(rows.every((row) => row.excerpt === null && row.reason === null && row.fix === null)).toBe(true)
  })

  it('has no rows without a checklist, which is how a banded review is told apart', () => {
    expect(examinerChecklistRows(undefined, SPEC)).toEqual([])
    expect(examinerChecklistRows(null, [])).toEqual([])
  })

  it('passes only when there are items and every one passed', () => {
    expect(allItemsPassed([])).toBe(false)
    expect(allItemsPassed([{ judgment: 'PASS' }, { judgment: 'PASS' }])).toBe(true)
    expect(allItemsPassed([{ judgment: 'PASS' }, { judgment: 'FAIL' }])).toBe(false)
  })

  it('reads the items kept in the browser and ignores anything else', () => {
    expect(checklistOfContext({ checklist: SPEC })).toEqual(SPEC)
    expect(checklistOfContext(null)).toEqual([])
    expect(checklistOfContext({})).toEqual([])
    expect(checklistOfContext({ checklist: [{ code: 1 }] as unknown as typeof SPEC })).toEqual([])
  })
})

describe('the review of a short answer as the server sends it', () => {
  const base = { reviewSubmissionId: '40000000-0000-4000-8000-000000000001', status: 'DONE' }

  it('reads the checklist and leaves band and criteria empty', () => {
    const review = humanReviewSchema.parse({ ...base, checklist: [{ code: 'C1', judgment: 'FAIL' }], errorCodes: [], studyPoints: [] })
    expect(review.checklist).toEqual([{ code: 'C1', judgment: 'FAIL' }])
    expect(review.band ?? null).toBeNull()
  })

  it('still reads a banded review, which has no checklist', () => {
    expect(humanReviewSchema.parse({ ...base, band: 6.5, criteria: [] }).checklist ?? null).toBeNull()
  })

  it('keeps the knowledge-point study points a failed item produces', () => {
    const points = readStudyPoints([{ kind: 'KNOWLEDGE_POINT', knowledgePointId: '70000000-0000-4000-8000-000000000002', name: 'There are' }, { kind: 'OTHER' }])
    expect(points).toHaveLength(1)
    expect(points[0].kind).toBe('KNOWLEDGE_POINT')
  })
})
