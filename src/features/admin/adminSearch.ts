import { createContext, useContext, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

/** The topbar keyword is sent to the current page's list API. */
export interface AdminSearchValue {
  query: string
  setQuery: (query: string) => void
  submitQuery?: () => void
  submittedQuery?: string
  submission?: number
}

export const AdminSearchContext = createContext<AdminSearchValue>({ query: '', setQuery: () => {} })

export function useAdminSearch(): AdminSearchValue {
  return useContext(AdminSearchContext)
}

/** Remote lists wait until typing settles; a keyword never carries across routes. */
export function useDebouncedAdminSearch(): string {
  const { query, submittedQuery, submission = 0 } = useAdminSearch()
  const { pathname } = useLocation()
  const [settled, setSettled] = useState({ pathname, query: query.trim(), submission })
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled({ pathname, query: query.trim(), submission }), 300)
    return () => window.clearTimeout(timer)
  }, [pathname, query, submission])
  if (settled.pathname === pathname && settled.submission !== submission && submittedQuery !== undefined) return submittedQuery
  return settled.pathname === pathname ? settled.query : ''
}
