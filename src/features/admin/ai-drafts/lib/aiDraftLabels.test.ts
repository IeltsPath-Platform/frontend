import { describe, expect, it } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { packageError } from '../../packages/lib/packageLabels'
import { aiDraftError, aiDraftFailure, numberRefusedItems, optionBadge } from './aiDraftLabels'

const refused = (status: number, details: Record<string, unknown>) => new HttpError(status, 'Câu hỏi chưa hợp lệ.', { details }, null)

describe('refused AI questions on a package', () => {
  it('says why an edit or an approval was refused', () => {
    expect(packageError(refused(422, { code: 'INVALID_DRAFT_ITEM', reason: 'ANSWER_NOT_IN_SOURCE' }))).toBe('Đáp án không xuất hiện trong nguồn')
    const items = [{ reason: 'BAD_BLANK' }, { reason: 'BAD_BLANK' }, { reason: 'KNOWLEDGE_POINT_UNAVAILABLE' }]
    expect(packageError(refused(422, { code: 'INVALID_DRAFT_ITEM', items })))
      .toBe('Câu điền từ cần đúng một chỗ trống; Điểm kiến thức đã chọn không còn dùng được')
  })

  it('numbers the chosen questions that repeat existing ones as they are shown', () => {
    const refusal = refused(422, {
      code: 'INVALID_DRAFT_ITEM', reason: 'DUPLICATE_STEM',
      items: [{ itemId: 'd', reason: 'DUPLICATE_STEM' }, { itemId: 'b', reason: 'DUPLICATE_STEM' }],
    })
    let numbered: unknown
    try { numberRefusedItems(['a', 'b', 'c', 'd'])(refusal) } catch (reason) { numbered = reason }

    expect(aiDraftError(numbered)).toBe('Câu 2, 4 trùng với câu đã có. Bỏ chọn hoặc sửa rồi thử lại.')
    expect(aiDraftError(refusal)).toMatch(/trùng với câu đã có trong kiến thức/)
  })

  it('names the questions of the section that the chosen ones repeat', () => {
    expect(packageError(refused(409, { code: 'DRAFT_ITEMS_DUPLICATED', items: [{ with: 3 }, { with: 1 }, { with: 3 }] })))
      .toMatch(/trùng với câu số 1, 3 trong phần/)
  })
})

describe('aiDraftFailure', () => {
  it('says the model was too slow for a timeout', () => {
    expect(aiDraftFailure('TIMEOUT')).toMatch(/quá lâu/)
  })

  it('names the status the model endpoint answered with', () => {
    expect(aiDraftFailure('HTTP_503')).toBe('Dịch vụ AI trả lỗi 503. Hãy thử lại sau.')
    expect(aiDraftFailure('HTTP_429')).toMatch(/giới hạn lượt gọi \(429\)/)
  })

  it('keeps the older codes and falls back for anything unknown', () => {
    expect(aiDraftFailure('FAILED')).toBe('Gọi AI thất bại')
    expect(aiDraftFailure('HTTP_BAD')).toMatch(/Không tạo được nội dung/)
    expect(aiDraftFailure(null)).toMatch(/Không tạo được nội dung/)
  })
})

describe('the badge of an option key', () => {
  it('shortens the word keys of True/False and Yes/No questions, and leaves letters as they are', () => {
    expect(['TRUE', 'FALSE', 'NOT_GIVEN', 'YES', 'NO'].map(optionBadge)).toEqual(['T', 'F', 'NG', 'Y', 'N'])
    expect(['A', 'D', 'iii'].map(optionBadge)).toEqual(['A', 'D', 'iii'])
  })
})
