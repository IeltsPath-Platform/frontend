import { useState } from 'react'
import { z } from 'zod'
import { useDebouncedAdminSearch } from '../../adminSearch'
import { AdminDrawer } from '../../components/AdminLayer'
import { AdminSwitch } from '../../components/AdminSwitch'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { AdminPage } from '../../pages/AdminPage'
import { ContentListFooter } from '../../course-drafts/components/ContentListFooter'
import { useContentList, useContentSearchText } from '../../course-drafts/lib/useContentList'
import { contentSummary } from '../../course-drafts/api/contentSearchApi'
import { useAdminResource } from '../../lib/useAdminResource'
import { packageListItemSchema } from '../types'
import { PackagePreviewDialog } from '../components/PackagePreviewDialog'
import '../packages.css'

const coverageSchema = z.object({ code: z.string(), name: z.string().nullable(), promptCount: z.number(), packageCount: z.number(), short: z.boolean() })

function ContributingPackages({ code }: { code: string }) {
  const [text, setText] = useState('')
  const q = useContentSearchText(text)
  const list = useContentList(`writing-review-coverage/${encodeURIComponent(code)}/packages`, packageListItemSchema, { q })
  const [preview, setPreview] = useState<{ id: string; title: string } | null>(null)
  return <>
    <input className="adm-input" type="search" aria-label="Tìm gói đóng góp" value={text} onChange={(event) => setText(event.target.value)} />
    {list.status === 'loading' ? <AdminLoading /> : null}
    {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
    <div className="adm-table-wrap"><table className="adm-table"><thead><tr><th className="adm-stt">STT</th><th>Gói</th><th>Hành động</th></tr></thead><tbody>
      {list.items.map((row, index) => <tr key={row.id}><td>{index + 1}</td><td>{row.code} · {row.title}</td><td><button className="adm-btn" onClick={() => setPreview({ id: row.id, title: row.title })}>Xem</button></td></tr>)}
    </tbody></table></div>
    <ContentListFooter list={list} noun="gói" />
    {preview ? <PackagePreviewDialog published packageId={preview.id} title={preview.title} onClose={() => setPreview(null)} /> : null}
  </>
}

export function WritingReviewSetsPage() {
  const q = useDebouncedAdminSearch()
  const [onlyShort, setOnlyShort] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const list = useContentList('writing-review-coverage', coverageSchema, { q, coverage: onlyShort ? 'SHORTAGE' : 'ALL' }, { getId: (row) => row.code })
  const counts = useAdminResource(`coverage-counts:${q}`, (signal) => contentSummary('writing-review-coverage', { q }, signal))
  return <AdminPage title="Đề ôn Writing theo KP">
    <div className="adm-package-workspace">
      <AdminSwitch checked={onlyShort} onChange={setOnlyShort}>Chỉ hiện KP dưới 3 đề</AdminSwitch>
      {counts.data ? <p className="adm-pkg-counts">{counts.data.coverage?.ALL ?? 0} KP · {counts.data.coverage?.SHORTAGE ?? 0} KP dưới 3 đề</p> : null}
      {counts.status === 'error' ? <AdminError message={counts.error!} onRetry={counts.reload} /> : null}
      {list.status === 'loading' ? <AdminLoading label="Đang tải đề ôn Writing…" /> : null}
      {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
      <div className="adm-table-wrap"><table className="adm-table adm-table--sticky" aria-label="Đề ôn Writing theo KP"><thead><tr><th className="adm-stt">STT</th><th>Knowledge point</th><th>Số đề</th><th>Gói</th><th>Cảnh báo</th><th>Hành động</th></tr></thead><tbody>
        {list.items.map((row, index) => <tr key={row.code}><td>{index + 1}</td><td>{row.code}{row.name ? ` · ${row.name}` : ''}</td><td>{row.promptCount}</td><td>{row.packageCount}</td><td>{row.short ? <span className="adm-badge adm-badge--warn">Dưới 3 đề</span> : '—'}</td><td><button className="adm-btn" disabled={!row.packageCount} onClick={() => setSelected(row.code)}>Xem gói</button></td></tr>)}
        {!list.items.length ? <tr><td colSpan={6}>Chưa có knowledge point nào.</td></tr> : null}
      </tbody></table></div>
      <ContentListFooter list={list} noun="KP" />
      {selected ? <AdminDrawer title={`Gói đóng góp · ${selected}`} onClose={() => setSelected(null)}>{() => <ContributingPackages code={selected} />}</AdminDrawer> : null}
    </div>
  </AdminPage>
}
