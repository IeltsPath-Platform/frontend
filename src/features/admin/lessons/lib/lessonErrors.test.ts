import { describe, expect, it } from 'vitest'
import { HttpError } from '@/lib/httpClient'
import { lessonErrorText, publishProblems } from './lessonErrors'

const refused = (code: string, extra: Record<string, unknown> = {}) => new HttpError(422, 'refused', { details: { code, ...extra } })

describe('lessonErrorText for short writing blocks', () => {
  it('explains an invalid short writing block and an invalid checklist in Vietnamese', () => {
    expect(lessonErrorText(refused('ESSAY_SHORT_INVALID'))).toContain('Block viết ngắn chưa hợp lệ')
    expect(lessonErrorText(refused('ESSAY_CHECKLIST_INVALID'))).toContain('Checklist của block viết ngắn chưa hợp lệ')
  })

  it('keeps the messages of the codes it already knew, and falls back to the server message for an unknown one', () => {
    expect(lessonErrorText(refused('LESSON_BLOCK_INVALID'))).toContain('Nội dung block chưa hợp lệ.')
    expect(lessonErrorText(new HttpError(422, 'Mã lạ từ máy chủ', { details: { code: 'SOMETHING_NEW' } }))).toBe('Mã lạ từ máy chủ')
  })
})

describe('publishProblems for short writing blocks', () => {
  it('words the new issue codes and keeps the essay task one', () => {
    const reason = refused('LESSON_NOT_PUBLISHABLE', { issues: ['ESSAY_TASK_INVALID', 'ESSAY_SHORT_INVALID', 'ESSAY_CHECKLIST_INVALID'] })

    const problems = publishProblems(reason)

    expect(problems).toHaveLength(3)
    expect(problems[0]).toContain('Block bài viết chưa hợp lệ')
    expect(problems[1]).toContain('Block viết ngắn chưa hợp lệ')
    expect(problems[2]).toContain('Checklist của block viết ngắn chưa hợp lệ')
  })
})
