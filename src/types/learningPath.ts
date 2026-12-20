export type TopicStatus = 'PASSED' | 'COMPLETED' | 'IN_PROGRESS' | 'LOCKED'
export type LessonStatus = 'LOCKED' | 'AVAILABLE' | 'COMPLETED'
export type TestStatus = 'LOCKED' | 'AVAILABLE' | 'PASSED' | 'NONE'
export type PracticeStatus = 'LOCKED' | 'REQUIRED' | 'PASSED'
export type PracticeSetItemStatus = 'LOCKED' | 'AVAILABLE' | 'IN_PROGRESS' | 'PASSED' | 'ATTEMPTED'
export type ReviewStage = 'PRACTICE' | 'THEORY'
export type ExerciseState = 'NOT_ATTEMPTED' | 'FAILED' | 'PASSED'
/** `CANCELLED`: removed because the AI grading that raised the review was reported and accepted; closed, nothing to do. */
export type ReviewStatus = 'PENDING' | 'DONE' | 'SKIPPED' | 'CANCELLED'

export interface CourseRef {
  id: string
  code: string
  title: string
  bandLevel: number
  coverImageUrl?: string | null
  /** The wide image of the course page header; the cover image stands in for it when there is none. */
  bannerImageUrl?: string | null
  description?: string | null
}

export interface CourseSummary extends CourseRef {
  topicCount: number
  passedTopicCount: number
  /** Lessons of the course's topics the learner completed, and how many there are. */
  completedLessons: number
  totalLessons: number
  /** ISO time the learner last opened a lesson or submitted a practice set of the course; null if never. */
  lastStudiedAt: string | null
  /** Placement guidance only; every course stays open. */
  recommended: boolean
  testStatus: TestStatus
  skillUnlockPoints?: Partial<Record<LearningSkill, number>>
  comboUnlockPoints?: number | null
  comboPayablePoints?: number | null
  unlockedSkills?: LearningSkill[]
  availableSkills?: LearningSkill[]
  comboUnlocked?: boolean
  premium?: boolean
  /** Open to everyone: no lesson of it sits behind a purchase, and it has no unlock prices. */
  free?: boolean
}

export type LearningSkill = 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING'
export type CourseUnlockTarget = LearningSkill | 'COMBO'

export interface TopicSummary {
  id: string
  course: CourseRef | null
  code: string
  title: string
  description: string
  sequenceOrder: number
  status: TopicStatus
  completedLessons: number
  totalLessons: number
  lockedReason: string | null
  /** From GET /topics when present (READING / LISTENING / …). */
  skill?: string | null
  accessLevel?: 'FREE' | 'PREMIUM' | null
}

export interface LessonSummary {
  id: string
  title: string
  sortOrder: number
  status: LessonStatus
  /** Null when the author has not set a duration; the UI then shows none. */
  estimatedMinutes: number | null
  lockedReason: string | null
  /** The oldest pending review that blocks this lesson; the lesson opens once it is done. */
  blockingReviewId?: string | null
  /** From BE topic lessons; omitted/null in mock when unused. */
  practiceStatus?: PracticeStatus | null
  practicePassReason?: string | null
  paywall?: boolean
  freePreview?: boolean
}

export interface FinalTestSummary {
  title: string
  testStatus: TestStatus
  questionCount: number
  lastPercent: number | null
}

export interface ReviewRef {
  reviewId: string
  lessonId?: string
  /** False for optional reviews; legacy gate responses omit this field. */
  blocking?: boolean
  /** The Practice set whose attempt created the review; absent for reviews from assessments. */
  sourcePackageId?: string | null
  knowledgePointCode: string
  knowledgePointTitle: string
}

export interface TopicLessonsResponse {
  topic: TopicSummary
  lessons: LessonSummary[]
  finalTest: FinalTestSummary
  pendingReviews: ReviewRef[]
}

export interface QuestionOption {
  value: string
  label: string
}

/** `options === null` means a free-text answer. */
export interface Question {
  id: string
  number: number
  prompt: string
  options: QuestionOption[] | null
  /** Present when BE reveals a hint (after a wrong answer while block unpassed). */
  hint?: string | null
  /** Content group identifier used to reconstruct question-format headings in practice tests. */
  groupId?: string | null
  /** Pictures of the question, such as the chart of a Writing Task 1. */
  images?: Array<{ url: string; altText: string | null }>
}

export type AnswerMap = Record<string, string>

export interface AnswerInput {
  questionId: string
  answer: string
}

/** The kind of mistake behind a wrong answer, with the line that tells the learner how to avoid it. `fixHint` may be empty. */
export interface ErrorHint {
  code: string
  name: string
  fixHint: string
}

/** `correctAnswer` and `explanation` are only present when the block or set was passed. */
export interface QuestionResult {
  questionId: string
  correct: boolean
  /** What the learner wrote, when the server kept it (a Practice or free practice set submitted after it started to). */
  submittedAnswer?: string
  correctAnswer?: string
  explanation?: string
  hint?: string | null
  /** Present only on a wrong answer whose mistake the backend could name. */
  error?: ErrorHint
}

