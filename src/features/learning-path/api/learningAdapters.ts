import type {
  AnswerInput,
  AssessmentAttempt,
  AttemptItemResponse,
  AttemptResult,
  AttemptStructure,
  LessonBlock,
  LessonCompletionResult,
  LessonDetail,
  LessonExerciseResult,
  LessonStatus,
  PracticeTestMilestone,
  Question,
  QuestionResult,
  ReviewDetail,
  ReviewRef,
  ReviewStatus,
  ReviewSubmissionResult,
  ReviewWriting,
  SaveItemResponseRequest,
  StartAttemptRequest,
  TestAssignment,
  TestStatus,
  TopicLessonsResponse,
  CourseSummary,
  CourseUnlockTarget,
  EssayBlockData,
  EssayBlockTask,
  EssayChecklistResult,
  EssayKnowledgeJudgment,
  EssayStudyPoint,
  ShortWritingFormat,
  TopicStatus,
  TopicSummary,
} from '~types/learningPath'
import { mapErrorHint, type ErrorHintDto } from './errorHint'

/** Wire DTOs — backend/docs/contracts/lesson-learning-v1.md */

export type TopicSummaryDto = {
  topicId: string
  code: string
  name: string
  description?: string | null
  sequenceOrder: number
  status: TopicStatus
  completedLessonCount: number
  totalLessonCount: number
  accessLevel?: 'FREE' | 'PREMIUM'
  skill?: string | null
  course?: { courseId: string; code: string; name: string; bandLevel: number; coverImageUrl?: string | null; bannerImageUrl?: string | null; description?: string | null } | null
}

export type CourseSummaryDto = {
  courseId: string
  code: string
  name: string
  bandLevel: number
  coverImageUrl?: string | null
  bannerImageUrl?: string | null
  description?: string | null
  topicCount: number
  passedTopicCount: number
  completedLessonCount?: number
  totalLessonCount?: number
  lastStudiedAt?: string | null
  recommended: boolean
  testStatus: TestStatus
  skillPrices?: Partial<Record<'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING', number>>
  comboUnlockPoints?: number | null
  unlockedSkills?: Array<'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING'>
  comboUnlocked?: boolean
  comboPayablePoints?: number | null
  availableSkills?: Array<'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING'>
  premium?: boolean
  free?: boolean
}

export type CourseUnlockDto = {
  courseId: string
  target: CourseUnlockTarget
  pointCost: number
  status: 'ACTIVE' | 'PENDING' | 'CANCELLED'
  ledgerEntryId: string | null
}

export type LessonSummaryDto = {
  lessonId: string
  code: string
  title: string
  sortOrder: number
  status: LessonStatus
  practiceStatus?: 'LOCKED' | 'REQUIRED' | 'PASSED' | null
  practicePassReason?: string | null
  estimatedMinutes?: number | null
  blockingReviewId?: string | null
  paywall?: boolean
  freePreview?: boolean
}

export type TopicLessonsDto = {
  topicId: string
  lessons: LessonSummaryDto[]
  testStatus: TestStatus
  skill?: 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING' | null
  skills?: Array<'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING'>
  hasTopicTest?: boolean
}

export type QuestionOptionDto = {
  optionKey: string
  content: string
  sortOrder: number
}

export type QuestionDto = {
  questionVersionId: string
  sortOrder: number
  stem: string
  options: QuestionOptionDto[] | null
  hint?: string | null
}

export type LessonBlockDto = {
  blockId: string
  blockType: string
  blockKind?: string
  sortOrder: number
  /** The Markdown of a `TEXT` block. */
  textContent?: string | null
  asset?: {
    assetType: string
    textContent?: string | null
    mediaUrl?: string | null
    durationSeconds?: number | null
    transcript?: string | null
  } | null
  vocabularySenseIds?: string[] | null
  passed?: boolean
  questions?: QuestionDto[] | null
  solutions?: Array<{ questionVersionId: string; correctAnswer: string; explanation?: string }> | null
  /** The prompt of a writing block (`blockKind = ESSAY`). */
  question?: EssayQuestionDto | null
  latestSubmission?: { id: string; status: string; overallBand?: number | null; passed?: boolean | null; examinerFallbackAvailable?: boolean } | null
  sampleAnswer?: string | null
}

export type EssayQuestionDto = {
  questionVersionId: string
  stem: string
  task?: string | null
  format?: string | null
  minWords?: number | null
  maxWords?: number | null
  passBand?: number | null
  checklist?: Array<{ code: string; criterion: string }> | null
  images?: Array<{ mediaUrl: string; altText?: string | null }> | null
}

export type LessonDetailDto = {
  lessonId: string
  topicId: string
  code: string
  title: string
  summary?: string | null
  sortOrder: number
  status: LessonStatus
  blocks?: LessonBlockDto[]
}

export type LessonExerciseResultDto = {
  blockPassed: boolean
  lessonCompleted: boolean
  results: Array<{
    questionVersionId: string
    correct: boolean
    correctAnswer?: string
    explanation?: string
    hint?: string | null
    error?: ErrorHintDto | null
  }>
  gamification?: GamificationDto | null
}

export type LessonCompletionDto = {
  lessonId: string
  status: 'COMPLETED'
}

export type ReviewRefDto = {
  reviewId: string
  lessonId: string
  knowledgePointId: string
  sourcePackageId?: string | null
  blocking?: boolean
}

export type ReviewSetDto = {
  reviewSetId: string
  packageId: string
  packageVersionId: string
  passage?: string | { title?: string; paragraphs?: Array<{ label?: string | null; text: string }> }
  audio?: { mediaUrl: string; durationSeconds?: number | null } | null
  questions: QuestionDto[]
}

