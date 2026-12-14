import { useMemo } from 'react'
import { useAuthSession } from '@/features/auth/authSession'
import { API_BASE_URL } from '@/lib/env'
import { getAccessToken } from '@/lib/httpClient'
import { createAccessClient } from './accessApi'
import type { AccessClient } from './accessApi'

/** The access-service client of the signed-in learner; undefined for a guest, so the screen asks them to sign in. */
export function useSessionAccessClient(): AccessClient | undefined {
  const { isLoggedIn } = useAuthSession()
  // The token is set before the session reports a signed-in user, so it is there whenever isLoggedIn is true.
  return useMemo(() => {
    const token = getAccessToken()
    return isLoggedIn && token ? createAccessClient({ baseUrl: API_BASE_URL, accessToken: token }) : undefined
  }, [isLoggedIn])
}
