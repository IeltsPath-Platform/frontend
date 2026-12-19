import type {
  AssessmentAttempt,
  AttemptItemResponse,
  AttemptResult,
  AttemptStructure,
  Badge,
  CourseSummary,
  CourseTestFeedback,
  CourseUnlockTarget,
  DailyQuests,
  Diagnostic,
  DiagnosticProbe,
  DiagnosticProbeSubmission,
  DiagnosticProbeSubmissionRequest,
  HeartsStatus,
  League,
  LeagueHistoryEntry,
  LearnerProgress,
  LearnerSubmissionRequest,
  LearningGoal,
  LearnerTree,
  LearningGoalRequest,
  ExerciseSubmissionRequest,
  LessonCompletionResult,
  LessonDetail,
  LessonExerciseResult,
  EssayGrade,
  LessonPracticeSets,
  PlacementResult,
  PlacementAssignment,
  PlacementOptions,
  PlacementPool,
  PracticeAttemptReview,
  PracticeAttemptView,
  PracticeEssayRequest,
  PracticeSubmissionRequest,
  PracticeSubmissionResult,
  ReviewBasket,
  ReviewBasketSummary,
  ErrorPattern,
  ReviewDetail,
  ReviewRef,
  ReviewSubmissionRequest,
  ReviewSubmissionResult,
  SaveItemResponseRequest,
  StartAttemptRequest,
  StreakStatus,
  Suggestion,
  PracticeTestMilestone,
  TestAssignment,
  TheoryCheckRequest,
  TheoryCheckResult,
  TopicLessonsResponse,
  TopicSummary,
  WritingSubmissionResult,
} from '~types/learningPath'
import type { LessonResourcesResponse } from '~types/lesson'