export interface PassageParagraph {
  label: string | null
  text: string
}

export interface Passage {
  title: string
  paragraphs: PassageParagraph[]
}

export interface MediaAudio {
  mediaUrl: string
  durationSeconds: number | null
  transcript?: string | null
}

/** Shapes shared by the exercise, passage and audio components. */
export interface RawBlock {
  id: string
  sortOrder: number
  type: string
  [field: string]: unknown
}

export interface PassageBlockData extends RawBlock, Passage {
  type: 'ASSET'
  assetType: 'PASSAGE'
  mediaUrl: null
}

export interface AudioBlockData extends RawBlock {
  type: 'ASSET'
  assetType: 'AUDIO'
  mediaUrl: string
  durationSeconds: number | null
  transcript: string | null
}

export interface ExerciseBlockData extends RawBlock {
  type: 'EXERCISE'
  blockKind?: 'EXERCISE'
  title: string
  instructions: string
  knowledgePointCode: string
  questions: Question[]
  state: ExerciseState
  savedAnswers: AnswerMap | null
  solutions: QuestionResult[] | null
}

export interface VocabularyBlockData extends RawBlock {
  type: 'VOCABULARY'
  vocabularySenseIds: string[]
}

/** Lecture text in Markdown, read on the lesson's "Lý thuyết" tab. */
export interface TextBlockData extends RawBlock {
  type: 'TEXT'
  text: string
}

export interface WritingCriterion {
  code: string
  band: number
  strengths: string[]
  improvements: string[]
}

export interface WritingCorrection {
  excerpt: string
  suggestion: string
  category: string
}

export interface WritingSubmissionResult {
  submissionId: string
  status: string
  essayText?: string | null
  task?: string
  wordCount?: number
  overallBand?: number | null
  passed?: boolean | null
  criteria?: WritingCriterion[]
  corrections?: WritingCorrection[]
  studyPoints?: Partial<EssayStudyPoint>[]
  summary?: string
  pointsCharged?: number
  sampleAnswer?: string | null
  code?: string
  failureCode?: string
}

/** What a short writing prompt asks the learner to do. */
export type ShortWritingFormat = 'PARAGRAPH' | 'REWRITE' | 'CORRECT' | 'OUTLINE' | 'COMPLETE'

/** `SHORT` is a small answer judged item by item; Task 1 and Task 2 are whole essays judged by band. */
export type EssayBlockTask = 'TASK_1' | 'TASK_2' | 'SHORT'

/** One thing a short answer is checked for, shown before the learner writes. */
export interface EssayChecklistItem {
  code: string
  criterion: string
}

/** The newest submission the server holds for an essay block; its band and verdict show only once it is GRADED. */
export interface EssayLatestSubmission {
  examinerFallbackAvailable?: boolean
  id: string
  status: string
  overallBand: number | null
  passed: boolean | null
}

/** A writing block of a lesson: one prompt answered with an essay or, for `SHORT`, a small checked answer. */
export interface EssayBlockData extends RawBlock {
  type: 'ESSAY'
  questionVersionId: string
  prompt: string
  task: EssayBlockTask
  format: ShortWritingFormat | null
  minWords: number | null
  maxWords: number | null
  passBand: number | null
  checklist: EssayChecklistItem[]
  images: Array<{ mediaUrl: string; altText: string | null }>
  sampleAnswer: string | null
  latest: EssayLatestSubmission | null
}

/** A lesson and its status. Its summary, slides and documents are read separately (see `types/lesson.ts`). */
/** The lesson content: lecture text, passages, audio, vocabulary, auto-graded exercises and writing blocks. */
export type LessonBlock = PassageBlockData | AudioBlockData | VocabularyBlockData | ExerciseBlockData | TextBlockData | EssayBlockData

export interface LessonDetail {
  id: string
  topicId: string
  topicTitle: string
  title: string
  sortOrder: number
  status: LessonStatus
  nextLessonId: string | null
  pendingReviews: ReviewRef[]
  /** Content blocks in lesson order. Vocabulary is supplemental and carries no completion state. */
  blocks?: LessonBlock[]
}

/** The answer to one exercise block: the verdict, what to show per question, and whether it finished the lesson. */
export interface LessonExerciseResult {
  blockPassed: boolean
  lessonCompleted: boolean
  results: QuestionResult[]
  gamification: GamificationSummary | null
}

export interface LessonCompletionResult {
  lessonCompleted: boolean
  nextLessonId: string | null
  pendingReviews: ReviewRef[]
}

export interface ReviewSet {
  setId: string
  packageCode: string
  attemptNumber: number
  maxAttempts: number | null
  passage: Passage
  audio: MediaAudio | null
  questions: Question[]
}

