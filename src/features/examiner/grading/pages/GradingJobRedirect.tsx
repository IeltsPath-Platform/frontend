import { Navigate, useParams } from 'react-router-dom'
import { z } from 'zod'
import { AdminError, AdminLoading } from '@/features/admin/components/AdminState'
import { useAdminResource } from '@/features/admin/lib/useAdminResource'
import { AdminPage } from '@/features/admin/pages/AdminPage'
import { listMyOpenGradingJobs } from '../api/examinerGradingApi'
import { queuePath } from '../lib/gradingLabels'

/** The examiner's home, where a notice about a job that is no longer open leads. */
const HOME = '/examiner'

/**
 * Where a notice about one grading job ("a learner chose you", "a job is late soon") leads: the queue of that job's skill. The
 * notice only knows the job, not whether it is Writing or Speaking, so the examiner's open jobs are read to find out. A job that
 * is no longer open (graded, or given to someone else after it was late) leads to the examiner's home.
 */
export function GradingJobRedirect() {
  const { jobId } = useParams<{ jobId: string }>()
  const id = z.guid().safeParse(jobId)
  const jobs = useAdminResource(`grading-job-queue:${jobId}`, (signal) => listMyOpenGradingJobs(signal, id.success ? id.data : 'invalid'))

  if (!id.success) return <Navigate replace to={HOME} />
  if (jobs.status === 'success' && jobs.data) {
    const entry = jobs.data.entries.find((item) => item.id === id.data)
    return <Navigate replace to={entry ? queuePath(entry.skill) : HOME} />
  }
  return (
    <AdminPage title="Hàng đợi chấm bài">
      {jobs.status === 'error' ? <AdminError message={jobs.error!} onRetry={jobs.reload} /> : <AdminLoading />}
    </AdminPage>
  )
}
