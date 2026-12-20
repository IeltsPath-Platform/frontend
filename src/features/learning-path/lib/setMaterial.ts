import type { Passage } from '~types/learningPath'

/**
 * The class of the frame that keeps a passage or a recording beside the questions. A set whose questions stand on their own
 * has neither, so it is one column: without this the frame keeps an empty half.
 */
export function splitClass(set: { passage?: Passage | null; audio?: { mediaUrl?: string | null } | null }) {
  const hasPassage = Boolean(set.passage && (set.passage.paragraphs.length > 0 || set.passage.title))
  return hasPassage || set.audio?.mediaUrl ? 'lp-split' : 'lp-split lp-split--single'
}
