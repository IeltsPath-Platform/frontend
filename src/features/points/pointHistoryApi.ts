import { z } from 'zod'
import { apiRequest } from '@/lib/httpClient'

const entrySchema = z.object({
  id: z.string(),
  delta: z.number(),
  balanceAfter: z.number(),
  transactionType: z.string(),
  description: z.string().nullish(),
  createdAt: z.string(),
})

export type PointEntry = z.infer<typeof entrySchema>

export const POINT_HISTORY_PAGE_SIZE = 20

export type PointDirection = 'ALL' | 'IN' | 'OUT'

/** `type` is a transaction type of the ledger, or `ALL`. */
export interface PointHistoryFilter {
  direction: PointDirection
  type: string
}

export const pointHistoryApi = {
  /** Newest first. `offset` is a multiple of the page size, which is how the server pages. */
  list: async (offset: number, { direction, type }: PointHistoryFilter) => {
    const query = new URLSearchParams({ offset: String(offset), limit: String(POINT_HISTORY_PAGE_SIZE) })
    if (direction !== 'ALL') query.set('direction', direction)
    if (type !== 'ALL') query.set('type', type)
    return z.array(entrySchema).parse(await apiRequest(`/api/access/me/points/history?${query}`, { auth: true }))
  },
}

const LABELS: Readonly<Record<string, string>> = {
  KEY_CREDIT: 'Nạp bằng mã kích hoạt',
  AI_GRADING_DEBIT: 'AI chấm bài',
  AI_GRADING_REFUND: 'Hoàn point chấm bài',
  ADMIN_ADJUSTMENT: 'Quản trị viên điều chỉnh',
  LEARNING_REWARD: 'Thưởng học tập',
  HEART_REFILL_DEBIT: 'Hồi tim',
  COURSE_UNLOCK_DEBIT: 'Mở khóa khóa học',
  STREAK_FREEZE_DEBIT: 'Mua đóng băng chuỗi ngày',
}

/** The kinds a learner can pick, with the way each one moves the balance. Old reward lines show only under "all". */
const FILTER_TYPES: ReadonlyArray<{ type: string; directions: readonly PointDirection[] }> = [
  { type: 'KEY_CREDIT', directions: ['IN'] },
  { type: 'AI_GRADING_DEBIT', directions: ['OUT'] },
  { type: 'AI_GRADING_REFUND', directions: ['IN'] },
  { type: 'HEART_REFILL_DEBIT', directions: ['OUT'] },
  { type: 'STREAK_FREEZE_DEBIT', directions: ['OUT'] },
  { type: 'COURSE_UNLOCK_DEBIT', directions: ['OUT'] },
  { type: 'ADMIN_ADJUSTMENT', directions: ['IN', 'OUT'] },
]

export const pointTypeOptions = (direction: PointDirection) => FILTER_TYPES
  .filter((item) => direction === 'ALL' || item.directions.includes(direction))
  .map((item) => ({ value: item.type, label: LABELS[item.type] }))

export const pointEntryLabel = (entry: PointEntry) => LABELS[entry.transactionType] ?? 'Giao dịch point'

/** Only the sentences written for the learner: what the admin typed, and which package a key held. */
export const pointEntryNote = (entry: PointEntry) =>
  entry.transactionType === 'ADMIN_ADJUSTMENT' || entry.transactionType === 'KEY_CREDIT' ? entry.description ?? '' : ''
