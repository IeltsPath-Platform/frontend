import type { TopicOption } from '../../lessons/types'
import type { Course } from '../types'

/** Matching courses keep all topics; matching topics keep their ancestors and descendants. */
export function searchCourses(courses: Course[], topics: TopicOption[], query: string) {
  const keyword = query.trim().toLocaleLowerCase('vi')
  if (!keyword) return { courses, topics }
  const matches = (item: { code: string; name: string }) => `${item.code} ${item.name}`.toLocaleLowerCase('vi').includes(keyword)
  const courseIds = new Set(courses.filter(matches).map((course) => course.id))
  const topicIds = new Set(topics.filter((topic) => matches(topic) || (topic.courseId && courseIds.has(topic.courseId))).map((topic) => topic.id))
  const byId = new Map(topics.map((topic) => [topic.id, topic]))
  const visible = new Set(topicIds)
  for (const topic of topics) {
    const chain = new Set([topic.id])
    let parent = topic.parentTopicId
    while (parent && !chain.has(parent)) {
      chain.add(parent)
      parent = byId.get(parent)?.parentTopicId
    }
    if (topicIds.has(topic.id)) for (const id of chain) visible.add(id)
    else if ([...chain].some((id) => topicIds.has(id))) visible.add(topic.id)
  }
  const shownTopics = topics.filter((topic) => visible.has(topic.id))
  const topicCourses = new Set(shownTopics.map((topic) => topic.courseId))
  return { courses: courses.filter((course) => courseIds.has(course.id) || topicCourses.has(course.id)), topics: shownTopics }
}