export interface ReviewDetail {
  reviewId: string
  topicId: string
  status: ReviewStatus
  stage: ReviewStage
  knowledgePoint: { code: string; title: string }
  sourceLessonTitle: string
  /** Markdown: the summary of the lesson that teaches the knowledge point. */
  theory: string[]
  /** Questions that check the theory before the practice set; empty when the theory step has none. */
  quickCheck?: Question[]
  set: ReviewSet | null
  failedSets: number
  maxFailedSets: number | null
  theoryReason: string | null
  resumeLessonId: string | null
  /** False for an optional review; absent means required. */
  blocking?: boolean
  /** What raised the review, e.g. WRITING_CRITERION, SPEAKING_CRITERION, ERROR_PATTERN; null when none is recorded. */
  triggerKind?: string | null
  /** The mistake this review's set was picked to fix; absent when the learner has no repeated mistake on the point. */
  errorTrap?: ErrorHint
  /** `DIAGNOSING` and `WAITING_ON_PREREQUISITES` give no set; absent means `ACTIVE`. */
  state?: ReviewState
  /** The prerequisite diagnosis opened for this review; null when no probe was opened. */
  diagnosticSessionId?: string | null
  /** The reviews of the gap points that this review waits for. */
  waitingOnReviewIds?: string[]
  /** `NO_LESSON` when no lesson of the learner teaches the point, so there is no theory to read. */
  theoryScope?: string | null
  /** LISTENING / READING / WRITING / SPEAKING; null when the server names none. */
  skill?: string | null
  /** Only a Writing criterion review (`triggerKind = WRITING_CRITERION`): the reminder's failed sentence and the short prompt. */
  writing?: ReviewWriting
}

/** The learner's own words that failed the point; `reason` and `fix` are null when the grade gave none. */
export interface FailedSentence {
  excerpt: string
  reason: string | null
  fix: string | null
}

/**
 * The Writing part of a review. `attempt` is the open attempt on one short prompt at the practice stage and null at the
 * reminder; `failedSentence` is null when the grade quoted nothing (a band, for example).
 */
export interface ReviewWriting {
  attempt: PracticeAttemptView | null
  failedSentence: FailedSentence | null
  /** The whole failed short answer; absent when the grade had no checklist. */
  failedEssay?: FailedEssay
}

export interface FailedEssay {
  submissionId: string
  prompt: string
  checklist: Array<{ code: string; criterion: string }>
}

export type ReviewState = 'ACTIVE' | 'DIAGNOSING' | 'WAITING_ON_PREREQUISITES'

export type DiagnosticProbeStatus = 'OPEN' | 'ANSWERED' | 'NO_SET' | 'SKIPPED'

export interface DiagnosticProbeSummary {
  probeId: string
  knowledgePoint: { knowledgePointId: string; code: string; name: string }
  /** The point this one is a prerequisite of: the point under review, or a probe that failed before it. */
  parentKnowledgePointId: string | null
  depth: number
  status: DiagnosticProbeStatus
  correct: number | null
  total: number | null
  /** `null` while the probe is open. */
  result: 'PASSED' | 'FAILED' | 'UNKNOWN' | null
}

/** The prerequisite diagnosis of a review (`GET /api/learning/diagnostics/{sessionId}`). */
export interface Diagnostic {
  sessionId: string
  rootReviewId: string
  status: 'PROBING' | 'CONCLUDED'
  probes: DiagnosticProbeSummary[]
  conclusion: Array<{ knowledgePointId: string; code: string; name: string }>
  waitingOnReviewIds: string[]
}

/** One probe to answer; `questions` is empty when the probe is not open. */
export interface DiagnosticProbe {
  sessionId: string
  probeId: string
  knowledgePointId: string
  status: DiagnosticProbeStatus
  passage: Passage
  audio: MediaAudio | null
  questions: Question[]
}

export interface DiagnosticProbeSubmissionRequest {
  requestId: string
  answers: AnswerInput[]
}

export interface DiagnosticProbeSubmission {
  probeId: string
  passed: boolean
  correct: number
  total: number
  results: QuestionResult[]
  sessionStatus: 'PROBING' | 'CONCLUDED'
}

export interface ExerciseSubmissionRequest {
  requestId: string
  answers: AnswerInput[]
}

export interface ReviewSubmissionRequest {
  requestId: string
  setId: string
  answers: AnswerInput[]
}

/**
 * What one submission did to the learner's XP and hearts. `heartsLost`, `heartsRemaining` and `nextHeartAt` are `null`
 * for a submission that costs no hearts, such as a review set.
 */
export interface GamificationSummary {
  xpEarned: number
  /** True when an answer went past the daily XP cap, so part of the XP did not count. */
  xpCapped: boolean
  totalXp: number
  level: number
  leveledUp: boolean
  heartsLost: number | null
  heartsRemaining: number | null
  nextHeartAt: string | null
}

/** The learner's hearts (`GET /api/learning/me/hearts`). `nextHeartAt` is `null` while the hearts are full. */
export interface HeartsStatus {
  hearts: number
  maxHearts: number
  nextHeartAt: string | null
  /** Points a full refill costs. */
  refillCost: number
}

