import type { ReactNode } from 'react'
import { primaryRole, USER_STATUS_LABEL } from '../lib/userLabels'
import type { User } from '../types'
import { AccountAuditLog } from './AccountAuditLog'
import { RoleBadge } from './RoleBadge'
import '../user-details.css'

const dateTime = (value: string) => new Date(value).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div className="ud-fact"><dt>{label}</dt><dd>{children}</dd></div>
}

/** What an administrator reads about one account: who it is, how it signs in, and what has been done to it. */
export function UserDetails({ user, actorName }: { user: User; actorName: (actorId: string) => string }) {
  const tone = (primaryRole(user.roles) ?? 'customer').toLowerCase()
  return (
    <div className="ud">
      <div className="ud-side">
        <header className={`ud-profile um-role--${tone}`}>
          <span aria-hidden="true" className="um-avatar ud-avatar">{(user.fullName || user.email).charAt(0)}</span>
          <div className="ud-profile__text">
            <strong className="ud-profile__name">{user.fullName || 'Chưa có họ tên'}</strong>
            <span className="ud-profile__email">{user.email}</span>
            <div className="um-badges ud-profile__badges">
              {user.roles.map((role) => <RoleBadge key={role.id} role={role.name} />)}
              <span className={`adm-badge um-status um-status--${user.status.toLowerCase()}`}>{USER_STATUS_LABEL[user.status]}</span>
              {user.rootAdmin ? <span className="adm-badge um-root-badge" title="Duy nhất được phân quyền và quản lý tài khoản quản trị khác">Quản trị viên gốc</span> : null}
            </div>
          </div>
        </header>

        <dl className="ud-facts">
          <Fact label="Số điện thoại">{user.phoneNumber || <span className="adm-muted">Chưa cung cấp</span>}</Fact>
          <Fact label="Email">
            <span className={`adm-badge ${user.emailVerified ? 'adm-badge--ok' : 'adm-badge--warn'}`}>{user.emailVerified ? 'Đã xác minh' : 'Chưa xác minh'}</span>
          </Fact>
          <Fact label="Cách đăng nhập">{user.hasPassword === false ? 'Chỉ bằng Google (chưa đặt mật khẩu)' : 'Email và mật khẩu'}</Fact>
          <Fact label="Ngày tạo">{dateTime(user.createdAt)}</Fact>
          <Fact label="Cập nhật lần cuối">{dateTime(user.updatedAt)}</Fact>
        </dl>
      </div>

      <AccountAuditLog actorName={actorName} userId={user.id} />
    </div>
  )
}
