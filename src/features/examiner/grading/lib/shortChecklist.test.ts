import { describe, expect, it } from 'vitest'
import type { Annotation, ChecklistItem } from '../types'
import { allJudged, emptyJudgments, judgedCount, restoreJudgments, restoreShortDraft, shortCompletionBody, shortDraftPayload } from './shortChecklist'

const ITEMS: ChecklistItem[] = [
  { code: 'OV_TREND', criterion: 'States the overall trend' },
  { code: 'DATA_FIG', criterion: 'Quotes a figure' },
]
const ESSAY = 'Sales rose sharply to 40 percent.'
const MARK: Annotation = { excerpt: 'rose sharply', start: 6, end: 18, errorCode: 'VERB_FORM', suggestion: 'increased sharply' }

describe('judgments of a short review', () => {
  it('starts with nothing judged and is ready only when every item is', () => {
    const none = emptyJudgments(ITEMS)
    expect(none).toEqual({ OV_TREND: null, DATA_FIG: null })
    expect(judgedCount(ITEMS, none)).toBe(0)
    expect(allJudged(ITEMS, none)).toBe(false)
    expect(allJudged(ITEMS, { ...none, OV_TREND: 'PASS' })).toBe(false)
    expect(allJudged(ITEMS, { OV_TREND: 'PASS', DATA_FIG: 'FAIL' })).toBe(true)
    expect(allJudged([], {})).toBe(false)
  })

  it('brings back only the saved judgments that still fit the items', () => {
    const restored = restoreJudgments(ITEMS, [
      { code: 'OV_TREND', judgment: 'FAIL' },
      { code: 'DATA_FIG', judgment: 'NOT_ASSESSED' },
      { code: 'GONE', judgment: 'PASS' },
    ])
    expect(restored).toEqual({ OV_TREND: 'FAIL', DATA_FIG: null })
    expect(restoreJudgments(ITEMS, null)).toEqual({ OV_TREND: null, DATA_FIG: null })
  })

  it('restores a draft with its comment and drops a marked error that no longer matches the essay', () => {
    const draft = {
      savedAt: '2026-12-07T09:00:00Z',
      payload: {
        checklist: [{ code: 'OV_TREND', judgment: 'PASS' }, { code: 'DATA_FIG', judgment: null }],
        feedback: 'Gần đạt.',
        annotations: [MARK, { ...MARK, excerpt: 'gone', start: 0, end: 4 }],
      },
    }
    const restored = restoreShortDraft(draft, ITEMS, ESSAY)
    expect(restored.judgments).toEqual({ OV_TREND: 'PASS', DATA_FIG: null })
    expect(restored.feedback).toBe('Gần đạt.')
    expect(restored.annotations).toEqual([MARK])
    expect(restoreShortDraft(null, ITEMS, ESSAY)).toEqual({ judgments: { OV_TREND: null, DATA_FIG: null }, feedback: '', annotations: [] })
  })
})

describe('the body of a short review', () => {
  it('refuses to complete while an item is not judged and says how many are left', () => {
    const result = shortCompletionBody(ITEMS, { OV_TREND: 'PASS', DATA_FIG: null }, '', [])
    expect(result).toEqual({ ok: false, message: expect.stringContaining('Còn 1 mục chưa chấm') })
  })

  it('sends every item once in the order of the checklist, with no band and no criteria', () => {
    const result = shortCompletionBody(ITEMS, { DATA_FIG: 'FAIL', OV_TREND: 'PASS' }, '', [MARK])
    expect(result).toEqual({
      ok: true,
      body: {
        checklist: [{ code: 'OV_TREND', judgment: 'PASS' }, { code: 'DATA_FIG', judgment: 'FAIL' }],
        errorCodes: ['VERB_FORM'],
        annotations: [MARK],
      },
    })
    if (result.ok) {
      expect(result.body).not.toHaveProperty('band')
      expect(result.body).not.toHaveProperty('criteria')
      expect(result.body).not.toHaveProperty('feedback')
    }
  })

  it('adds the comment only when something was written', () => {
    const judged = { OV_TREND: 'PASS', DATA_FIG: 'PASS' } as const
    expect(shortCompletionBody(ITEMS, judged, '   ', [])).toMatchObject({ ok: true, body: { checklist: expect.any(Array) } })
    expect(shortCompletionBody(ITEMS, judged, ' Tốt. ', [])).toMatchObject({ ok: true, body: { feedback: 'Tốt.' } })
  })

  it('refuses a checklist with no items', () => {
    expect(shortCompletionBody([], {}, '', [])).toMatchObject({ ok: false })
  })

  it('keeps an item not judged yet as null in the draft', () => {
    expect(shortDraftPayload(ITEMS, { OV_TREND: 'FAIL', DATA_FIG: null }, 'Nháp', [MARK])).toEqual({
      checklist: [{ code: 'OV_TREND', judgment: 'FAIL' }, { code: 'DATA_FIG', judgment: null }],
      feedback: 'Nháp',
      annotations: [MARK],
      errorCodes: ['VERB_FORM'],
    })
  })
})
