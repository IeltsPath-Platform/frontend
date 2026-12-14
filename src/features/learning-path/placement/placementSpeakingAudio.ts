import { z } from 'zod'
import { apiRequest } from '@/lib/httpClient'

const signedUrl = z.object({ url: z.string().min(1), expiresInSeconds: z.number() })

/** Which test the result belongs to: the placement test and the mock exam serve their audio under their own result. */
export type SpeakingResultKind = 'placement-result' | 'mock-result'

const audioPath = (result: SpeakingResultKind, attemptId: string, kind: 'recordings' | 'model-answers', index: number) =>
  `/api/assessments/attempts/${z.guid().parse(attemptId)}/${result}/${kind}/${z.int().nonnegative().parse(index)}/url`

/** A short-lived address of one Speaking answer of the learner's test, once an examiner graded it. */
export async function speakingRecordingUrl(result: SpeakingResultKind, attemptId: string, index: number) {
  return signedUrl.parse(await apiRequest<unknown>(audioPath(result, attemptId, 'recordings', index), { auth: true })).url
}

/** A short-lived address of the model answer the examiner recorded for one Speaking question of that test. */
export async function speakingModelAnswerUrl(result: SpeakingResultKind, attemptId: string, index: number) {
  return signedUrl.parse(await apiRequest<unknown>(audioPath(result, attemptId, 'model-answers', index), { auth: true })).url
}
