import { adminErrorCode, adminErrorMessage } from '../../lib/adminErrors'
import type { TopicOption } from '../../lessons/types'
import type { Course, TopicCreate, TopicUpdate } from '../types'

export function topicError(reason: unknown) {
  return adminErrorCode(reason) === 'TOPIC_SKILL_LOCKED' ? 'Chủ đề đã có bài xuất bản, không đổi kỹ năng được' : adminErrorMessage(reason)
}

export function topicUpdate(topic: TopicOption): TopicUpdate {
  return { parentTopicId: topic.parentTopicId ?? null, name: topic.name, description: topic.description ?? null, sortOrder: topic.sortOrder,
    status: topic.status as Course['status'], bandMin: topic.bandMin ?? null, bandMax: topic.bandMax ?? null,
    skill: topic.skill as TopicCreate['skill'], courseId: topic.courseId }
}

/** The search that lists a topic and its siblings: a top-level topic is ordered inside its course only. */
export function siblingFilters(topic: TopicOption) {
  return topic.parentTopicId ? { parentId: topic.parentTopicId } : { parentId: 'root', courseId: topic.courseId ?? 'unassigned' }
}

/**
 * The ids of every sibling of the topic, in display order, with the topic and its neighbour swapped. A top-level topic
 * shares its order with the other topics of its course; the server needs that whole group.
 */
export function swappedGroup(allTopics: readonly TopicOption[], topic: TopicOption, sibling: TopicOption): string[] {
  const group = allTopics
    .filter((item) => (item.parentTopicId ?? null) === (topic.parentTopicId ?? null)
      && (!!topic.parentTopicId || (item.courseId ?? null) === (topic.courseId ?? null)))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code))
    .map((item) => item.id)
  const first = group.indexOf(topic.id)
  const second = group.indexOf(sibling.id)
  if (first < 0 || second < 0) return group
  group[first] = sibling.id
  group[second] = topic.id
  return group
}

/** The skills in the order a learner sees them; a topic without a skill comes last. */
const SKILL_ORDER = ['LISTENING', 'READING', 'WRITING', 'SPEAKING'] as const

export interface SkillGroup {
  /** The skill, or a stable key for the topics that name none. */
  key: string
  skill: string | null
  topics: TopicOption[]
}

/** Splits the top-level topics into one group per skill that has any, in learner order, then the topics without a skill. */
export function groupTopicsBySkill(topics: readonly TopicOption[]): SkillGroup[] {
  const bySkill = new Map<string, TopicOption[]>()
  for (const topic of topics) {
    const key = topic.skill ?? 'NONE'
    bySkill.set(key, [...(bySkill.get(key) ?? []), topic])
  }
  const known = SKILL_ORDER.filter((skill) => bySkill.has(skill))
  const others = [...bySkill.keys()].filter((key) => key !== 'NONE' && !(SKILL_ORDER as readonly string[]).includes(key)).sort()
  return [...known, ...others, ...(bySkill.has('NONE') ? ['NONE'] : [])]
    .map((key) => ({ key, skill: key === 'NONE' ? null : key, topics: bySkill.get(key)! }))
}

