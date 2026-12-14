import { SHORT_FORMAT_LABEL } from '../../questions/lib/labels'
import { HttpError } from '@/lib/httpClient'
import { adminErrorCode, adminErrorDetails, adminErrorMessage } from '../../lib/adminErrors'
import type { AiDraftStatus } from '../types'

/** TRUE, FALSE, NOT_GIVEN… are codes, not letters: a key badge shows them the way an answer sheet does. */
const KEY_BADGES: Record<string, string> = { TRUE: 'T', FALSE: 'F', NOT_GIVEN: 'NG', YES: 'Y', NO: 'N' }
export const optionBadge = (key: string) => KEY_BADGES[key] ?? key

export const DRAFT_STATUS_LABEL: Record<string, string> = {
  QUEUED: 'Đang chờ', GENERATING: 'Đang sinh', READY: 'Chờ duyệt', FAILED: 'Lỗi', APPROVED: 'Đã duyệt', REJECTED: 'Đã từ chối', EXPIRED: 'Đã hết hạn',
}
export const REJECTED_REASON_LABEL: Record<string, string> = {
  NOT_AN_OBJECT: 'Dữ liệu câu hỏi không đúng định dạng', BAD_STEM: 'Nội dung câu hỏi thiếu hoặc vượt giới hạn',
  NO_EXPLANATION: 'Thiếu giải thích', BAD_OPTIONS: 'Các lựa chọn không hợp lệ', CORRECT_NOT_AN_OPTION: 'Đáp án đúng không thuộc các lựa chọn',
  DISTRACTOR_NOT_A_WRONG_OPTION: 'Phương án nhiễu không hợp lệ', UNKNOWN_ERROR_CODE: 'Mã lỗi của phương án nhiễu không còn hoạt động',
  HINT_TOO_LONG: 'Gợi ý dài quá 500 ký tự', BAD_WORD_RANGE: 'Giới hạn số từ, dạng bài hoặc số liệu biểu đồ không hợp lệ',
  BAD_CHECKLIST: 'Checklist chấm bài không hợp lệ', CHECKLIST_MISSING_MAIN_POINT: 'Checklist không chấm điểm kiến thức đã chọn',
  NO_ACCEPTED_ANSWER: 'Chưa có đáp án được chấp nhận', DUPLICATE_STEM: 'Nội dung câu hỏi trùng với câu đã có trong kiến thức hoặc bản nháp',
  BAD_TFNG_OPTIONS: 'Câu Đúng/Sai/Không có thông tin thiếu lựa chọn hợp lệ', DUPLICATE_OPTIONS: 'Các lựa chọn bị trùng nhau',
  ANSWER_TOO_LONG: 'Đáp án vượt quá số từ cho phép', ANSWER_NOT_IN_SOURCE: 'Đáp án không xuất hiện trong nguồn',
  ANSWER_IN_STEM: 'Đáp án đã xuất hiện trong câu hỏi', BAD_BLANK: 'Câu điền từ cần đúng một chỗ trống',
  COPIED_FROM_SOURCE: 'Câu hỏi chép quá dài từ nguồn', DUPLICATE_IN_SECTION: 'Câu hỏi trùng với câu trong phần',
  DUPLICATE_IN_DRAFT: 'Câu hỏi trùng với câu khác trong lượt này', DUPLICATE_ANSWER: 'Đáp án bị lặp',
  EVIDENCE_NOT_IN_SOURCE: 'Câu trích dẫn không có trong nguồn', BAD_OPTION_COUNT: 'Số lựa chọn không đúng quy định',
  KNOWLEDGE_POINT_UNAVAILABLE: 'Điểm kiến thức đã chọn không còn dùng được',
}
const FAILURE_LABEL: Record<string, string> = {
  NOT_CONFIGURED: 'Chưa cấu hình mô hình AI', INVALID_REPLY: 'AI trả kết quả không hợp lệ', FAILED: 'Gọi AI thất bại',
  TIMEOUT: 'AI trả lời quá lâu, chưa kịp xong. Hãy thử lại hoặc chọn ít điểm kiến thức hơn.',
  UNSUPPORTED_KIND: 'Loại bản nháp chưa được hỗ trợ', INTERNAL: 'Không xử lý được yêu cầu. Hãy gửi yêu cầu mới.',
  NO_USABLE_ITEMS: 'AI chưa tạo được câu hỏi dùng được. Hãy thử yêu cầu khác.',
}
/** What a short writing task asks of the learner, as a line: its format and word range. */
export function shortWritingSummary(spec: { format: string; minWords: number; maxWords: number }) {
  return `${SHORT_FORMAT_LABEL[spec.format] ?? spec.format} · ${spec.minWords}–${spec.maxWords} từ`
}

