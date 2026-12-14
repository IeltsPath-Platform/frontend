import { useMemo } from 'react'
import { useAdminResource } from '../../lib/useAdminResource'
import { fetchErrorTypes } from '../api/errorTypeApi'
import type { ErrorType } from '../types'

/** The error codes a question may carry: active and reviewed. Empty until they are in, and when they cannot be loaded. */
export function useApprovedErrorTypes(): readonly ErrorType[] {
  const { data } = useAdminResource('approved-error-types', fetchErrorTypes)
  return useMemo(() => (data ?? []).filter((type) => type.status === 'ACTIVE' && type.reviewStatus === 'APPROVED'), [data])
}