export type ReviewDetailDto = {
  reviewId: string
  reviewStatus: ReviewStatus
  lessonId: string
  theory: string[]
  set: ReviewSetDto | null
  /** Quick-check questions of the theory step; empty at the practice step. */
  quickCheck?: QuestionDto[] | null
  stage?: 'PRACTICE' | 'THEORY'
  theoryReason?: string | null
  theoryScope?: string | null
  failedSets?: number
  maxFailedSets?: number | null
  knowledgePointId?: string
  skill?: string
  blocking?: boolean
  triggerKind?: string | null
  errorTrap?: ErrorHintDto | null
  state?: 'ACTIVE' | 'DIAGNOSING' | 'WAITING_ON_PREREQUISITES'
  diagnosticSessionId?: string | null
  waitingOnReviewIds?: string[] | null
  /** Writing criterion reviews only. */
  writing?: ReviewWritingDto | null
}

export type ReviewWritingDto = {
  attempt?: PracticeAttemptViewDto | null
  failedSentence?: { excerpt?: string | null; reason?: string | null; fix?: string | null } | null
  failedEssay?: { submissionId: string; prompt: string; checklist?: Array<{ code: string; criterion: string }> | null } | null
}

/** `gamification` of a submission response; the hearts fields are null or absent for a submission that costs no hearts. */
export type GamificationDto = {
  xpEarned: number
  xpCapped?: boolean
  totalXp: number
  level: number
  leveledUp?: boolean
  heartsLost?: number | null
  heartsRemaining?: number | null
  nextHeartAt?: string | null
}

export function mapGamification(dto: GamificationDto | null | undefined): import('~types/learningPath').GamificationSummary | null {
  if (!dto) return null
  return {
    xpEarned: dto.xpEarned,
    xpCapped: dto.xpCapped === true,
    totalXp: dto.totalXp,
    level: dto.level,
    leveledUp: dto.leveledUp === true,
    heartsLost: dto.heartsLost ?? null,
    heartsRemaining: dto.heartsRemaining ?? null,
    nextHeartAt: dto.nextHeartAt ?? null,
  }
}

export type ReviewSubmissionResultDto = {
  reviewStatus: ReviewStatus
  stage?: 'PRACTICE' | 'THEORY'
  failedSets?: number
  /** Whether the review still blocks after the set; absent in answers saved before this field existed. */
  blocking?: boolean | null
  /** Writing reviews: the first graded essay of the prompt passed. */
  setPassed?: boolean
  gamification?: GamificationDto | null
  results: Array<{
    questionVersionId: string
    correct: boolean
    correctAnswer?: string
    explanation?: string
    error?: ErrorHintDto | null
  }>
}

export type TheoryCheckResultDto = {
  reviewId: string
  correct: number
  total: number
  stage: 'PRACTICE' | 'THEORY'
  results: Array<{
    questionVersionId: string
    correct: boolean
    correctAnswer?: string
    explanation?: string
    hint?: string | null
    error?: ErrorHintDto | null
  }>
}

export type PracticeSetItemDto = {
  packageId: string
  code: string
  title: string
  questionCount: number
  accessLevel: string
  status: string
  bestPercent: number | null
  lastAttemptId: string | null
  revealed: boolean
  skills?: string[]
}

export type LessonPracticeSetsDto = {
  lessonId: string
  skill: string
  lessonCompleted: boolean
  practiceStatus: 'LOCKED' | 'REQUIRED' | 'PASSED'
  practicePassReason: string | null
  items: PracticeSetItemDto[]
}

export type PracticeAttemptViewDto = {
  attemptId: string
  packageId: string
  packageVersionId: string
  passage?: string | { title?: string; paragraphs?: Array<{ label?: string | null; text: string }> } | null
  audio?: { mediaUrl: string; durationSeconds?: number | null; transcript?: string | null } | null
  questions: QuestionDto[]
  /** Essays live in the sections, next to the passage they belong to; there is no top-level list. */
  sections?: Array<{ essays?: PracticeEssayDto[]; recorded?: PracticeRecordedDto[] }>
}

export type PracticeRecordedDto = {
  questionVersionId: string
  sortOrder: number
  stem: string
  durationSeconds?: number | null
  passBand?: number | null
  latestSubmission?: { id: string; status: string; overallBand?: number | null; passed?: boolean | null; examinerFallbackAvailable?: boolean } | null
}

export type PracticeEssayDto = {
  questionVersionId: string
  sortOrder: number
  stem: string
  task?: string | null
  minWords?: number | null
  passBand?: number | null
  guide?: string | null
  images?: Array<{ mediaUrl: string; altText?: string | null }> | null
  sampleAnswer?: string | null
  /** Short writing prompts only (`task = SHORT`). */
  format?: string | null
  maxWords?: number | null
  checklist?: Array<{ code: string; criterion: string }> | null
  latestSubmission?: { id: string; status: string; overallBand?: number | null; passed?: boolean | null; examinerFallbackAvailable?: boolean } | null
}

export type EssayKnowledgeJudgmentDto = {
  knowledgePointId?: string
  code?: string | null
  name?: string | null
  judgment?: string
  excerpt?: string | null
  reason?: string | null
}

export type EssayStudyPointDto = {
  kind?: string
  criterionCode?: string | null
  band?: number | null
  knowledgePointId?: string | null
  code?: string | null
  name?: string | null
  title?: string | null
  reason?: string | null
  excerpt?: string | null
  practiceKnowledgePointId?: string | null
}

