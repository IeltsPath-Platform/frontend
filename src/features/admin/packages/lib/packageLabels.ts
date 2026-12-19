import { adminErrorCode, adminErrorDetails, adminErrorMessage } from '../../lib/adminErrors'
import { aiDraftError } from '../../ai-drafts/lib/aiDraftLabels'
import type { ContentPackage } from '../types'

export const PACKAGE_TYPE_LABEL: Record<ContentPackage['packageType'], string> = {
  MOCK_TEST: 'Thi thử IELTS', PLACEMENT_TEST: 'Kiểm tra đầu vào', PRACTICE_SET: 'Bộ luyện tập',
  PRACTICE_TEST: 'Đề luyện tập', LESSON: 'Bài học', TOPIC_TEST: 'Đề cuối chủ đề', COURSE_TEST: 'Đề cuối khóa',
}
export const PACKAGE_STATUS_LABEL = { DRAFT: 'Bản nháp', PUBLISHED: 'Đã xuất bản', ARCHIVED: 'Đã lưu trữ' }
export const SECTION_SKILL_LABEL = { READING: 'Đọc', LISTENING: 'Nghe', WRITING: 'Viết', SPEAKING: 'Nói' }

/** How many numbered parts an IELTS skill has: Listening 4, Reading 3, Writing 2 (tasks), Speaking 3. A skill not chosen yet offers 1..4. */
const PART_COUNT: Record<string, number> = { LISTENING: 4, READING: 3, WRITING: 2, SPEAKING: 3 }
export function partNumbers(skill: string | null | undefined): number[] {
  return Array.from({ length: PART_COUNT[skill ?? ''] ?? 4 }, (_, index) => index + 1)
}
export function partLabel(skill: string | null | undefined, part: number): string {
  return skill === 'WRITING' ? `Task ${part}` : `Phần ${part}`
}
const ERROR_LABEL: Record<string, string> = {
  QUESTION_ALREADY_USED: 'Có câu đã thuộc một đề khác đã xuất bản', QUESTION_PURPOSE_MISMATCH: 'Có câu sai mục đích với loại đề',
  INVALID_PACKAGE_LESSON: 'Bài học của bộ luyện tập không hợp lệ', INVALID_PACKAGE_TOPIC: 'Chủ đề không hợp lệ cho đề cuối', INVALID_PACKAGE_COURSE: 'Khóa học không hợp lệ cho đề cuối',
  INVALID_CONTENT_STATE: 'Nội dung chưa đủ điều kiện xuất bản', QUESTION_ALREADY_IN_VERSION: 'Câu này đã có trong đề',
  EMPTY_FILE: 'Chọn file audio có nội dung', UNSUPPORTED_AUDIO: 'File không phải audio hợp lệ (mp3, m4a, wav, ogg)', AUDIO_TOO_LARGE: 'File lớn hơn 25 MB',
  STORAGE_UNAVAILABLE: 'Kho lưu trữ chưa sẵn sàng, thử lại sau', PUBLISH_FAILED: 'Xuất bản theo lịch thất bại, hệ thống sẽ thử lại',
  QUESTION_NOT_PUBLISHED: 'Có câu chưa xuất bản hoặc đã lưu trữ',
}
/** In these refusals the server names the questions concerned, so its own sentence is shown. */
const SERVER_EXPLAINS = new Set(['QUESTION_ALREADY_USED', 'QUESTION_PURPOSE_MISMATCH', 'QUESTION_NOT_PUBLISHED', 'INVALID_PACKAGE_LESSON'])

/** Everything that keeps a version from being published, one line each. */
function publishBlockers(reason: unknown): string {
  const issues = adminErrorDetails(reason).issues
  const lines = (Array.isArray(issues) ? issues : [])
    .map((issue) => (issue as { message?: unknown } | null)?.message)
    .filter((message): message is string => typeof message === 'string' && message !== '')
  return lines.length ? [`Chưa xuất bản được, còn ${lines.length} lỗi cần sửa:`, ...lines.map((line) => `• ${line}`)].join('\n') : adminErrorMessage(reason)
}
export function publicationError(code: string) { return ERROR_LABEL[code] ?? 'Xuất bản theo lịch chưa thành công. Kiểm tra nội dung và lịch xuất bản.' }
export function packageError(reason: unknown) {
  const code = adminErrorCode(reason)
  // Review actions of AI questions go through the page, so their refusals are explained here too.
  if (code === 'INVALID_DRAFT_ITEM' || code === 'DRAFT_ITEMS_DUPLICATED') return aiDraftError(reason)
  if (code === 'VERSION_NOT_DRAFT') return 'Phiên bản này không còn là bản nháp. Tải lại gói để xem trạng thái mới.'
  if (code === 'DRAFT_EXISTS') return 'Gói đã có bản nháp. Tải lại gói để mở bản nháp hiện có.'
  if (code === 'PACKAGE_PUBLISH_BLOCKED') return publishBlockers(reason)
  if (code && SERVER_EXPLAINS.has(code)) return adminErrorMessage(reason)
  if (code && ERROR_LABEL[code]) return code === 'INVALID_CONTENT_STATE' ? `${ERROR_LABEL[code]}. ${adminErrorMessage(reason)}` : ERROR_LABEL[code]!
  return adminErrorMessage(reason)
}
