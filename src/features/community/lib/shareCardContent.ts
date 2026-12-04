import type { PostShare } from '../api/communityApi'
import type { CommunityIconName } from '../components/CommunityIcon'

export interface ShareCardContent {
  /** Sentence shown on the card, written from the learner's point of view. */
  text: string
  /** Icon drawn as the illustration. */
  icon: CommunityIconName
  /** The number shown large on the right of the card, or null to show the icon alone. */
  big: string | null
  /** CSS modifier so each achievement family gets its own colour. */
  tone: 'streak' | 'knowledge' | 'level' | 'quest' | 'test' | 'course' | 'generic'
}

const GENERIC: ShareCardContent = { text: 'Đạt thành tích mới!', icon: 'trophy', big: null, tone: 'generic' }

const BUILDERS: Record<string, (value: number | null) => ShareCardContent> = {
  STREAK_7: (v) => ({ text: `Đã đạt chuỗi ${v ?? 7} ngày học liên tiếp!`, icon: 'flame', big: String(v ?? 7), tone: 'streak' }),
  STREAK_30: (v) => ({ text: `Đã đạt chuỗi ${v ?? 30} ngày học liên tiếp!`, icon: 'flame', big: String(v ?? 30), tone: 'streak' }),
  STREAK_100: (v) => ({ text: `Đã đạt chuỗi ${v ?? 100} ngày học liên tiếp!`, icon: 'flame', big: String(v ?? 100), tone: 'streak' }),
  KP_MAINTAIN_10: (v) => ({ text: `Đã nắm vững ${v ?? 10} điểm kiến thức!`, icon: 'target', big: String(v ?? 10), tone: 'knowledge' }),
  KP_MAINTAIN_50: (v) => ({ text: `Đã nắm vững ${v ?? 50} điểm kiến thức!`, icon: 'target', big: String(v ?? 50), tone: 'knowledge' }),
  LEVEL_10: (v) => ({ text: `Đã đạt cấp độ ${v ?? 10}!`, icon: 'star', big: String(v ?? 10), tone: 'level' }),
  QUESTS_30: (v) => ({ text: `Đã hoàn thành ${v ?? 30} nhiệm vụ!`, icon: 'check', big: String(v ?? 30), tone: 'quest' }),
  FIRST_TOPIC_TEST: () => ({ text: 'Đã hoàn thành bài kiểm tra chủ đề đầu tiên!', icon: 'paper', big: null, tone: 'test' }),
  COURSE_PASSED: () => ({ text: 'Đã hoàn thành một khóa học!', icon: 'cap', big: null, tone: 'course' }),
}

/** Maps a verified share to the text and illustration on its card; an unknown code gets a generic card. */
export function describeShare(share: Pick<PostShare, 'code' | 'value'> | null | undefined): ShareCardContent {
  if (!share) return GENERIC
  const build = BUILDERS[share.code]
  return build ? build(share.value ?? null) : GENERIC
}