export type EssayChecklistResultDto = {
  code: string
  criterion?: string | null
  judgment?: string
  excerpt?: string | null
  reason?: string | null
  fix?: string | null
  knowledgePointId?: string | null
  required?: boolean | null
}

export type EssayGradeDto = {
  submissionId: string
  status: string
  essayText?: string | null
  /** Short writing only; one item per checklist entry. */
  checklist?: EssayChecklistResultDto[]
  rewrite?: string | null
  countsForMastery?: boolean | null
  wordCount?: number | null
  overallBand?: number | null
  passed?: boolean | null
  criteria?: Array<{
    code: string
    band: number
    strengths?: string[]
    improvements?: string[]
    knowledgePointJudgments?: EssayKnowledgeJudgmentDto[]
  }>
  /** The judgments of the knowledge points the question itself practises; absent for older grades. */
  taskKnowledgePointJudgments?: EssayKnowledgeJudgmentDto[]
  corrections?: Array<{ excerpt: string; suggestion: string; category?: string | null; certainty?: string | null }>
  studyPoints?: EssayStudyPointDto[]
  summary?: string | null
  pointsCharged?: number | null
  sampleAnswer?: string | null
}

export type PracticeSubmissionResultDto = {
  attemptId: string
  correct: number
  total: number
  percent: number
  passed: boolean
  countedAsEvidence: boolean
  results: Array<{
    questionVersionId: string
    correct: boolean
    correctAnswer?: string
    explanation?: string
    hint?: string | null
    error?: ErrorHintDto | null
    /** What the learner wrote; absent from a set submitted before it was kept. */
    submittedAnswer?: string | null
  }>
  reviewsCreated?: Array<{ reviewId: string; knowledgePointId: string; stage?: string; blocking?: boolean }>
  gamification?: GamificationDto | null
}

export type TestAssignmentDto = {
  assignmentId: string
  packageId: string
  packageVersionId: string
}

export type PracticeTestMilestoneDto = {
  packageId: string
  packageVersionId: string
  code: string
  title: string
  afterTopicSequence: number
  status: 'LOCKED' | 'AVAILABLE' | 'DONE'
  percent?: number | null
  awaitingExaminer?: boolean
}

export type LearnerAttemptResultDto = {
  awaitingExaminer?: boolean
  id: string
  attemptId: string
  status?: string
  score: number
  maxScore: number
  percent: number
  items: Array<{
    attemptItemId: string
    questionVersionId: string
    correct: boolean | null
    examinerReview?: import('~types/learningPath').TestExaminerReview | null
  }>
  solutions?: Array<{
    questionVersionId: string
    correctAnswer?: string
    explanation?: string
  }>
}

export function mapQuestion(dto: QuestionDto): Question {
  return {
    id: dto.questionVersionId,
    number: dto.sortOrder,
    prompt: dto.stem,
    options: dto.options
      ? [...dto.options]
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((option) => ({ value: option.optionKey, label: option.content }))
      : null,
    hint: dto.hint ?? null,
  }
}

export function mapQuestionResult(dto: {
  questionVersionId: string
  correct: boolean
  correctAnswer?: string
  explanation?: string
  hint?: string | null
  error?: ErrorHintDto | null
  submittedAnswer?: string | null
}): QuestionResult {
  const error = mapErrorHint(dto.error)
  return {
    questionId: dto.questionVersionId,
    correct: dto.correct,
    ...(dto.submittedAnswer ? { submittedAnswer: dto.submittedAnswer } : {}),
    ...(dto.correctAnswer !== undefined ? { correctAnswer: dto.correctAnswer } : {}),
    ...(dto.explanation !== undefined ? { explanation: dto.explanation } : {}),
    hint: dto.hint ?? null,
    ...(error ? { error } : {}),
  }
}

export function mapCourseSummary(dto: CourseSummaryDto): CourseSummary {
  return {
    id: dto.courseId,
    code: dto.code,
    title: dto.name,
    coverImageUrl: dto.coverImageUrl ?? null,
    bannerImageUrl: dto.bannerImageUrl ?? null,
    description: dto.description ?? null,
    bandLevel: Number(dto.bandLevel),
    topicCount: dto.topicCount,
    passedTopicCount: dto.passedTopicCount,
    completedLessons: dto.completedLessonCount ?? 0,
    totalLessons: dto.totalLessonCount ?? 0,
    lastStudiedAt: dto.lastStudiedAt ?? null,
    recommended: dto.recommended,
    testStatus: dto.testStatus,
    skillUnlockPoints: dto.skillPrices ?? {},
    comboUnlockPoints: dto.comboUnlockPoints ?? null,
    unlockedSkills: dto.unlockedSkills ?? [],
    comboUnlocked: dto.comboUnlocked ?? false,
    comboPayablePoints: dto.comboPayablePoints ?? null,
    availableSkills: dto.availableSkills ?? [],
    premium: dto.premium ?? false,
    free: dto.free ?? false,
  }
}

export function mapTopicSummary(dto: TopicSummaryDto): TopicSummary {
  return {
    id: dto.topicId,
    course: dto.course
      ? {
          id: dto.course.courseId, code: dto.course.code, title: dto.course.name, bandLevel: Number(dto.course.bandLevel),
          coverImageUrl: dto.course.coverImageUrl ?? null, bannerImageUrl: dto.course.bannerImageUrl ?? null, description: dto.course.description ?? null,
        }
      : null,
    code: dto.code,
    title: dto.name,
    description: dto.description?.trim() ?? '',
    sequenceOrder: dto.sequenceOrder,
    status: dto.status,
    completedLessons: dto.completedLessonCount,
    totalLessons: dto.totalLessonCount,
    lockedReason: dto.status === 'LOCKED'
      ? 'Hoàn thành chặng trước để mở khóa.'
        : null,
    skill: dto.skill ?? null,
    accessLevel: dto.accessLevel ?? null,
  }
}

