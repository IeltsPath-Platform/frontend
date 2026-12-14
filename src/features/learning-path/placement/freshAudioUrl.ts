import { learningApi } from '../api'
import { parseAttemptStructure } from '../lib/attemptSnapshot'

/** Premium audio addresses expire: reads the attempt again and returns the current one of a section. */
export async function freshAudioUrl(attemptId: string, sectionId: string) {
  const sections = parseAttemptStructure(await learningApi.getAttemptStructure(attemptId))
  return sections.find((section) => section.id === sectionId)?.snapshot?.audio?.mediaUrl ?? null
}