export interface ReviewSubmissionResult {
  status: ReviewStatus
  stage: ReviewStage
  passed: boolean
  correctCount: number
  totalCount: number
  percent: number
  failedSets: number
  results: QuestionResult[]
  resumeLessonId: string | null
  topicId: string
  gamification: GamificationSummary | null
  /** Whether the review still blocks after this set; `false` means it moved to the review basket. Null when unknown. */
  blocking: boolean | null
  /** Writing reviews: whether the first graded essay of the prompt passed. Absent for a multiple-choice review. */
  setPassed?: boolean
}

export interface TheoryCheckRequest {
  requestId: string
  answers: AnswerInput[]
}

export interface TheoryCheckResult {
  reviewId: string
  correct: number
  total: number
  stage: ReviewStage
  results: QuestionResult[]
}

export interface PracticeSetItem {
  packageId: string
  code: string
  title: string
  questionCount: number
  accessLevel: string
  status: PracticeSetItemStatus
  bestPercent: number | null
  lastAttemptId: string | null
  revealed: boolean
  /** Skills of the set's questions; a set of only Writing is graded by band, not by a percentage of right answers. */
  skills?: string[]
}

export interface LessonPracticeSets {
  lessonId: string
  skill: string
  lessonCompleted: boolean
  practiceStatus: PracticeStatus
  practicePassReason: string | null
  items: PracticeSetItem[]
}

/** An essay of a Practice set. `latest` is the newest submission: its band and verdict show only once it is GRADED. */
export interface PracticeEssay {
  id: string
  number: number
  prompt: string
  task: 'TASK_1' | 'TASK_2' | null
  minWords: number | null
  passBand: number | null
  /** Learner-facing guidance and chart assets for this prompt, when Content provides them. */
  guide?: string | null
  images?: Array<{ mediaUrl: string; altText: string | null }>
  /** The model answer the learner may switch on while writing; paragraphs split by a blank line, `**phrase**` marks vocabulary. */
  sampleAnswer?: string | null
  /** True for a short writing prompt (`task = SHORT`); `task` is then null and the fields below are set. */
  short?: boolean
  format?: ShortWritingFormat | null
  maxWords?: number | null
  /** What a short answer is checked for; empty for a whole essay. */
  checklist?: EssayChecklistItem[]
  latest: { id: string; status: string; overallBand: number | null; passed: boolean | null; examinerFallbackAvailable?: boolean } | null
}

/**
 * An item of a Practice set answered by speaking. `latest` is the newest recorded answer of this attempt: its band and
 * verdict show only once it is GRADED. The set is handed in once the answer is graded.
 */
export interface PracticeRecorded {
  id: string
  number: number
  prompt: string
  durationSeconds: number | null
  passBand: number | null
  latest: { id: string; status: string; overallBand: number | null; passed: boolean | null; examinerFallbackAvailable?: boolean } | null
}

export interface PracticeAttemptView {
  attemptId: string
  packageId: string
  packageVersionId: string
  passage: Passage | null
  audio: MediaAudio | null
  questions: Question[]
  /** Essays graded one by one by `submitPracticeEssay`; the set is handed in once each of them is graded. */
  essays: PracticeEssay[]
  /** Items answered by a recording, graded by AI one by one; absent for a set without any. */
  recorded?: PracticeRecorded[]
}

/** One criterion of a graded essay: TA (Task 1) or TR (Task 2), CC, LR and GRA, each with a band. */
export type EssayJudgment = 'PASS' | 'FAIL' | 'NOT_ASSESSED'

export interface EssayKnowledgeJudgment {
  knowledgePointId: string
  code: string | null
  name: string | null
  judgment: EssayJudgment
  excerpt: string | null
  reason: string | null
}

export interface EssayCriterion {
  code: string
  band: number
  strengths: string[]
  improvements: string[]
  knowledgePointJudgments?: EssayKnowledgeJudgment[]
}

export interface EssayCorrection {
  excerpt: string
  suggestion: string
  category: string | null
  /** SUGGESTION: the text is acceptable and a better wording exists; anything else is an error. */
  certainty?: string | null
}

export interface EssayStudyPoint {
  kind: 'CRITERION' | 'KNOWLEDGE_POINT' | 'AI'
  criterionCode: string | null
  band: number | null
  knowledgePointId: string | null
  code: string | null
  name: string | null
  title: string | null
  reason: string | null
  excerpt?: string | null
  practiceKnowledgePointId?: string | null
}

/** How one checklist item of a short answer came out; `NOT_ASSESSED` is neutral, not a fail. */
export interface EssayChecklistResult {
  code: string
  /** The wording of the item; absent when the server leaves it to the prompt's checklist. */
  criterion: string | null
  judgment: EssayJudgment
  excerpt: string | null
  reason: string | null
  fix: string | null
  knowledgePointId: string | null
  /** False for an item that does not decide whether the answer passes; absent means it does. */
  required?: boolean
}

/**
 * The result of sending one essay. Only a GRADED result carries the grade; other statuses are a failure the learner
 * can retry, with `failureCode` saying why.
 */