export function mapTopicLessons(dto: TopicLessonsDto, topic: TopicSummary): TopicLessonsResponse {
  const lessons = dto.lessons.map((lesson, index) => ({
    id: lesson.lessonId,
    title: lesson.title,
    sortOrder: lesson.sortOrder,
    status: lesson.status,
    estimatedMinutes: lesson.estimatedMinutes ?? null,
    lockedReason: lesson.status !== 'LOCKED' ? null
      : topic.status === 'LOCKED' ? 'Hoàn thành chặng trước để mở.'
      : lesson.blockingReviewId ? 'Mở sau khi hoàn thành bài ôn.'
        : dto.lessons[index - 1]?.practiceStatus === 'REQUIRED' ? 'Đạt phần Luyện tập của bài trước để mở.'
          : 'Hoàn thành bài trước để mở.',
    blockingReviewId: lesson.blockingReviewId ?? null,
    practiceStatus: lesson.practiceStatus ?? null,
    practicePassReason: lesson.practicePassReason ?? null,
    paywall: lesson.paywall ?? false,
    freePreview: lesson.freePreview ?? false,
  }))
  const completed = lessons.filter((lesson) => lesson.status === 'COMPLETED').length
  return {
    topic: {
      ...topic,
      completedLessons: completed,
      totalLessons: lessons.length,
    },
    lessons,
    finalTest: {
      title: 'Bài kiểm tra cuối topic',
      testStatus: dto.testStatus,
      questionCount: 0,
      lastPercent: null,
    },
    pendingReviews: [],
  }
}

/** Preserves the lesson content used by its vocabulary and exercise sections; text and essays use other views. */
export function mapLessonBlocks(blocks: LessonBlockDto[] | undefined): LessonBlock[] {
  const mapped: LessonBlock[] = []
  let exerciseNumber = 0
  for (const block of [...(blocks ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)) {
    if (block.blockType === 'VOCABULARY') {
      mapped.push({
        id: block.blockId,
        sortOrder: block.sortOrder,
        type: 'VOCABULARY',
        vocabularySenseIds: block.vocabularySenseIds ?? [],
      })
    } else if (block.blockType === 'TEXT') {
      // Lecture text; an empty one has nothing to show.
      if (block.textContent?.trim()) mapped.push({ id: block.blockId, sortOrder: block.sortOrder, type: 'TEXT', text: block.textContent })
    } else if (block.blockType === 'ASSET' && block.asset?.assetType === 'PASSAGE') {
      mapped.push({
        id: block.blockId,
        sortOrder: block.sortOrder,
        type: 'ASSET',
        assetType: 'PASSAGE',
        mediaUrl: null,
        ...mapPassageField(block.asset.textContent),
      })
    } else if (block.blockType === 'ASSET' && block.asset?.assetType === 'AUDIO' && block.asset.mediaUrl) {
      mapped.push({
        id: block.blockId,
        sortOrder: block.sortOrder,
        type: 'ASSET',
        assetType: 'AUDIO',
        mediaUrl: block.asset.mediaUrl,
        durationSeconds: block.asset.durationSeconds ?? null,
        transcript: block.asset.transcript ?? null,
      })
    } else if (block.blockType === 'EXERCISE' && (block.blockKind ?? 'EXERCISE') === 'EXERCISE' && block.questions) {
      exerciseNumber += 1
      const solutions = block.passed && block.solutions
        ? block.solutions.map((solution) => mapQuestionResult({
          questionVersionId: solution.questionVersionId,
          correct: true,
          correctAnswer: solution.correctAnswer,
          explanation: solution.explanation,
        }))
        : null
      mapped.push({
        id: block.blockId,
        sortOrder: block.sortOrder,
        type: 'EXERCISE',
        blockKind: 'EXERCISE',
        title: `Bài tập ${exerciseNumber}`,
        instructions: 'Trả lời mọi câu hỏi. Cần đúng từ 70% số câu để đạt.',
        knowledgePointCode: '',
        questions: [...block.questions].sort((a, b) => a.sortOrder - b.sortOrder).map(mapQuestion),
        state: block.passed ? 'PASSED' : 'NOT_ATTEMPTED',
        // A passed block shows its answers again; the server keeps no copy of what was typed, so the key stands in.
        savedAnswers: solutions
          ? Object.fromEntries(solutions.map((solution) => [solution.questionId, solution.correctAnswer ?? '']))
          : null,
        solutions,
      })
    } else if (block.blockType === 'EXERCISE' && block.blockKind === 'ESSAY' && block.question) {
      mapped.push(mapEssayBlock(block, block.question))
    }
  }
  return mapped
}

const SHORT_FORMATS: readonly ShortWritingFormat[] = ['PARAGRAPH', 'REWRITE', 'CORRECT', 'OUTLINE', 'COMPLETE']

function mapEssayBlock(block: LessonBlockDto, question: EssayQuestionDto): EssayBlockData {
  const task: EssayBlockTask = question.task === 'SHORT' || question.task === 'TASK_1' ? question.task : 'TASK_2'
  const format = SHORT_FORMATS.find((candidate) => candidate === question.format) ?? null
  return {
    id: block.blockId,
    sortOrder: block.sortOrder,
    type: 'ESSAY',
    questionVersionId: question.questionVersionId,
    prompt: question.stem,
    task,
    format: task === 'SHORT' ? format : null,
    minWords: question.minWords ?? null,
    maxWords: question.maxWords ?? null,
    passBand: question.passBand ?? null,
    checklist: (question.checklist ?? []).map((item) => ({ code: item.code, criterion: item.criterion })),
    images: (question.images ?? []).map((image) => ({ mediaUrl: image.mediaUrl, altText: image.altText ?? null })),
    sampleAnswer: block.sampleAnswer ?? null,
    latest: block.latestSubmission
      ? {
          id: block.latestSubmission.id,
          status: block.latestSubmission.status,
          overallBand: block.latestSubmission.overallBand ?? null,
          passed: block.latestSubmission.passed ?? null,
          examinerFallbackAvailable: block.latestSubmission.examinerFallbackAvailable,
        }
      : null,
  }
}

export function mapLessonExerciseResult(dto: LessonExerciseResultDto): LessonExerciseResult {
  return {
    blockPassed: dto.blockPassed,
    lessonCompleted: dto.lessonCompleted,
    results: dto.results.map(mapQuestionResult),
    gamification: mapGamification(dto.gamification),
  }
}

export function mapLessonDetail(dto: LessonDetailDto, topicTitle: string): LessonDetail {
  return {
    id: dto.lessonId,
    topicId: dto.topicId,
    topicTitle,
    title: dto.title,
    sortOrder: dto.sortOrder,
    status: dto.status,
    nextLessonId: null,
    pendingReviews: [],
    blocks: mapLessonBlocks(dto.blocks),
  }
}

export function mapLessonCompletion(dto: LessonCompletionDto): LessonCompletionResult {
  return {
    lessonCompleted: dto.status === 'COMPLETED',
    nextLessonId: null,
    pendingReviews: [],
  }
}

export function mapReviewRef(dto: ReviewRefDto): ReviewRef {
  return {
    reviewId: dto.reviewId,
    lessonId: dto.lessonId,
    blocking: dto.blocking ?? true,
    sourcePackageId: dto.sourcePackageId ?? null,
    knowledgePointCode: dto.knowledgePointId.slice(0, 8),
    knowledgePointTitle: dto.blocking === false ? 'Bài ôn tự chọn' : 'Bài ôn bắt buộc',
  }
}

/**
 * A passage sent as plain text keeps one paragraph per line. A paragraph that opens with a capital letter and a dot
 * ("A. Desert plants…") gets that letter as its label, the way IELTS passages name their paragraphs.
 */
export function splitPassage(text: string) {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const label = /^([A-Z])\.\s+/.exec(line)
    return label ? { label: label[1], text: line.slice(label[0].length) } : { label: null, text: line }
  })
}

