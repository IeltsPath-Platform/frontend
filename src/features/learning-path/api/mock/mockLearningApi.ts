import { ApiError } from '../apiError'
import type { LearningApi, MockLearningControls } from '../learningApi'
import * as lessons from './mockLessonHandlers'
import { clearState, createInitialState, loadState, saveState, type KeyValueStorage, type MockState } from './mockState'
import { createMockGamification } from './mockGamification'
import { pendingReviewRefs } from './mockProgress'
import { mockReviewBasket, mockSuggestions } from './mockGuide'
import { MOCK_TREE_POINTS } from './mockTree'
import * as tests from './mockTestHandlers'

export interface MockLearningApiOptions {
  storage?: KeyValueStorage | null
  latencyMs?: number
  now?: () => Date
}

export type MockLearningApi = LearningApi & MockLearningControls

export function createMockLearningApi({ storage = null, latencyMs = 0, now = () => new Date() }: MockLearningApiOptions = {}): MockLearningApi {
  let state: MockState = loadState(storage)
  let serverFailing = false
  const gamification = createMockGamification()

  async function respond<T>(handler: (current: MockState) => T): Promise<T> {
    if (latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, latencyMs))
    if (serverFailing) throw new ApiError(500, 'SERVER_ERROR', 'Máy chủ đang gặp sự cố. Vui lòng thử lại.')
    const draft = structuredClone(state)
    const result = handler(draft)
    state = draft
    saveState(storage, state)
    return structuredClone(result)
  }

  /** Replaying a `requestId` returns the stored outcome instead of grading twice. */
  function idempotent<T>(requestId: string, handler: (current: MockState) => T) {
    return respond((current) => {
      if (requestId in current.processedRequests) return current.processedRequests[requestId] as T
      const result = handler(current)
      current.processedRequests[requestId] = result
      return result
    })
  }

  const timestamp = () => now().toISOString()

  return {
    getPlacementOptions: async () => ({
      pools: [{ pool: 'BAND_0_3', examCount: 0 }, { pool: 'BAND_3_5', examCount: 0 }, { pool: 'BAND_5_9', examCount: 0 }],
      limitPer24h: 3, retakesLeft: 0, nextRetakeAt: null, hasPlacement: false, currentBand: null, openAssignment: null,
    }),
    assignPlacementTest: async () => {
      throw new ApiError(404, 'NO_PLACEMENT_TEST', 'Mock learning không có đề đầu vào.')
    },
    releasePlacementAssignment: async () => {},
    saveLearningGoal: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không lưu mục tiêu học.')
    },
    getActiveLearningGoal: async () => null,
    getCurrentPlacementAttempt: async () => null,
    listAttemptResponses: async () => [],
    startAttemptSection: async () => {},
    completeAttemptSection: async () => {},
    getPlacementResult: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có kết quả placement.')
    },
    submitLearnerSubmission: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không nhận bài Writing/Speaking của placement.')
    },
    listCourses: () => respond(lessons.listCourses),
    unlockCourse: async () => { throw new ApiError(404, 'NOT_FOR_SALE', 'Mock learning không hỗ trợ giao dịch mở khóa. Dùng API thật để mua bằng Points.') },
    listTopics: () => respond(lessons.listTopics),
    getPendingReviews: () => respond(pendingReviewRefs),
    getTopicLessons: (topicId) => respond((s) => lessons.getTopicLessons(s, topicId)),
    getLesson: (lessonId) => respond((s) => lessons.getLesson(s, lessonId)),
    getLessonResources: (lessonId) => respond((s) => lessons.getLessonResources(s, lessonId)),
    ...gamification,
    // A small fixed tree so the tree screen can be worked on offline; the mock has no practice sets to start from it.
    getLearnerTree: async (courseId) => ({ courseId, knowledgePoints: MOCK_TREE_POINTS }),
    startFreePractice: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có practice set. Dùng HTTP thật để luyện tự do.')
    },
    // The guide is drawn from the fixed tree so both screens can be worked on offline; nothing can be started from it.
    getSuggestions: () => respond(() => mockSuggestions()),
    getReviewBasket: () => respond((s) => mockReviewBasket(pendingReviewRefs(s), now())),
    getReviewBasketSummary: () => respond((s) => {
      const basket = mockReviewBasket(pendingReviewRefs(s), now())
      return { required: basket.required.length, due: basket.due.length }
    }),
    // The mock keeps no answer log, so it has no counted mistakes.
    getErrorPatterns: () => respond(() => []),
    // Only a point with a repeated mistake has a mock review (its error-pattern review); others need the real API.
    startBasketReview: (knowledgePointId) => respond((s) => lessons.startErrorPatternReview(s, knowledgePointId)),
    // The mock has no Practice, so nothing ever costs a heart: the hearts stay full.
    getHearts: async () => ({ hearts: 5, maxHearts: 5, nextHeartAt: null, refillCost: 5 }),
    refillHearts: async () => {
      throw new ApiError(409, 'HEARTS_FULL', 'Tim đã đầy.')
    },
    getWritingSubmission: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có writing submission.')
    },
    completeLesson: (lessonId) => respond((s) => lessons.completeLesson(s, lessonId)),
    getLessonPracticeSets: async (lessonId) => ({
      lessonId,
      skill: 'READING',
      lessonCompleted: true,
      practiceStatus: 'PASSED',
      practicePassReason: 'NO_PRACTICE',
      items: [],
    }),
    submitLessonExercise: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có bài tập trong bài học. Dùng HTTP thật để làm bài tập.')
    },
    startPracticeAttempt: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có practice set. Dùng HTTP thật để luyện thêm.')
    },
    getPracticeAttempt: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có practice attempt.')
    },
    getPracticeAttemptReview: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có practice attempt.')
    },
    submitPracticeAttempt: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có practice attempt.')
    },
    submitPracticeEssay: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có bài viết luyện thêm.')
    },
    submitPracticeEssayToExaminer: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có bài viết luyện thêm.')
    },
    getReview: (reviewId) => respond((s) => lessons.getReview(s, reviewId)),
    submitReview: (reviewId, request) => idempotent(request.requestId, (s) => lessons.submitReview(s, reviewId, request)),
    submitTheoryCheck: async (reviewId) => ({
      reviewId,
      correct: 0,
      total: 0,
      stage: 'PRACTICE',
      results: [],
    }),
    // The mock reviews never open a prerequisite diagnosis.
    getDiagnostic: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có chẩn đoán kiến thức nền.')
    },
    getDiagnosticProbe: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có chẩn đoán kiến thức nền.')
    },
    submitDiagnosticProbe: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có chẩn đoán kiến thức nền.')
    },
    skipDiagnostic: async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có chẩn đoán kiến thức nền.')
    },
    createTestAssignment: (topicId) => respond((s) => tests.createTestAssignment(s, topicId)),
    createCourseTestAssignment: (courseId) => respond((s) => tests.createCourseTestAssignment(s, courseId)),
    // The mock course has no practice-test milestones.
    listPracticeTests: () => respond(() => []),
    createPracticeTestAssignment: (courseId) => respond(() => {
      throw new ApiError(404, 'NOT_FOUND', 'Mock learning không có đề luyện theo mốc.', { courseId })
    }),
    createAttempt: (request) => respond((s) => tests.createAttempt(s, request, timestamp())),
    cancelAttempt: async () => {},
    getAttempt: (attemptId) => respond((s) => tests.getAttempt(s, attemptId)),
    getAttemptStructure: (attemptId) => respond((s) => tests.getAttemptStructure(s, attemptId)),
    saveItemResponse: (attemptId, itemId, request) => respond((s) => tests.saveItemResponse(s, attemptId, itemId, request, timestamp())),
    submitAttempt: (attemptId) => respond((s) => tests.submitAttempt(s, attemptId, timestamp())),
    getCourseTestFeedback: (attemptId) => respond((s) => tests.getCourseTestFeedback(s, attemptId)),
    getAttemptResult: (attemptId) => respond((s) => tests.getAttemptResult(s, attemptId)),
    reset() {
      clearState(storage)
      state = createInitialState()
      serverFailing = false
    },
    setServerFailing(failing) {
      serverFailing = failing
    },
  }
}
