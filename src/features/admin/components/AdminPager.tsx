/** Previous and next for a list shown page by page. `page` starts at 1. */
export function AdminPager({ page, pageCount, total, noun, onPage }: {
  page: number
  pageCount: number
  total: number
  noun: string
  onPage: (page: number) => void
}) {
  return (
    <nav aria-label={`Phân trang ${noun}`} className="adm-pager">
      <span>{total.toLocaleString('vi-VN')} {noun} · Trang {page} / {Math.max(1, pageCount)}</span>
      <span className="adm-pager__buttons">
        <button className="adm-btn adm-btn--small" disabled={page <= 1} onClick={() => onPage(page - 1)} type="button">‹ Trước</button>
        <button className="adm-btn adm-btn--small" disabled={page >= pageCount} onClick={() => onPage(page + 1)} type="button">Sau ›</button>
      </span>
    </nav>
  )
}