export function mapPassageField(
  passage?: string | { title?: string; paragraphs?: Array<{ label?: string | null; text: string }> } | null,
) {
  if (!passage) return { title: '', paragraphs: [] as Array<{ label: string | null; text: string }> }
  if (typeof passage === 'string') return { title: '', paragraphs: splitPassage(passage) }
  return {
    title: passage.title ?? '',
    paragraphs: (passage.paragraphs ?? []).map((paragraph) => ({
      label: paragraph.label ?? null,
      text: paragraph.text,
    })),
  }
}

export function mapReviewDetail(dto: ReviewDetailDto, topicId: string): ReviewDetail {
  const theory = dto.theory ?? []
  const failedSets = dto.failedSets ?? 0
  const maxFailedSets = dto.maxFailedSets ?? null
  const stage = dto.stage ?? (dto.set ? 'PRACTICE' : 'THEORY')
  const errorTrap = mapErrorHint(dto.errorTrap)

  const set = dto.set
    ? {
        setId: dto.set.reviewSetId,
        packageCode: dto.set.packageId.slice(0, 8),
        attemptNumber: maxFailedSets === null ? failedSets + 1 : Math.min(failedSets + 1, maxFailedSets),
        maxAttempts: maxFailedSets,
        passage: mapPassageField(dto.set.passage),
        audio: dto.set.audio?.mediaUrl
          ? {
              mediaUrl: dto.set.audio.mediaUrl,
              durationSeconds: dto.set.audio.durationSeconds ?? null,
              transcript: null,
            }
          : null,
        questions: dto.set.questions.map(mapQuestion),
      }
    : null

  return {
    reviewId: dto.reviewId,
    topicId,
    status: dto.reviewStatus,
    stage,
    knowledgePoint: {
      code: dto.knowledgePointId?.slice(0, 8) ?? 'KP',
      title: 'Ôn kiến thức',
    },
    sourceLessonTitle: 'Bài học trước',
    theory,
    quickCheck: (dto.quickCheck ?? []).map(mapQuestion),
    set,
    failedSets,
    maxFailedSets,
    theoryReason: dto.theoryReason ?? null,
    resumeLessonId: dto.lessonId,
    ...(dto.blocking === undefined ? {} : { blocking: dto.blocking }),
    ...(dto.triggerKind === undefined ? {} : { triggerKind: dto.triggerKind }),
    ...(errorTrap ? { errorTrap } : {}),
    state: dto.state ?? 'ACTIVE',
    diagnosticSessionId: dto.diagnosticSessionId ?? null,
    waitingOnReviewIds: dto.waitingOnReviewIds ?? [],
    theoryScope: dto.theoryScope ?? null,
    ...(dto.writing ? { writing: mapReviewWriting(dto.writing) } : {}),
    skill: dto.skill ?? null,
  }
}

