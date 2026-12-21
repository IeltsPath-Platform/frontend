import { reloadSessionPoints } from '@/features/auth/authSession'
import { HttpError } from '@/lib/httpClient'

/** What every Writing submission read says about where its grading stands. */
export interface WritingGradeState {
  submissionId: string
  status: string
  /** For PAYMENT_PENDING: why the debit failed, absent while it has not been tried. */
  code?: string | null
  failureCode?: string | null
}

export const WRITING_GRADE_POLL_MS = 2_500
/** Longer than a grading job takes, model time and one retry included; the essay keeps being graded after it. */
const MAX_WAIT_MS = 180_000

const sleep = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms) })

/** Still being graded, or graded and not yet paid for without a failed debit. */
export const stillGrading = (state: WritingGradeState) =>
  state.status === 'GRADING' || (state.status === 'PAYMENT_PENDING' && !state.code)

function refused(status: number, code: string, message: string, submissionId?: string) {
  return new HttpError(status, message, { code, message, submissionId }, code)
}

/**
 * The server grades an essay in the background: sending it answers GRADING at once. This reads it until it is graded,
 * and turns an essay that could not be graded or paid for into the error the sending screens already explain.
 */
async function readUntilGraded<T extends WritingGradeState>(sent: T, read: (submissionId: string) => Promise<T>,
                                                                     wait: (ms: number) => Promise<void> = sleep): Promise<T> {
  let current = sent
  let waited = 0
  while (stillGrading(current)) {
    if (waited >= MAX_WAIT_MS) {
      throw refused(504, 'GRADING_SLOW', 'Bài viết vẫn đang được chấm. Bạn có thể xem kết quả sau trong Lịch sử nộp bài.')
    }
    await wait(WRITING_GRADE_POLL_MS)
    waited += WRITING_GRADE_POLL_MS
    current = await read(current.submissionId)
  }
  if (current.status === 'FAILED') {
    throw current.failureCode === 'DAILY_LIMIT_REACHED'
      ? refused(429, 'DAILY_LIMIT_REACHED', 'Bạn đã đạt giới hạn số lần chấm bài trong hôm nay.')
      : refused(503, 'GRADING_UNAVAILABLE', 'Dịch vụ chấm bài tạm thời không khả dụng; bạn chưa bị trừ điểm.', current.submissionId)
  }
  if (current.status === 'PAYMENT_PENDING') {
    throw current.code === 'INSUFFICIENT_POINTS'
      ? refused(402, 'INSUFFICIENT_POINTS', 'Bạn không đủ điểm để nhận kết quả chấm bài.')
      : refused(503, 'PAYMENT_UNAVAILABLE', 'Dịch vụ thanh toán tạm thời không khả dụng. Vui lòng thử lại sau.')
  }
  return current
}

/**
 * Waits for the grade (see above). The grade is paid for, or the payment refunded, while the essay is graded, so the balance
 * in the page header is read again whichever way this ends; the header otherwise keeps the balance read at sign-in.
 */
export async function awaitWritingGrade<T extends WritingGradeState>(sent: T, read: (submissionId: string) => Promise<T>,
                                                                     wait: (ms: number) => Promise<void> = sleep): Promise<T> {
  try {
    return await readUntilGraded(sent, read, wait)
  } finally {
    void reloadSessionPoints()
  }
}
