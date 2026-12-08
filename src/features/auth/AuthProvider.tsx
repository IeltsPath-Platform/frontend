import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { clearAuthSession, hydrateAuthSession, useAuthSession } from './authSession'
import { onSessionExpired } from '@/lib/httpClient'

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const { hydrated } = useAuthSession()
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    void hydrateAuthSession(() => setUnavailable(true))
    onSessionExpired(() => {
      clearAuthSession()
    })
    return () => onSessionExpired(null)
  }, [])

  function retry() {
    setUnavailable(false)
    void hydrateAuthSession(() => setUnavailable(true))
  }

  if (!hydrated && unavailable) {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-background p-6 text-center" role="alert">
        <h1 className="text-lg font-semibold">Hệ thống đang gián đoạn</h1>
        <p className="text-sm text-muted-foreground">Chưa khôi phục được phiên đăng nhập. Bạn không bị đăng xuất.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={retry} type="button">Thử lại</Button>
          <Button onClick={clearAuthSession} type="button" variant="outline">Tiếp tục không đăng nhập</Button>
        </div>
      </div>
    )
  }

  if (!hydrated) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background text-sm text-muted-foreground">
        Đang khôi phục phiên đăng nhập…
      </div>
    )
  }

  return children
}