/** The excerpt is what the whole reminder rests on, so a failed sentence without one is dropped. */
export function mapReviewWriting(dto: ReviewWritingDto): ReviewWriting {
  const excerpt = dto.failedSentence?.excerpt?.trim() ?? ''
  return {
    attempt: dto.attempt ? mapPracticeAttemptView(dto.attempt) : null,
    ...(dto.failedEssay
      ? { failedEssay: { ...dto.failedEssay, checklist: dto.failedEssay.checklist ?? [] } }
      : {}),
    failedSentence: excerpt
      ? {
          excerpt,
          reason: dto.failedSentence?.reason?.trim() || null,
          fix: dto.failedSentence?.fix?.trim() || null,
        }
      : null,
  }
}

export function mapLessonPracticeSets(dto: LessonPracticeSetsDto): import('~types/learningPath').LessonPracticeSets {
  return {
    lessonId: dto.lessonId,
    skill: dto.skill,
    lessonCompleted: dto.lessonCompleted,
    practiceStatus: dto.practiceStatus,
    practicePassReason: dto.practicePassReason,
    items: dto.items.map((item) => ({
      packageId: item.packageId,
      code: item.code,
      title: item.title,
      questionCount: item.questionCount,
      accessLevel: item.accessLevel,
      status: item.status as import('~types/learningPath').PracticeSetItemStatus,
      bestPercent: item.bestPercent,
      lastAttemptId: item.lastAttemptId,
      revealed: item.revealed,
      skills: item.skills,
    })),
  }
}

function mapPracticeRecorded(dto: PracticeRecordedDto): import('~types/learningPath').PracticeRecorded {
  return {
    id: dto.questionVersionId,
    number: dto.sortOrder,
    prompt: dto.stem,
    durationSeconds: dto.durationSeconds ?? null,
    passBand: dto.passBand ?? null,
    latest: dto.latestSubmission
      ? {
          id: dto.latestSubmission.id,
          status: dto.latestSubmission.status,
          overallBand: dto.latestSubmission.overallBand ?? null,
          passed: dto.latestSubmission.passed ?? null,
          examinerFallbackAvailable: dto.latestSubmission.examinerFallbackAvailable,
        }
      : null,
  }
}

function mapPracticeEssay(dto: PracticeEssayDto): import('~types/learningPath').PracticeEssay {
  return {
    id: dto.questionVersionId,
    number: dto.sortOrder,
    prompt: dto.stem,
    task: dto.task === 'TASK_1' || dto.task === 'TASK_2' ? dto.task : null,
    minWords: dto.minWords ?? null,
    passBand: dto.passBand ?? null,
    guide: dto.guide ?? null,
    images: (dto.images ?? []).map((image) => ({ mediaUrl: image.mediaUrl, altText: image.altText ?? null })),
    sampleAnswer: dto.sampleAnswer ?? null,
    ...(dto.task === 'SHORT'
      ? {
          short: true,
          format: SHORT_FORMATS.find((candidate) => candidate === dto.format) ?? null,
          maxWords: dto.maxWords ?? null,
          checklist: (dto.checklist ?? []).map((item) => ({ code: item.code, criterion: item.criterion })),
        }
      : {}),
    latest: dto.latestSubmission
      ? {
          id: dto.latestSubmission.id,
          status: dto.latestSubmission.status,
          overallBand: dto.latestSubmission.overallBand ?? null,
          passed: dto.latestSubmission.passed ?? null,
          examinerFallbackAvailable: dto.latestSubmission.examinerFallbackAvailable,
        }
      : null,
  }
}

/** A judgment of a knowledge point; one without a point id cannot be shown against anything and is dropped. */
export function mapKnowledgeJudgments(items: EssayKnowledgeJudgmentDto[] | null | undefined): EssayKnowledgeJudgment[] {
  return (items ?? [])
    .filter((item) => Boolean(item.knowledgePointId))
    .map((item) => ({
      knowledgePointId: item.knowledgePointId!,
      code: item.code ?? null,
      name: item.name ?? null,
      judgment: item.judgment === 'PASS' || item.judgment === 'FAIL' ? item.judgment : 'NOT_ASSESSED',
      excerpt: item.excerpt ?? null,
      reason: item.reason ?? null,
    }))
}

/** What the learner should study after an essay: weak criteria, failed knowledge points and the grader's focus notes. */
export function mapStudyPoints(items: EssayStudyPointDto[] | null | undefined): EssayStudyPoint[] {
  return (items ?? []).map((point): EssayStudyPoint => ({
    kind: point.kind === 'CRITERION' || point.kind === 'KNOWLEDGE_POINT' ? point.kind : 'AI',
    criterionCode: point.criterionCode ?? null,
    band: point.band ?? null,
    knowledgePointId: point.knowledgePointId ?? null,
    code: point.code ?? null,
    name: point.name ?? null,
    title: point.title ?? null,
    reason: point.reason ?? null,
    excerpt: point.excerpt ?? null,
    practiceKnowledgePointId: point.practiceKnowledgePointId ?? null,
  })).filter((point) => point.kind === 'CRITERION' || point.kind === 'KNOWLEDGE_POINT'
    ? Boolean(point.knowledgePointId)
    : Boolean(point.title?.trim()))
}

/** An item of a short answer's checklist; one without a code cannot be matched to the prompt and is dropped. */
export function mapChecklistResults(items: EssayChecklistResultDto[] | null | undefined): EssayChecklistResult[] {
  return (items ?? [])
    .filter((item) => Boolean(item.code))
    .map((item) => ({
      code: item.code,
      criterion: item.criterion ?? null,
      judgment: item.judgment === 'PASS' || item.judgment === 'FAIL' ? item.judgment : 'NOT_ASSESSED',
      excerpt: item.excerpt ?? null,
      reason: item.reason ?? null,
      fix: item.fix ?? null,
      knowledgePointId: item.knowledgePointId ?? null,
      ...(item.required === false ? { required: false } : {}),
    }))
}

