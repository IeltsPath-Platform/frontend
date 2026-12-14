export type LessonSourceKind = 'PASSAGE' | 'AUDIO'

/** What a lesson of each skill is read or listened to from. Writing and Speaking lessons have no such text. */
const SOURCE_KINDS: Record<string, readonly LessonSourceKind[]> = {
  READING: ['PASSAGE'],
  LISTENING: ['AUDIO'],
  WRITING: [],
  SPEAKING: [],
}

/** The sources an author can add to a lesson of this topic skill; a topic without one skill may need either. */
export function sourceKindsFor(skill: string | null | undefined): readonly LessonSourceKind[] {
  return (skill ? SOURCE_KINDS[skill] : undefined) ?? ['PASSAGE', 'AUDIO']
}