export interface EssayGrade {
  submissionId: string
  status: string
  /** What the learner wrote, when the server returns it (a read of a stored submission). */
  essayText?: string | null
  /** Short writing only: one entry per checklist item, in checklist order. */
  checklist?: EssayChecklistResult[]
  /** Short writing only: the answer rewritten in English. */
  rewrite?: string | null
  /** False when an earlier essay already counts for this prompt, so this one is practice and feedback only. */
  countsForMastery?: boolean | null
  wordCount: number | null
  overallBand: number | null
  passed: boolean | null
  criteria: EssayCriterion[]
  corrections: EssayCorrection[]
  studyPoints: EssayStudyPoint[]
  /** How the essay did on each knowledge point the question practises; absent for grades made before they were judged. */
  taskKnowledgePointJudgments?: EssayKnowledgeJudgment[]
  summary: string | null
  pointsCharged: number | null
  sampleAnswer: string | null
}

export interface PracticeEssayRequest {
  requestId: string
  essayText: string
}

export interface PracticeSubmissionRequest {
  requestId: string
  answers: AnswerInput[]
}

export interface PracticeReviewCreated {
  reviewId: string
  knowledgePointId: string
  stage: ReviewStage
  /** False for a suggested review from a first counted failure; the next lesson stays open. */
  blocking: boolean
}

export interface PracticeSubmissionResult {
  attemptId: string
  correct: number
  total: number
  percent: number
  passed: boolean
  countedAsEvidence: boolean
  results: QuestionResult[]
  reviewsCreated: PracticeReviewCreated[]
  gamification: GamificationSummary | null
}

/** `GET /api/learning/practice-attempts/{id}/review`: a submitted attempt as it was asked, with its saved result. */
export interface PracticeAttemptReview {
  attempt: PracticeAttemptView
  result: PracticeSubmissionResult
}

/** `GET /api/learning/me/progress`: XP counted toward the level, and today's use of the daily XP cap. */
export interface LearnerProgress {
  totalXp: number
  level: number
  nextLevelAt: number
  xpToNextLevel: number
  xpToday: number
  dailyCap: number
}

/** `GET /api/learning/me/streak`. After a break `currentDays` is 0 and `lostStreakDays` is the length that was lost. */
export interface StreakStatus {
  currentDays: number
  longestDays: number
  freezeAvailable: boolean
  /** Points the next freeze costs: 10 times the consecutive frozen days counting this one. */
  nextFreezeCost: number
  activeToday: boolean
  lostStreakDays: number
}

export type QuestType = 'PRACTICE' | 'PRACTICE_PLUS' | 'WEAKNESS' | 'STREAK'

export interface QuestTarget {
  knowledgePointId: string
  code: string
  name: string
}

export interface Quest {
  type: QuestType
  required: number
  progress: number
  completed: boolean
  xpReward: number
  pointsReward: number
  /** The knowledge point of a `WEAKNESS` quest; `null` for the others. */
  target: QuestTarget | null
}

/** `GET /api/learning/me/quests`: three quests for the learner's local day. Rewards are paid when a quest completes. */
export interface DailyQuests {
  date: string
  completed: number
  quests: Quest[]
}

export interface Badge {
  code: string
  name: string
  description: string
  rewardPoints: number
  awarded: boolean
  awardedAt: string | null
  /** Present for badges that count something; `null` for the others. */
  progress: { current: number; target: number } | null
}

export type LeagueTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'SAPPHIRE' | 'DIAMOND' | 'RUBY' | 'AMETHYST'
export type LeagueZone = 'PROMOTION' | 'SAFE' | 'DEMOTION'
export type LeagueOutcome = 'PROMOTED' | 'STAYED' | 'DEMOTED'

export interface LeagueRow {
  rank: number
  /** `null` when User Service could not give the name. */
  displayName: string | null
  weeklyXp: number
  you: boolean
  zone: LeagueZone
}

/** `GET /api/learning/me/league`. `table` is empty and `joined` false until the learner earns XP this week. */
export interface League {
  tier: LeagueTier
  weekStart: string
  closesAt: string
  joined: boolean
  table: LeagueRow[]
  groupSize: number
  promoteTop: number
  demoteFrom: number
}

export interface LeagueHistoryEntry {
  weekStart: string
  tier: LeagueTier
  weeklyXp: number
  finalRank: number
  outcome: LeagueOutcome
}

/** Where a point stands for the learner. `INSUFFICIENT` is "not enough data to judge yet". */
export type MasteryTier = 'PRIORITY' | 'CONSOLIDATE' | 'MAINTAIN' | 'INSUFFICIENT'

export type SuggestionType = 'PRACTICE_SET' | 'PRACTICE_TEST' | 'LESSON'

/** Why a suggestion is offered: the point is weak, a review is due, or it builds on points the learner holds firmly. */
export type SuggestionReason = 'CONSOLIDATE' | 'DUE' | 'NEXT_IN_TREE'

/**
 * What choosing a suggestion does. The API names the route that starts it; the adapter turns that into one of these
 * so no page parses routes: open a lesson, start an optional review of the point, or leave it to the course list.
 */
export type SuggestionAction =
  | { kind: 'LESSON'; lessonId: string }
  | { kind: 'BASKET_REVIEW'; knowledgePointId: string }
  | { kind: 'COURSE_LIST' }