export function mapEssayGrade(dto: EssayGradeDto): import('~types/learningPath').EssayGrade {
  return {
    submissionId: dto.submissionId,
    status: dto.status,
    ...(dto.essayText === undefined ? {} : { essayText: dto.essayText }),
    ...(dto.checklist === undefined ? {} : { checklist: mapChecklistResults(dto.checklist) }),
    ...(dto.rewrite === undefined ? {} : { rewrite: dto.rewrite }),
    ...(dto.countsForMastery === undefined ? {} : { countsForMastery: dto.countsForMastery }),
    wordCount: dto.wordCount ?? null,
    overallBand: dto.overallBand ?? null,
    passed: dto.passed ?? null,
    criteria: (dto.criteria ?? []).map((criterion) => ({
      code: criterion.code,
      band: criterion.band,
      strengths: criterion.strengths ?? [],
      improvements: criterion.improvements ?? [],
      knowledgePointJudgments: mapKnowledgeJudgments(criterion.knowledgePointJudgments),
    })),
    corrections: (dto.corrections ?? []).map((correction) => ({
      excerpt: correction.excerpt,
      suggestion: correction.suggestion,
      category: correction.category ?? null,
      certainty: correction.certainty ?? null,
    })),
    taskKnowledgePointJudgments: mapKnowledgeJudgments(dto.taskKnowledgePointJudgments),
    studyPoints: mapStudyPoints(dto.studyPoints),
    summary: dto.summary ?? null,
    pointsCharged: dto.pointsCharged ?? null,
    sampleAnswer: dto.sampleAnswer ?? null,
  }
}

export function mapPracticeAttemptView(dto: PracticeAttemptViewDto): import('~types/learningPath').PracticeAttemptView {
  return {
    attemptId: dto.attemptId,
    packageId: dto.packageId,
    packageVersionId: dto.packageVersionId,
    passage: dto.passage ? mapPassageField(dto.passage) : null,
    audio: dto.audio?.mediaUrl
      ? {
          mediaUrl: dto.audio.mediaUrl,
          durationSeconds: dto.audio.durationSeconds ?? null,
          transcript: dto.audio.transcript ?? null,
        }
      : null,
    questions: (dto.questions ?? []).map(mapQuestion),
    essays: (dto.sections ?? [])
      .flatMap((section) => [...(section.essays ?? [])].sort((a, b) => a.sortOrder - b.sortOrder))
      .map(mapPracticeEssay),
    recorded: (dto.sections ?? [])
      .flatMap((section) => [...(section.recorded ?? [])].sort((a, b) => a.sortOrder - b.sortOrder))
      .map(mapPracticeRecorded),
  }
}

export function mapPracticeSubmission(dto: PracticeSubmissionResultDto): import('~types/learningPath').PracticeSubmissionResult {
  return {
    attemptId: dto.attemptId,
    correct: dto.correct,
    total: dto.total,
    percent: dto.percent,
    passed: dto.passed,
    countedAsEvidence: dto.countedAsEvidence,
    results: dto.results.map(mapQuestionResult),
    reviewsCreated: (dto.reviewsCreated ?? []).map((review) => ({
      reviewId: review.reviewId,
      knowledgePointId: review.knowledgePointId,
      stage: (review.stage === 'THEORY' ? 'THEORY' : 'PRACTICE') as import('~types/learningPath').ReviewStage,
      // Payloads from before suggestions existed only ever created blocking reviews.
      blocking: review.blocking ?? true,
    })),
    gamification: mapGamification(dto.gamification),
  }
}

export type PracticeAttemptReviewDto = { attempt: PracticeAttemptViewDto; result: PracticeSubmissionResultDto }

export function mapPracticeAttemptReview(dto: PracticeAttemptReviewDto): import('~types/learningPath').PracticeAttemptReview {
  return { attempt: mapPracticeAttemptView(dto.attempt), result: mapPracticeSubmission(dto.result) }
}

export function mapTheoryCheck(dto: TheoryCheckResultDto): import('~types/learningPath').TheoryCheckResult {
  return {
    reviewId: dto.reviewId,
    correct: dto.correct,
    total: dto.total,
    stage: dto.stage,
    results: dto.results.map(mapQuestionResult),
  }
}

export function toWireAnswers(answers: AnswerInput[]) {
  return answers.map((answer) => ({
    questionVersionId: answer.questionId,
    answer: answer.answer,
  }))
}

export function mapReviewSubmission(
  dto: ReviewSubmissionResultDto,
  topicId: string,
  resumeLessonId: string | null,
): ReviewSubmissionResult {
  const results = dto.results.map(mapQuestionResult)
  const correctCount = results.filter((result) => result.correct).length
  const totalCount = results.length
  const percent = totalCount === 0 ? 0 : Math.round((correctCount / totalCount) * 100)
  return {
    status: dto.reviewStatus,
    stage: dto.stage ?? 'PRACTICE',
    passed: dto.reviewStatus === 'DONE',
    correctCount,
    totalCount,
    percent,
    failedSets: dto.failedSets ?? 0,
    results,
    resumeLessonId,
    topicId,
    gamification: mapGamification(dto.gamification),
    blocking: dto.blocking ?? null,
    ...(dto.setPassed === undefined ? {} : { setPassed: dto.setPassed }),
  }
}

