import type { Subscription } from '@/features/home/accessApi'

/** Sending the essay to a teacher: allowed with Premium and a grading credit left. */
export interface TeacherOption {
  enabled: boolean
  /** Credits left; null when the subscription could not be read (the server then decides). */
  credits: number | null
  /** Why it is not open; null when it is. */
  reason: string | null
}

/** Letting the AI grade: free with an active Premium plan, otherwise allowed when the points cover the cost. */
export interface AiOption {
  enabled: boolean
  cost: number
  reason?: string | null
  /** null when the balance could not be read (the grader then decides). */
  balance: number | null
  shortBy: number
}

export interface GradeOptions { teacher: TeacherOption; ai: AiOption }

export const NO_PREMIUM = 'Cần gói Premium để gửi giáo viên chấm.'
export const NO_CREDITS = 'Hôm nay bạn đã dùng hết lượt giáo viên chấm. Lượt mới có lại vào ngày mai.'
export const TEACHER_PENDING = 'Bài này đã gửi giáo viên và đang chờ chấm. Bạn gửi lại được sau khi giáo viên chấm xong.'

/** Premium as the server judges it: a subscription that is active and not past its end. */
export function hasActivePremium(subscription: Subscription | null | undefined, now = Date.now()): boolean {
  return !!subscription && subscription.status === 'ACTIVE'
    && (subscription.endsAt === null || Date.parse(subscription.endsAt) > now)
}

/**
 * What the learner may choose when finishing an essay. `subscription` is null for a learner without any, undefined when it
 * could not be read; `balance` is null when it could not be read. An unreadable value leaves the option open, because the
 * server checks it again when the essay is sent.
 */
export function gradeOptions({ balance, cost, subscription, now = Date.now(), teacherPending = false }: {
  balance: number | null
  cost: number
  subscription: Subscription | null | undefined
  now?: number
  /** The last essay for this prompt was sent to a teacher who has not graded it yet: sending again would cost another credit. */
  teacherPending?: boolean
}): GradeOptions {
  const teacher = teacherOption(subscription, now)
  return {
    teacher: teacherPending && teacher.enabled ? { ...teacher, enabled: false, reason: TEACHER_PENDING } : teacher,
    // The grading terms always quote the full price; the server charges nothing while Premium is active.
    ai: aiOption(balance, hasActivePremium(subscription, now) ? 0 : cost),
  }
}

function teacherOption(subscription: Subscription | null | undefined, now: number): TeacherOption {
  if (subscription === undefined) return { enabled: true, credits: null, reason: null }
  if (subscription === null || !hasActivePremium(subscription, now)) return { enabled: false, credits: 0, reason: NO_PREMIUM }
  if (subscription.remainingCredits <= 0) return { enabled: false, credits: 0, reason: NO_CREDITS }
  return { enabled: true, credits: subscription.remainingCredits, reason: null }
}

function aiOption(balance: number | null, cost: number): AiOption {
  if (balance === null || cost === 0) return { enabled: true, cost, balance, shortBy: 0 }
  return { enabled: balance >= cost, cost, balance, shortBy: Math.max(0, cost - balance) }
}
