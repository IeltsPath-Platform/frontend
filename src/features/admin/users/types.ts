import { z } from 'zod'

export const USER_ROLES = ['ADMIN', 'CUSTOMER', 'CONTENT_AUTHOR', 'EXAMINER', 'SALES_STAFF', 'STAFF_MANAGER'] as const
export const USER_STATUSES = ['ACTIVE', 'INACTIVE', 'LOCKED', 'PENDING_VERIFY', 'DELETED'] as const
export const LOCK_REASONS = ['SPAM', 'ABUSE', 'SECURITY', 'USER_REQUEST', 'OTHER'] as const
/** Every role, in the order the admin screens list them (choices, filter, counts). */
export const ASSIGNABLE_USER_ROLES = ['ADMIN', 'CONTENT_AUTHOR', 'EXAMINER', 'STAFF_MANAGER', 'SALES_STAFF', 'CUSTOMER'] as const

export type UserRole = (typeof USER_ROLES)[number]
export type UserStatus = (typeof USER_STATUSES)[number]
export type LockReason = (typeof LOCK_REASONS)[number]
/** Learners register themselves; the administrator creates every other kind of account. */
export const STAFF_ROLES = ASSIGNABLE_USER_ROLES.filter((role) => role !== 'CUSTOMER')

export const roleSchema = z.object({
  id: z.string(),
  name: z.enum(USER_ROLES),
  description: z.string().nullable().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
})

export const userSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  fullName: z.string(),
  phoneNumber: z.string().nullable().optional(),
  status: z.enum(USER_STATUSES),
  roles: z.array(roleSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
  /** False for an account that only signs in with Google, which has no password to reset. */
  hasPassword: z.boolean().optional(),
  emailVerified: z.boolean().optional(),
  /** The root administrator: the only account that changes roles and manages other administrators. */
  rootAdmin: z.boolean().optional(),
})

export type User = z.infer<typeof userSchema>

export const userStatsSchema = z.object({
  total: z.number(),
  byStatus: z.record(z.string(), z.number()),
  byRole: z.record(z.string(), z.number()),
})
export type UserStats = z.infer<typeof userStatsSchema>

export const authEventPageSchema = z.object({
  items: z.array(z.object({
    id: z.string(),
    eventType: z.string(),
    detail: z.record(z.string(), z.string()).nullable().optional(),
    createdAt: z.string(),
  })),
  total: z.number(),
})
export type AuthEvent = z.infer<typeof authEventPageSchema>['items'][number]
export type CreateUserInput = {
  email: string
  password: string
  fullName: string
  phoneNumber?: string
  roles: UserRole[]
}