/** One of at most five optional suggestions (`GET /api/learning/suggestions`); they never block the learning path. */
export interface Suggestion {
  type: SuggestionType
  id: string
  title: string
  knowledgePointId: string
  knowledgePointCode: string | null
  reason: SuggestionReason
  /** The course band the content belongs to; `null` when the content has none. */
  band: number | null
  skill: string | null
  action: SuggestionAction
}

/** A review the learner must finish; it locks lessons until it is done. */
export interface BasketRequiredItem {
  reviewId: string
  knowledgePointId: string
  code: string
  name: string
  lessonId: string | null
  skill: string | null
  /** Null, like `mastery`, when the learner has no evidence of the point yet. */
  tier: MasteryTier | null
  /** 0–1. */
  mastery: number | null
}

/**
 * Why a point is in the basket: its tier (`CONSOLIDATE`, `DUE`, `PRIORITY`), a long gap since it was last practised
 * (`DECAYED`), a required review that moved to the basket after repeated misses (`UNBLOCKED`), or what raised the review.
 */
export type BasketReason =
  | 'CONSOLIDATE'
  | 'DUE'
  | 'PRIORITY'
  | 'DECAYED'
  | 'UNBLOCKED'
  | 'WRITING_CRITERION'
  | 'SPEAKING_CRITERION'
  | 'ERROR_PATTERN'
  | 'PRACTICE'
  | 'ASSESSMENT'
  | 'DIAGNOSTIC'

/** A weak or due point the learner may review when they choose (`GET /api/learning/review-basket`). */
export interface BasketOptionalItem {
  knowledgePointId: string
  code: string
  name: string
  skill: string | null
  tier: MasteryTier
  /** 0–1. */
  mastery: number
  dueAt: string | null
  reason: BasketReason
  /** False when Content has no set the learner has not seen, so the review cannot start. */
  hasUnrevealedSet: boolean
  /** Set when the learner already started an optional review of the point. */
  reviewId: string | null
  /** The repeated mistake behind an `ERROR_PATTERN` review. */
  errorTrap?: ErrorHint
}

/** The counts behind the badge on the review basket (`GET /api/learning/review-basket/summary`). */
export interface ReviewBasketSummary {
  /** Blocking reviews the learner has to finish. */
  required: number
  /** Maintained points whose review date has come. */
  due: number
}

/**
 * One kind of mistake the learner made in Reading or Listening (`GET /api/learning/error-patterns`), counted from their
 * answers. `tier` and `mastery` belong to the mistake's own point (null until it has one); `fixed` once that point holds.
 */
export interface ErrorPattern {
  errorCode: string
  errorName: string
  fixHint: string | null
  /** READING and/or LISTENING. */
  skills: string[]
  trapKnowledgePointId: string | null
  /** The point an error-pattern review is opened on. */
  parentKnowledgePointId: string | null
  timesMade: number
  lastMadeAt: string
  tier: MasteryTier | null
  mastery: number | null
  fixed: boolean
}

export interface ReviewBasket {
  required: BasketRequiredItem[]
  consolidate: BasketOptionalItem[]
  due: BasketOptionalItem[]
  /** Weak points (below the consolidate tier) that already have an optional review, such as a failed writing criterion. */
  weak: BasketOptionalItem[]
}

/**
 * The learner's blocking review of a point, kept after it is finished so the tree still shows it: still `PENDING` (it holds back
 * the lessons that follow), `DONE` after a passed set, `SKIPPED` when no unseen set was left, or `CANCELLED` when the grading that
 * raised it was reported and accepted. `doneAt` is null while pending; `lastCorrect` and `lastTotal` score the latest submitted set
 * (null before any).
 */
export interface TreeBlockingReview {
  reviewId: string
  status: ReviewStatus
  /** The lesson that raised the review. */
  lessonId: string | null
  createdAt: string | null
  doneAt: string | null
  setsAnswered: number
  lastCorrect: number | null
  lastTotal: number | null
}

/** One knowledge point of the learner's tree (`GET /api/learning/tree`). */
export interface TreePoint {
  knowledgePointId: string
  code: string
  name: string
  skill: string | null
  kind: string | null
  cefrLevel: string | null
  canDo: string | null
  /** 0–1; `null` for a point the learner has not touched. */
  mastery: number | null
  tier: MasteryTier | null
  evidenceCount: number
  nextReviewAt: string | null
  prerequisiteIds: string[]
  /** An upper bound: the start route can still answer `FREE_PRACTICE_EXHAUSTED`. */
  practiceAvailable: boolean
  locked?: boolean
  /** The mistakes the learner has made on this point, with how well they avoid each; only those with evidence. */
  errorTraps?: ErrorTrapPoint[]
  /** The chặng that owns the point; absent from a server that does not say where a point is taught. */
  topic?: TreePointTopic | null
  /** The lessons of the course that teach the point, in the order of their chặng and then of the lesson. */
  lessons?: TreePointLesson[]
  /**
   * True when a paying course teaches the point in one of the first lessons of its skill, the lessons it shows free. A fact about
   * the point, not about what the learner has bought (that is {@link locked}); absent from a server that does not say.
   */
  freePreview?: boolean
  /** The learner's blocking review of the point, in whatever state; absent or null when it never had one. */
  blockingReview?: TreeBlockingReview | null
  /**
   * Set only on a point of a lower course that the tree draws for reference (see {@link ReferencePoint}); it has no standing of
   * the learner and cannot be practised. The tree page makes these from `LearnerTree.referencePoints`.
   */
  reference?: { courseName: string; bandLevel: number | null }
}

