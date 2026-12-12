import { PencilLine } from 'lucide-react'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { useAdminResource } from '../../lib/useAdminResource'
import { latestRubricVersion } from '../api/rubricApi'
import { rubricRequest } from '../lib/rubricDraft'
import type { Rubric, RubricRequest } from '../types'

export function RubricVersionDraftAction({ rubric, disabled, onCreate }: {
  rubric: Rubric; disabled: boolean; onCreate: (body: RubricRequest) => void
}) {
  const history = useAdminResource(`rubric-versions|${rubric.code}`, (signal) => latestRubricVersion(rubric.code, signal))
  // The number follows the whole history, retired versions included, so it is shown only once that history is known.
  const version = history.status === 'success' && history.data !== null ? history.data + 1 : null
  return <>
    <button className="adm-btn adm-btn--primary" type="button" disabled={version === null || disabled} onClick={() => {
      if (version !== null && !disabled) onCreate({ ...rubricRequest(rubric), version })
    }}><PencilLine aria-hidden="true" size={16} />{version === null ? 'Tạo bản nháp' : `Tạo bản nháp ${version}`}</button>
    {history.status === 'loading' || history.status === 'error' ? <div className="rb-head__note">
      {history.status === 'loading' ? <AdminLoading label="Đang tải lịch sử phiên bản rubric…" /> : null}
      {history.status === 'error' ? <AdminError message={`Không tải được lịch sử phiên bản. ${history.error}`} onRetry={history.reload} /> : null}
    </div> : null}
  </>
}