/** Every method rejects with `ApiError` on failure. */
export interface LearningApi {
  getPlacementOptions(): Promise<PlacementOptions>
  assignPlacementTest(pool: PlacementPool): Promise<PlacementAssignment>
  releasePlacementAssignment(assignmentId: string): Promise<void>
  /** Replaces the learner's active study goal with the placement survey answers. */
  saveLearningGoal(request: LearningGoalRequest): Promise<void>
  /** `null` when the learner has no active goal. */
  getActiveLearningGoal(): Promise<LearningGoal | null>
  /** The learner's newest placement attempt in any status; `null` when they never started one. */
  getCurrentPlacementAttempt(): Promise<AssessmentAttempt | null>
  /** Saved responses of an owned attempt, with the revision each next save must send. */
  listAttemptResponses(attemptId: string): Promise<AttemptItemResponse[]>
  /** An owned attempt with its current status. */
  getAttempt(attemptId: string): Promise<AssessmentAttempt>
  /** Records the first time the learner opens a section, so its time can be shown once finished. Repeating it is harmless. */
  startAttemptSection(attemptId: string, sectionId: string): Promise<void>
  /** Finishes one section of an attempt; its items take no more responses. Repeating it is harmless. */
  completeAttemptSection(attemptId: string, sectionId: string): Promise<void>
  /** Not found until the placement attempt has been graded. */
  getPlacementResult(attemptId: string): Promise<PlacementResult>
  submitLearnerSubmission(request: LearnerSubmissionRequest): Promise<{ id: string }>
  listCourses(): Promise<CourseSummary[]>
  unlockCourse(courseId: string, target: CourseUnlockTarget, idempotencyKey: string): Promise<{
    courseId: string
    target: CourseUnlockTarget
    pointCost: number
    status: 'ACTIVE' | 'PENDING' | 'CANCELLED'
    ledgerEntryId: string | null
  }>
  listTopics(): Promise<TopicSummary[]>
  getPendingReviews(): Promise<ReviewRef[]>
  getTopicLessons(topicId: string): Promise<TopicLessonsResponse>
  getLesson(lessonId: string): Promise<LessonDetail>
  /** The lesson's Markdown summary, slides and documents, behind the same gate as the lesson. */
  getLessonResources(lessonId: string): Promise<LessonResourcesResponse>
  getLessonPracticeSets(lessonId: string): Promise<LessonPracticeSets>
  startPracticeAttempt(lessonId: string, packageId: string): Promise<PracticeAttemptView>
  getPracticeAttempt(attemptId: string): Promise<PracticeAttemptView | PracticeSubmissionResult>
  /** A submitted attempt read-only: its questions and essays, and the result it was given. Rejects with `ATTEMPT_NOT_SUBMITTED` while open. */
  getPracticeAttemptReview(attemptId: string): Promise<PracticeAttemptReview>
  submitPracticeAttempt(attemptId: string, request: PracticeSubmissionRequest): Promise<PracticeSubmissionResult>
  /**
   * Sends one essay of a Practice set for grading (it costs points). Resolves with the grade; rejects with
   * `INSUFFICIENT_POINTS`, `GRADING_UNAVAILABLE`, `DAILY_LIMIT_REACHED` or `VALIDATION_FAILED` (an empty or too short
   * essay). The same `requestId` is graded and charged once.
   */
  submitPracticeEssay(attemptId: string, questionVersionId: string, request: PracticeEssayRequest): Promise<EssayGrade>
  /**
   * Sends one essay of a Practice set to the examiner the learner chose, instead of the AI (one Premium grading credit, no
   * points). Resolves with the essay, status `AWAITING_EXAMINER`; the examiner's grade later counts toward mastery. Rejects
   * with `HUMAN_GRADING_CREDIT_REQUIRED` (402), `EXAMINER_UNAVAILABLE`, `EXAMINER_REVIEW_PENDING` or `ESSAY_ALREADY_GRADED`.
   * The same `requestId` continues the same essay.
   */
  submitPracticeEssayToExaminer(attemptId: string, questionVersionId: string,
    request: PracticeEssayRequest & { examinerId: string }): Promise<{ submissionId: string; status: string }>
  /** The learner's knowledge tree for one course. Rejects with `COURSE_NOT_OPEN` or `COURSE_NOT_JOINED`. */
  getLearnerTree(courseId: string): Promise<LearnerTree>
  /**
   * Starts free practice on one point. Costs hearts like Practice. Rejects with `HEARTS_DEPLETED`, `REVIEW_REQUIRED`,
   * `FREE_PRACTICE_EXHAUSTED` or `FREE_PRACTICE_UNAVAILABLE`. Answers go through `submitPracticeAttempt`.
   */
  startFreePractice(knowledgePointId: string): Promise<PracticeAttemptView>
  /** At most five optional things worth doing next. They never block the learning path; an empty list is normal. */
  getSuggestions(): Promise<Suggestion[]>
  /** Reviews the learner owes, and weak or due points they may review when they choose. */
  getReviewBasket(): Promise<ReviewBasket>
  /** How many required reviews and due points wait in the basket; cheap enough for a badge on every page. */
  getReviewBasketSummary(): Promise<ReviewBasketSummary>
  /** The kinds of mistake the learner made in Reading and Listening: unfixed first, most frequent first. */
  getErrorPatterns(): Promise<ErrorPattern[]>
  /**
   * Starts (or returns) an optional review of the point and gives its first set; resolves with the review to open.
   * Rejects with `REVIEW_REQUIRED` while a required review is open.
   */
  startBasketReview(knowledgePointId: string): Promise<{ reviewId: string }>
  /** The learner's hearts. A set that costs hearts is refused with `HEARTS_DEPLETED` once they reach zero. */
  getHearts(): Promise<HeartsStatus>
  /**
   * Fills the hearts for `HeartsStatus.refillCost` points. The same `requestId` is charged once. Rejects with
   * `HEARTS_FULL`, `INSUFFICIENT_POINTS` or `ACCESS_UNAVAILABLE` (nothing charged).
   */
  refillHearts(requestId: string): Promise<HeartsStatus>
  getProgress(): Promise<LearnerProgress>
  getStreak(): Promise<StreakStatus>
  /**
   * Buys a streak freeze with points; the same `requestId` is charged once. Rejects with `FREEZE_ALREADY_OWNED`,
   * `NO_STREAK_TO_PROTECT`, `FREEZE_LIMIT`, `INSUFFICIENT_POINTS` or `ACCESS_UNAVAILABLE` (nothing charged).
   */
  buyStreakFreeze(requestId: string): Promise<StreakStatus>
  getQuests(): Promise<DailyQuests>
  getBadges(): Promise<Badge[]>
  getLeague(): Promise<League>
  /** Closed weeks, newest first. `weeks` is 1 to 26. */
  getLeagueHistory(weeks: number): Promise<LeagueHistoryEntry[]>
  getWritingSubmission(submissionId: string): Promise<WritingSubmissionResult>
  completeLesson(lessonId: string): Promise<LessonCompletionResult>
  /** Answers every question of one exercise block of the lesson; the server grades it and tells if the lesson is done. */
  submitLessonExercise(lessonId: string, blockId: string, request: ExerciseSubmissionRequest): Promise<LessonExerciseResult>
  getReview(reviewId: string): Promise<ReviewDetail>
  submitReview(reviewId: string, request: ReviewSubmissionRequest): Promise<ReviewSubmissionResult>
  submitTheoryCheck(reviewId: string, request: TheoryCheckRequest): Promise<TheoryCheckResult>
  /** The probes the review opened on its prerequisites, and the conclusion once none is left open. */
  getDiagnostic(sessionId: string): Promise<Diagnostic>
  getDiagnosticProbe(sessionId: string, probeId: string): Promise<DiagnosticProbe>
  submitDiagnosticProbe(
    sessionId: string,
    probeId: string,
    request: DiagnosticProbeSubmissionRequest,
  ): Promise<DiagnosticProbeSubmission>
  /** Closes the probes still open and concludes from the ones answered; rejects with `DIAGNOSIS_PROBE_REQUIRED` before any is. */
  skipDiagnostic(sessionId: string): Promise<Diagnostic>
  createTestAssignment(topicId: string): Promise<TestAssignment>
  /** Course final test when `GET /courses` reports `testStatus = AVAILABLE`. */
  createCourseTestAssignment(courseId: string): Promise<TestAssignment>
  /** The practice tests the course places after its chặng, with the learner's status for each. */
  listPracticeTests(courseId: string): Promise<PracticeTestMilestone[]>
  /** A practice test whose status is `AVAILABLE` or `DONE`; a retake keeps the first result for the score. */
  createPracticeTestAssignment(courseId: string, packageId: string): Promise<TestAssignment>
  createAttempt(request: StartAttemptRequest): Promise<AssessmentAttempt>
  cancelAttempt(attemptId: string): Promise<void>
  getAttemptStructure(attemptId: string): Promise<AttemptStructure>
  saveItemResponse(attemptId: string, itemId: string, request: SaveItemResponseRequest): Promise<AttemptItemResponse>
  submitAttempt(attemptId: string): Promise<AssessmentAttempt>
  getCourseTestFeedback(attemptId: string): Promise<CourseTestFeedback>
  getAttemptResult(attemptId: string): Promise<AttemptResult>
}

export interface MockLearningControls {
  reset(): void
  /** While on, every call fails with 500. A toggle rather than one-shot, since StrictMode doubles effect requests. */
  setServerFailing(failing: boolean): void
}