/** A point of a lower course that the course builds on, named only so the order of learning is not cut off at the course's edge. */
export interface ReferencePoint {
  knowledgePointId: string
  code: string
  name: string
  skill: string | null
  cefrLevel: string | null
  prerequisiteIds: string[]
  course: { courseId: string; name: string; bandLevel: number | null } | null
  /** The chặng of its own course; `position` counts from 1 inside its skill there. */
  topic: TreePointTopic | null
  /** A diagnosis can send the learner back to a point of a lower course, so a reference point can hold a review too. */
  blockingReview?: TreeBlockingReview | null
}

/** A chặng as the tree names it; `position` counts from 1 inside its own skill, the number the course page shows. */
export interface TreePointTopic {
  topicId: string
  name: string
  position: number
}

/** A lesson that teaches a point: its number in its chặng, and the chặng it is in. */
export interface TreePointLesson {
  lessonId: string
  title: string
  position: number
  topicId: string
  topicName: string
  topicPosition: number
}

/** One mistake the learner can make on a knowledge point, tracked as a point of its own. */
export interface ErrorTrapPoint {
  knowledgePointId: string
  code: string
  name: string
  tier: MasteryTier
  /** 0–1. */
  mastery: number
  evidenceCount: number
}

export interface LearnerTree {
  courseId: string
  knowledgePoints: TreePoint[]
  /** Points of lower courses the course builds on; absent from a server that does not send them. */
  referencePoints?: ReferencePoint[]
}

export interface TestAssignment {
  assignmentId: string
  /** Topic final test; omit for course final test. */
  topicId?: string
  /** Course final test; omit for topic final test. */
  courseId?: string
  packageVersionId: string
  packageCode: string
}

/** A practice test the course places after one of its chặng; its first result counts toward the course's process score. */
export interface PracticeTestMilestone {
  packageId: string
  packageVersionId: string
  code: string
  title: string
  /** 1-based position of the chặng after which the test opens, in the course's chặng order. */
  afterTopicSequence: number
  status: 'LOCKED' | 'AVAILABLE' | 'DONE'
  awaitingExaminer?: boolean
  /** Percent of the first result, or null before all grading is done. */
  percent: number | null
}

export type PlacementPool = 'BAND_0_3' | 'BAND_3_5' | 'BAND_5_9'

export interface PlacementAssignment {
  assignmentId: string
  pool: PlacementPool
  packageId: string
  packageVersionId: string
  retakesLeft: number
  nextRetakeAt: string | null
}

export interface PlacementOptions {
  pools: { pool: PlacementPool; examCount: number }[]
  limitPer24h: number
  retakesLeft: number
  nextRetakeAt: string | null
  hasPlacement: boolean
  currentBand: number | null
  openAssignment: PlacementAssignment | null
}

/** The learner's study goal from the placement survey (POST /api/users/me/learning-goals). */
export interface LearningGoalRequest {
  targetBand: number
  /** ISO date (yyyy-mm-dd) in the future, or null when the learner has not picked one. */
  examDate: string | null
  availableMinutesPerDay: number
}

/** The learner's active study goal (GET /api/users/me/learning-goals/active). */
export interface LearningGoal extends LearningGoalRequest {
  id: string
  status: string
}

export type PlacementSkill = 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING'

/** A graded placement: the overall band, the skill bands averaged into it and the report detail per section. */
export interface PlacementResult {
  pendingExaminerSkills?: PlacementSkill[]
  /** Only mock exams return whether the fee and the 24-hour slot are refunded. */
  refundable?: boolean
  attemptId: string
  overallBand: number | null
  completedAt: string | null
  /** `atCeiling`: the band is the most the chosen exam can show, so the learner may be above it; absent from an older backend. */
  skills: { skill: PlacementSkill; band: number; atCeiling?: boolean }[]
  pool: PlacementPool | null
  ceiling: number | null
  reachedCeiling: boolean
  partial: boolean
  /** In test order; empty from a backend that predates the report. */
  sections: PlacementReportSection[]
  /** Feedback from the placement Speaking grader; absent when the recording was not graded. */
  speakingFeedback?: {
    gradedBy?: 'AI' | 'EXAMINER' | null
    summary: string | null
    criteria: { code: string; band: number | null; comment: string | null }[]
    /** What the examiner marked beyond the bands: the Speaking notes and summary. Only on a skill an examiner graded. */
    examiner?: PlacementExaminerMarks | null
  } | null
}

