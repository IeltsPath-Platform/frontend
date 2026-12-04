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

/** Sentence and colour of each family; the number comes from the code, so every new milestone already has a card. */
const FAMILIES: Record<string, { tone: ShareCardContent['tone']; icon: CommunityIconName; text: (n: number) => string }> = {
  STREAK: { tone: 'streak', icon: 'flame', text: (n) => `Đã đạt chuỗi ${n} ngày học liên tiếp!` },
  KP_MAINTAIN: { tone: 'knowledge', icon: 'target', text: (n) => `Đã nắm vững ${n} điểm kiến thức!` },
  LEVEL: { tone: 'level', icon: 'star', text: (n) => `Đã đạt cấp độ ${n}!` },
  QUESTS: { tone: 'quest', icon: 'check', text: (n) => `Đã hoàn thành ${n} nhiệm vụ!` },
}

const MILESTONES: Record<string, ShareCardContent> = {
  FIRST_TOPIC_TEST: { text: 'Đã hoàn thành bài kiểm tra chủ đề đầu tiên!', icon: 'paper', big: null, tone: 'test' },
  COURSE_PASSED: { text: 'Đã hoàn thành một khóa học!', icon: 'cap', big: null, tone: 'course' },
}

const COUNTED = /^(STREAK|KP_MAINTAIN|LEVEL|QUESTS)_(\d+)$/

/** Maps a verified share to the text and illustration on its card; an unknown code gets a generic card. */
export function describeShare(share: Pick<PostShare, 'code' | 'value'> | null | undefined): ShareCardContent {
  if (!share) return GENERIC
  const counted = COUNTED.exec(share.code)
  if (counted) {
    const family = FAMILIES[counted[1]]
    const value = share.value ?? Number(counted[2])
    return { text: family.text(value), icon: family.icon, big: String(value), tone: family.tone }
  }
  return MILESTONES[share.code] ?? GENERIC
}
