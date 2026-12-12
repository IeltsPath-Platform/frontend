import { RUBRIC_BANDS, type Rubric, type RubricCriterion, type RubricRequest } from '../types'

export function rubricRequest(rubric: Rubric): RubricRequest {
  return {
    code: rubric.code, task: rubric.task, version: rubric.version, sourceNote: rubric.sourceNote,
    systemPrompt: rubric.systemPrompt ?? '',
    criteria: rubric.criteria.map((criterion) => ({ code: criterion.code, name: criterion.name, description: criterion.description, sortOrder: criterion.sortOrder, bandDescriptors: criterion.bandDescriptors.map((item) => ({ ...item })) })),
    examples: rubric.examples.map((example) => ({ ...example })),
  }
}

export function rubricDraft(active: Rubric, existing: readonly Rubric[]): RubricRequest {
  return { ...rubricRequest(active), version: Math.max(active.version, ...existing.map((item) => item.version)) + 1 }
}

export const CRITERION_NAMES: Record<RubricCriterion['code'], string> = {
  TA: 'Task Achievement', TR: 'Task Response', CC: 'Coherence and Cohesion', LR: 'Lexical Resource',
  GRA: 'Grammatical Range and Accuracy', FC: 'Fluency and Coherence', PR: 'Pronunciation',
}

/** The criteria a rubric of this task is made of; authors word them but do not choose them. */
export function taskCriteria(task: Rubric['task']): RubricCriterion['code'][] {
  if (task === 'SPEAKING') return ['FC', 'LR', 'GRA', 'PR']
  return [task === 'TASK_1' ? 'TA' : 'TR', 'CC', 'LR', 'GRA']
}

/** The bands every criterion needs before the rubric can be activated. */
export function requiredBands(task: Rubric['task']): number[] {
  return task === 'SPEAKING' ? RUBRIC_BANDS : RUBRIC_BANDS.filter((band) => band >= 4)
}

export function activationProblem(rubric: RubricRequest): string | null {
  const speaking = rubric.task === 'SPEAKING'
  const expected = taskCriteria(rubric.task)
  if (rubric.criteria.length !== 4 || !expected.every((code) => rubric.criteria.some((item) => item.code === code))) {
    return speaking ? 'Để kích hoạt, cần đủ FC, LR, GRA và PR.' : `Để kích hoạt, cần đúng các tiêu chí ${expected.join(', ')}.`
  }
  // A Writing rubric may also describe bands below 4.0, so only the required ones are checked.
  const required = requiredBands(rubric.task)
  if (rubric.criteria.some((criterion) => required.some((band) => !criterion.bandDescriptors.some((item) => item.band === band)))) {
    return speaking ? 'Để kích hoạt rubric Speaking, mỗi tiêu chí cần đủ mô tả band 0,0 đến 9,0 theo bước 0,5.' : 'Để kích hoạt, mỗi tiêu chí cần đủ mô tả band 4,0 đến 9,0 theo bước 0,5.'
  }
  return null
}