export interface PlacementReportSection {
  skill: PlacementSkill
  title: string | null
  /** Listening and Reading only. */
  questions: PlacementReportQuestion[]
  /** Writing only. */
  essays: PlacementReportEssay[]
}

export interface PlacementReportQuestion {
  number: number
  prompt: string
  /** Null when left blank. */
  learnerAnswer: string | null
  correctAnswer: string | null
  correct: boolean
  explanation: string | null
}

/**
 * What an examiner marked on a placement skill beyond the bands. The marks are read loosely: the report checks each part
 * before it shows it, so one unreadable part does not hide the rest.
 */
export interface PlacementExaminerMarks {
  essayText?: string | null
  annotations?: unknown
  errorCodes?: string[] | null
  speakingDetail?: unknown
  /** Speaking: the question of each recorded answer, in recording order. */
  questions?: string[] | null
}

export interface PlacementReportEssay {
  gradedBy?: 'AI' | 'EXAMINER' | null
  /** What the examiner marked on the essay: the text with the marked pieces and the error codes. */
  examiner?: PlacementExaminerMarks | null
  task: 'TASK_1' | 'TASK_2' | string | null
  /** Null while still being graded. */
  band: number | null
  /** False when the learner handed the section in without an essay. */
  submitted: boolean
  /** The LLM examiner's comments; null when the essay was graded without them. */
  feedback: {
    summary: string | null
    criteria: { code: string; band: number | null; comment: string | null }[]
    focus: string[]
  } | null
}

/** A Writing essay or Speaking recording attached to an attempt item (POST /api/assessments/submissions). */
export interface LearnerSubmissionRequest {
  attemptItemId: string
  /** JSON text of the prompt the learner answered. */
  promptSnapshot: string
  skill: 'WRITING' | 'SPEAKING'
  textPayload?: string
  audioReference?: string
  submissionKey: string
}

export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED' | 'CANCELLED'

export interface StartAttemptRequest {
  packageVersionId: string
  attemptType: 'TOPIC_TEST' | 'COURSE_TEST' | 'PRACTICE_TEST' | 'PLACEMENT_TEST'
  mode: 'STANDARD' | 'PRACTICE'
  channel: 'WEB'
  expiresAt: null
}

export interface AssessmentAttempt {
  id: string
  userId: string
  packageVersionId: string
  attemptType: string
  mode: string
  channel: string
  status: AttemptStatus
  startedAt: string
  submittedAt: string | null
  expiresAt: string | null
  rowVersion: number
  createdAt: string
  updatedAt: string
}

/** Mirrors `AttemptStructureResponse` of assessment-service: snapshots are JSON strings. */
export interface AttemptStructure {
  sections: AttemptSection[]
  /** The server clock when the structure was read; a mock exam countdown follows it, not the browser clock. */
  serverNow?: string | null
}

export interface AttemptSection {
  id: string
  contentSectionId: string
  sortOrder: number
  snapshot: string
  items: AttemptItem[]
  /** Set the first time the learner opens the section. */
  startedAt: string | null
  /** Set once the learner finished the section; it then takes no more responses. */
  completedAt: string | null
  partNo?: number | null
  /** When a mock exam section locks; absent for every other attempt. */
  deadlineAt?: string | null
}

export interface AttemptItem {
  id: string
  questionVersionId: string
  sortOrder: number
  questionSnapshot: string
  answerSnapshot: string | null
  knowledgeSnapshot: string | null
  /** How long a spoken answer may last; sent for Speaking questions only. */
  answerSeconds?: number | null
}

export interface SectionSnapshot {
  title: string
  instructions: string
  skill?: string
  passage: Passage | null
  audio: MediaAudio | null
  partNo?: number | null
  groups?: Array<{ groupId: string; sortOrder: number; formatCode: string; instructions: string | null }>
}

export interface QuestionSnapshot {
  number: number
  prompt: string
  options: QuestionOption[] | null
}

/** `payload` is a JSON string such as `{"answer":"B"}`. */
export interface SaveItemResponseRequest {
  payload: string
  schemaVersion: number
  expectedRevision: number
}

export interface AttemptItemResponse {
  id: string
  attemptItemId: string
  payload: string
  schemaVersion: number
  revision: number
  savedAt: string
  submittedAt: string | null
}

export interface AttemptItemResult {
  itemId: string
  number: number
  prompt: string
  correct: boolean | null
  examinerReview?: TestExaminerReview | null
  yourAnswer: string | null
  correctAnswer?: string
  explanation?: string
}

export interface TestExaminerReview {
  status: 'PENDING' | 'DONE'
  band?: number | null
  criteria?: Array<{ criterion: string; band: number; comment?: string | null }> | null
  feedback?: string | null
}

export interface CourseTestFeedback {
  courseId: string
  topErrorCodes: string[]
  reviewId: string | null
}

export interface AttemptResult {
  awaitingExaminer?: boolean
  attemptId: string
  topicId: string
  packageCode: string
  score: number
  maxScore: number
  percent: number
  passed: boolean
  items: AttemptItemResult[]
  topicStatus: TopicStatus
  nextTopicId: string | null
}
