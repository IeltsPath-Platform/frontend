import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface ProfileModalProps {
  labelledBy: string
  onClose: () => void
  busy?: boolean
  children: ReactNode
}

/**
 * Renders profile dialogs into `document.body` so ancestor transforms (such as card hover lifts)
 * cannot trap `position: fixed` inside the card. Locks body scroll and closes on Escape while idle.
 */
export function ProfileModal({ labelledBy, onClose, busy = false, children }: ProfileModalProps) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  useEffect(() => {
    if (busy) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [busy, onClose])

  return createPortal(
    <div className="profile-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
      {children}
    </div>,
    document.body,
  )
}
