import { describe, expect, it } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { packageError, publicationError } from './packageLabels'

function refused(message: string, details: Record<string, unknown>) {
  return new HttpError(422, message, { message, details })
}

describe('packageError', () => {
  it('lists every reason a version cannot be published, one per line', () => {
    const reason = refused('Chưa xuất bản được, còn 2 lỗi cần sửa', {
      code: 'PACKAGE_PUBLISH_BLOCKED',
      issues: [{ code: 'QUESTION_NOT_PUBLISHED', message: 'Câu cần xử lý: Q-1' }, { code: 'QUESTION_PURPOSE_MISMATCH', message: 'Câu sai mục đích: Q-2.' }],
    })
    expect(packageError(reason)).toBe('Chưa xuất bản được, còn 2 lỗi cần sửa:\n• Câu cần xử lý: Q-1\n• Câu sai mục đích: Q-2.')
  })

  it.each(['QUESTION_ALREADY_USED', 'QUESTION_PURPOSE_MISMATCH', 'QUESTION_NOT_PUBLISHED', 'INVALID_PACKAGE_LESSON'])(
    'keeps the sentence of the server, which names the questions, for %s', (code) => {
      expect(packageError(refused('Câu sai: Q-7.', { code }))).toBe('Câu sai: Q-7.')
    })

  it('explains a scheduled publication that failed on an unpublished question', () => {
    expect(publicationError('QUESTION_NOT_PUBLISHED')).toBe('Có câu chưa xuất bản hoặc đã lưu trữ')
  })
})
