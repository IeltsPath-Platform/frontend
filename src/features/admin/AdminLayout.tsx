import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ChevronsLeft } from 'lucide-react'
import { ErrorBoundary } from '@/app/ErrorBoundary'
import { useAuthSession } from '@/features/auth/authSession'
import type { StaffArea } from '@/features/auth/staffRoles'
import { AdminBrand } from './AdminBrand'
import { menuEntriesFor } from './adminMenu'
import { AdminSearchProvider } from './AdminSearchProvider'
import { AdminSidebar } from './AdminSidebar'
import { AdminTopbar } from './AdminTopbar'
import './admin.css'

const COLLAPSED_KEY = 'adm.sidebar.collapsed'

function readCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

/** The admin area's own frame. It never renders the learner site navigation or footer. */
export function AdminLayout({ area = 'admin' }: { area?: StaffArea }) {
  const { roles } = useAuthSession()
  const { pathname } = useLocation()
  // The sidebar remembers whether it was narrowed, so it stays that way from one visit to the next.
  const [collapsed, setCollapsed] = useState(readCollapsed)

  function toggleSidebar() {
    setCollapsed((current) => {
      try {
        window.localStorage.setItem(COLLAPSED_KEY, current ? '0' : '1')
      } catch {
        // Private mode can refuse storage; the sidebar still toggles for this visit.
      }
      return !current
    })
  }

  return (
    <AdminSearchProvider>
      <div className={`adm-theme adm-shell${collapsed ? ' is-collapsed' : ''}`}>
        <a className="adm-skip" href="#admin-main">Bỏ qua điều hướng</a>
        <aside className="adm-side">
          <AdminBrand />
          <AdminSidebar entries={menuEntriesFor(roles, area)} />
          <button
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
            className="adm-side__toggle"
            onClick={toggleSidebar}
            title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
            type="button"
          >
            <ChevronsLeft aria-hidden="true" size={20} />
            <span aria-hidden="true" className="adm-nav__label">Thu gọn menu</span>
          </button>
        </aside>
        <div className="adm-page">
          <AdminTopbar />
          <main className="adm-main" id="admin-main">
            <ErrorBoundary key={pathname} title="Không thể hiển thị trang quản trị">
              <Outlet />
            </ErrorBoundary>
          </main>
        </div>
      </div>
    </AdminSearchProvider>
  )
}
