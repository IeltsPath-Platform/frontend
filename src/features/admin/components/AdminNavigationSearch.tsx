import { Search } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useAdminSearch } from '../adminSearch'
import { QUESTION_DRAFTS_ENABLED } from '../ai-drafts/draftFlags'

const PLACEHOLDERS: Record<string, string> = {
  '/admin/users': 'Tìm tên hoặc email người dùng',
  '/admin/services': 'Tìm dịch vụ',
  '/admin/dead-letters': 'Tìm dịch vụ hoặc hàng đợi',
  '/content-author/courses': 'Tìm mã, tên khóa học hoặc chủ đề',
  '/content-author/practice-tests': 'Tìm mã hoặc tiêu đề đề luyện',
  '/content-author/placement-tests': 'Tìm mã hoặc tiêu đề đề đầu vào',
  '/content-author/mock-tests': 'Tìm mã hoặc tiêu đề đề thi thử',
  '/content-author/packages': 'Tìm mã hoặc tiêu đề gói',
  '/content-author/writing-review-sets': 'Tìm mã, tên kiến thức hoặc mã gói',
  '/content-author/questions': 'Tìm mã câu hỏi',
  '/content-author/error-types': 'Tìm mã hoặc tên lỗi',
  '/content-author/rubrics': 'Tìm mã rubric',
  '/content-author/vocabulary': 'Tìm từ vựng, chủ đề hoặc bộ từ',
  '/content-author/examiner-review': 'Tìm mã bài hoặc giám khảo',
  '/content-author/knowledge-graph': 'Tìm điểm kiến thức',
  '/examiner/knowledge-graph': 'Tìm điểm kiến thức',
  '/examiner/grading/writing': 'Tìm mã bài Writing',
  '/examiner/grading/speaking': 'Tìm mã bài Speaking',
  '/examiner/work-items': 'Tìm mã công việc hoặc mã báo cáo',
  '/point-management/sale-manager/batches': 'Tìm mã hoặc nhãn đợt key',
  '/point-management/sale-manager/overview': 'Tìm sản phẩm, đợt key hoặc nhân viên',
  '/point-management/sale-manager/issue': 'Tìm mã hoặc tên sản phẩm',
  '/point-management/sale-manager/points': 'Tìm tên hoặc email học viên',
  '/point-management/sale/issue': 'Tìm sản phẩm hoặc đợt key',
  '/point-management/sale/issued': 'Tìm 4 ký tự cuối của key đã cấp',
}

/** Only list routes with a search consumer expose the navigation input. */
export function AdminNavigationSearch() {
  const { pathname } = useLocation()
  const { query, setQuery, submitQuery } = useAdminSearch()
  const path = pathname.replace(/\/$/, '')
  const placeholder = PLACEHOLDERS[path]
    ?? (path === '/content-author/ai-drafts' && QUESTION_DRAFTS_ENABLED ? 'Tìm mã hoặc tên nguồn bản nháp' : undefined)
    ?? (/^\/point-management\/sale-manager\/batches\/(?!new$)[^/]+$/.test(path) ? 'Tìm 4 ký tự cuối của key trong đợt' : undefined)
  if (!placeholder) return null
  return <label className="adm-search">
    <Search aria-hidden="true" size={16} />
    <span className="adm-sr-only">{placeholder}</span>
    <input onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') submitQuery?.() }} placeholder={placeholder} type="search" value={query} />
  </label>
}
