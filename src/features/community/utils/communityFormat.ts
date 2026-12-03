import type { CommunityIconName } from '../components/CommunityIcon'

export type ReactionType = 'HEART' | 'CONGRATS' | 'CHEER' | 'FIRE'

export interface ReactionMeta {
  type: ReactionType
  icon: CommunityIconName
  label: string
}

export const REACTION_META: Record<ReactionType, ReactionMeta> = {
  HEART: { type: 'HEART', icon: 'heart', label: 'Thích' },
  CONGRATS: { type: 'CONGRATS', icon: 'party', label: 'Chúc mừng' },
  CHEER: { type: 'CHEER', icon: 'bolt', label: 'Cố lên' },
  FIRE: { type: 'FIRE', icon: 'flame', label: 'Đỉnh quá' },
}

/** The heart is the like button; the rest are the cheer buttons beside it. */
export const CHEER_REACTIONS: ReactionType[] = ['CONGRATS', 'CHEER', 'FIRE']

export function totalReactions(counts: Record<string, number>): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0)
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** "Vừa xong", "5 phút trước", ... and a plain date once it is over a week old. */
export function formatRelativeTime(iso: string, now: number = Date.now()): string {
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return ''
  const diff = Math.max(0, now - time)
  if (diff < MINUTE) return 'Vừa xong'
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} phút trước`
  if (diff < DAY) return `${Math.floor(diff / HOUR)} giờ trước`
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} ngày trước`
  return new Date(time).toLocaleDateString('vi-VN')
}