export function mapTestAssignment(
  dto: TestAssignmentDto,
  scope: { topicId?: string; courseId?: string } = {},
): TestAssignment {
  return {
    assignmentId: dto.assignmentId,
    ...(scope.topicId ? { topicId: scope.topicId } : {}),
    ...(scope.courseId ? { courseId: scope.courseId } : {}),
    packageVersionId: dto.packageVersionId,
    packageCode: dto.packageId.slice(0, 8),
  }
}

export function mapPracticeTestMilestone(dto: PracticeTestMilestoneDto): PracticeTestMilestone {
  return {
    packageId: dto.packageId,
    packageVersionId: dto.packageVersionId,
    code: dto.code,
    title: dto.title,
    afterTopicSequence: dto.afterTopicSequence,
    status: dto.status,
    awaitingExaminer: dto.awaitingExaminer ?? false,
    percent: dto.awaitingExaminer || dto.percent == null ? null : Math.round(Number(dto.percent)),
  }
}

export function toStartAttemptBody(_request: StartAttemptRequest) {
  return {
    packageVersionId: _request.packageVersionId,
    mode: 'STANDARD' as const,
    channel: 'WEB' as const,
  }
}

function stringifySnapshot(value: unknown): string {
  if (typeof value === 'string') return value
  return JSON.stringify(value ?? null)
}

export function mapAttemptStructure(raw: {
  serverNow?: string | null
  sections: Array<{
    id: string
    contentSectionId: string
    sortOrder: number
    snapshot: unknown
    startedAt?: string | null
    completedAt?: string | null
    deadlineAt?: string | null
    items: Array<{
      id: string
      questionVersionId: string
      sortOrder: number
      questionSnapshot: unknown
      answerSnapshot?: unknown
      knowledgeSnapshot?: unknown
      answerSeconds?: number | null
    }>
  }>
}): AttemptStructure {
  return {
    serverNow: raw.serverNow ?? null,
    sections: raw.sections.map((section) => ({
      id: section.id,
      contentSectionId: section.contentSectionId,
      sortOrder: section.sortOrder,
      snapshot: stringifySnapshot(section.snapshot),
      startedAt: section.startedAt ?? null,
      completedAt: section.completedAt ?? null,
      ...(section.deadlineAt ? { deadlineAt: section.deadlineAt } : {}),
      items: section.items.map((item) => ({
        id: item.id,
        questionVersionId: item.questionVersionId,
        sortOrder: item.sortOrder,
        questionSnapshot: stringifySnapshot(
          normalizeQuestionSnapshot(item.questionSnapshot, item.questionVersionId, item.sortOrder),
        ),
        answerSnapshot: item.answerSnapshot == null ? null : stringifySnapshot(item.answerSnapshot),
        knowledgeSnapshot: item.knowledgeSnapshot == null ? null : stringifySnapshot(item.knowledgeSnapshot),
        ...(item.answerSeconds ? { answerSeconds: item.answerSeconds } : {}),
      })),
    })),
  }
}

/**
 * BE often returns questionSnapshot as a JSON string with stem/optionKey and no top-level
 * number — parse first, then map to the FE Question shape.
 */
function normalizeQuestionSnapshot(
  raw: unknown,
  questionVersionId: string,
  sortOrderFallback = 0,
): unknown {
  let value: unknown = raw
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return raw
    }
  }
  if (!value || typeof value !== 'object') return value
  const record = value as Record<string, unknown>
  const options = Array.isArray(record.options)
    ? record.options.map((option) => {
        if (!option || typeof option !== 'object') return option
        const entry = option as Record<string, unknown>
        if (typeof entry.value === 'string' && typeof entry.label === 'string') return entry
        return {
          value: typeof entry.optionKey === 'string' ? entry.optionKey : entry.value,
          label: typeof entry.content === 'string' ? entry.content : entry.label,
        }
      })
    : record.options ?? null
  const number = typeof record.number === 'number'
    ? record.number
    : typeof record.sortOrder === 'number'
      ? record.sortOrder
      : sortOrderFallback
  const prompt = typeof record.prompt === 'string'
    ? record.prompt
    : typeof record.stem === 'string'
      ? record.stem
      : ''
  return {
    number,
    prompt,
    options,
    id: questionVersionId,
    hint: record.hint ?? null,
  }
}

export function mapAttemptResult(dto: LearnerAttemptResultDto, topicId: string): AttemptResult {
  const solutions = new Map((dto.solutions ?? []).map((item) => [item.questionVersionId, item]))
  return {
    attemptId: dto.attemptId,
    topicId,
    packageCode: '',
    score: dto.score,
    maxScore: dto.maxScore,
    percent: dto.percent,
    awaitingExaminer: dto.awaitingExaminer ?? false,
    passed: !dto.awaitingExaminer && dto.percent >= 70,
    items: dto.items.map((item, index) => {
      const solution = solutions.get(item.questionVersionId)
      return {
        itemId: item.attemptItemId,
        number: index + 1,
        prompt: '',
        correct: item.correct,
        examinerReview: item.examinerReview,
        yourAnswer: null,
        ...(solution?.correctAnswer !== undefined ? { correctAnswer: solution.correctAnswer } : {}),
        ...(solution?.explanation !== undefined ? { explanation: solution.explanation } : {}),
      }
    }),
    topicStatus: dto.awaitingExaminer ? 'COMPLETED' : dto.percent >= 70 ? 'PASSED' : 'IN_PROGRESS',
    nextTopicId: null,
  }
}

export type { AssessmentAttempt, AttemptItemResponse, SaveItemResponseRequest }
