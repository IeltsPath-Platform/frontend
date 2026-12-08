import { listAllPackages, previewVersion } from '../api/packageApi'

/** A knowledge point with fewer short writing prompts than this is flagged as short of review material. */
export const MIN_PROMPTS_PER_KNOWLEDGE_POINT = 3
const PREVIEW_BATCH = 6

/** One short writing question of a review package, with the knowledge points its checklist proves. */
export interface ReviewPrompt {
  packageId: string
  packageCode: string
  questionVersionId: string
  knowledgePointCodes: string[]
}

export interface ReviewCoverageData {
  /** Review packages (practice sets that belong to no lesson) found for Writing. */
  packageCount: number
  /** Of those, the ones with no published version yet: their prompts are not counted. */
  unpublishedCount: number
  prompts: ReviewPrompt[]
}

export interface KnowledgePointCoverage {
  code: string
  name: string | null
  promptCount: number
  packageCodes: string[]
  short: boolean
}

/** The distinct knowledge point codes of the checklist of a short writing answer spec; null for any other spec. */
export function shortChecklistKnowledgePoints(spec: unknown): string[] | null {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return null
  const answer = spec as Record<string, unknown>
  if (answer.type !== 'ESSAY' || answer.task !== 'SHORT') return null
  const codes = (Array.isArray(answer.checklist) ? answer.checklist : []).flatMap((item): string[] => {
    const code = item && typeof item === 'object' ? (item as Record<string, unknown>).knowledgePointCode : null
    return typeof code === 'string' && code.trim() !== '' ? [code.trim()] : []
  })
  return [...new Set(codes)]
}

/**
 * Reads every standalone Writing review package and the short writing prompts of its published version. The package
 * list cannot yet be filtered by knowledge point, so the checklist of each prompt is read from the package preview.
 */
export async function loadWritingReviewCoverage(signal?: AbortSignal): Promise<ReviewCoverageData> {
  const listed = await listAllPackages({ type: 'PRACTICE_SET', skill: 'WRITING' }, signal)
  const standalone = listed.filter((pkg) => pkg.lessonId === null)
  const published = standalone.filter((pkg) => pkg.currentPublishedVersionId !== null)
  const prompts: ReviewPrompt[] = []
  for (let start = 0; start < published.length; start += PREVIEW_BATCH) {
    const batch = published.slice(start, start + PREVIEW_BATCH)
    const previews = await Promise.all(batch.map((pkg) => previewVersion(pkg.id, pkg.currentPublishedVersionId!, signal)))
    previews.forEach((preview, index) => {
      const pkg = batch[index]!
      for (const answers of preview.answers) {
        for (const item of answers.items) {
          const codes = shortChecklistKnowledgePoints(item.answerSpec)
          if (codes) prompts.push({ packageId: pkg.id, packageCode: pkg.code, questionVersionId: item.questionVersionId, knowledgePointCodes: codes })
        }
      }
    })
  }
  return { packageCount: standalone.length, unpublishedCount: standalone.length - published.length, prompts }
}

/**
 * Prompts per knowledge point, the ones with the fewest first. `knownPoints` lists the knowledge points that should have
 * prompts (code to name), so a point with none still shows up; a point found only in a checklist shows with its code.
 */
export function coverageByKnowledgePoint(prompts: readonly ReviewPrompt[], knownPoints: ReadonlyMap<string, string>): KnowledgePointCoverage[] {
  const found = new Map<string, { questions: Set<string>; packages: Set<string> }>()
  for (const prompt of prompts) {
    for (const code of prompt.knowledgePointCodes) {
      const entry = found.get(code) ?? { questions: new Set<string>(), packages: new Set<string>() }
      entry.questions.add(prompt.questionVersionId)
      entry.packages.add(prompt.packageCode)
      found.set(code, entry)
    }
  }
  const codes = new Set([...knownPoints.keys(), ...found.keys()])
  return [...codes]
    .map((code): KnowledgePointCoverage => {
      const entry = found.get(code)
      const promptCount = entry?.questions.size ?? 0
      return {
        code,
        name: knownPoints.get(code) ?? null,
        promptCount,
        packageCodes: [...(entry?.packages ?? [])].sort(),
        short: promptCount < MIN_PROMPTS_PER_KNOWLEDGE_POINT,
      }
    })
    .sort((left, right) => left.promptCount - right.promptCount || left.code.localeCompare(right.code))
}