const HTTP_FAILURE = /^HTTP_(\d{3})$/
export function aiDraftFailure(code: string | null) {
  const status = code ? HTTP_FAILURE.exec(code)?.[1] : undefined
  if (status === '429') return 'Dịch vụ AI đang giới hạn lượt gọi (429). Đợi một lúc rồi thử lại.'
  if (status) return `Dịch vụ AI trả lỗi ${status}. Hãy thử lại sau.`
  return code ? FAILURE_LABEL[code] ?? 'Không tạo được nội dung. Hãy gửi yêu cầu mới.' : 'Không tạo được nội dung. Hãy gửi yêu cầu mới.'
}
/** Why questions were refused: one reason after an edit, one for each refused question after an approval. */
function refusedReason(reason: unknown) {
  const { reason: single, items } = adminErrorDetails(reason)
  const refused: Array<{ reason?: unknown; number?: unknown } | null> = Array.isArray(items) ? items : [{ reason: single }]
  const lines = [...new Set(refused.map((item) => item?.reason))].flatMap((code) => {
    const label = typeof code === 'string' ? REJECTED_REASON_LABEL[code] : undefined
    if (!label) return []
    const numbers = refused.flatMap((item) => item?.reason === code && typeof item?.number === 'number' && item.number > 0 ? [item.number] : [])
      .sort((a, b) => a - b).join(', ')
    if (!numbers) return [label]
    return code === 'DUPLICATE_STEM' ? [`Câu ${numbers} trùng với câu đã có. Bỏ chọn hoặc sửa rồi thử lại.`] : [`Câu ${numbers}: ${label}`]
  })
  return lines.length ? lines.join('; ') : 'Câu hỏi chưa hợp lệ. Kiểm tra dữ liệu rồi lưu lại.'
}
/** A catch handler of an approval: adds the number each refused question has on screen, then throws the refusal on. */
export function numberRefusedItems(shownIds: readonly string[]) {
  return (reason: unknown): never => {
    const details = adminErrorDetails(reason)
    if (!(reason instanceof HttpError) || !Array.isArray(details.items)) throw reason
    const items = details.items.map((item: { itemId?: unknown } | null) =>
      ({ ...item, number: typeof item?.itemId === 'string' ? shownIds.indexOf(item.itemId) + 1 : 0 }))
    throw new HttpError(reason.status, reason.message, { ...(reason.body as object), details: { ...details, items } }, reason.code)
  }
}
/** Names the questions of the section, by their number there, that the chosen ones repeat. */
function repeatedQuestions(reason: unknown) {
  const { items } = adminErrorDetails(reason)
  const numbers = Array.isArray(items)
    ? [...new Set(items.flatMap((item: { with?: unknown } | null) => typeof item?.with === 'number' ? [item.with] : []))].sort((a, b) => a - b)
    : []
  return `Câu được chọn trùng với câu ${numbers.length ? `số ${numbers.join(', ')} ` : ''}trong phần. Bỏ chọn hoặc sửa câu đó rồi thử lại.`
}
export function aiDraftError(reason: unknown) {
  if (adminErrorCode(reason) === 'INVALID_DRAFT_ITEM' && reason instanceof HttpError) return refusedReason(reason)
  if (adminErrorCode(reason) === 'DRAFT_ITEMS_DUPLICATED') return repeatedQuestions(reason)
  if (adminErrorCode(reason) === 'AI_QUOTA_EXCEEDED' || reason instanceof HttpError && reason.status === 429) return 'Bạn đã dùng hết lượt sinh hôm nay'
  if (adminErrorCode(reason) === 'UNKNOWN_ERROR_CODE') return REJECTED_REASON_LABEL.UNKNOWN_ERROR_CODE!
  if (reason instanceof HttpError && reason.status === 400) return 'Yêu cầu không hợp lệ. Kiểm tra dữ liệu và trạng thái bản nháp rồi thử lại.'
  if (reason instanceof HttpError && reason.status === 404) return 'Không tìm thấy bản nháp hoặc kiến thức được chọn.'
  return adminErrorMessage(reason)
}
export function draftLoadError(reason: unknown): never {
  if (reason instanceof HttpError) throw new HttpError(reason.status, aiDraftError(reason), reason.body, reason.code)
  throw reason
}
export function draftBadgeClass(status: AiDraftStatus) {
  if (status === 'FAILED') return 'adm-badge adm-badge--danger'
  if (status === 'APPROVED') return 'adm-badge adm-badge--ok'
  if (status === 'REJECTED') return 'adm-badge adm-badge--muted'
  if (status === 'EXPIRED') return 'adm-badge adm-badge--muted'
  return 'adm-badge adm-badge--warn'
}
export function draftIsRunning(status: AiDraftStatus) { return status === 'QUEUED' || status === 'GENERATING' }
