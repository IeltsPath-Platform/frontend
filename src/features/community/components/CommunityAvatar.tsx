import { useState } from 'react'

interface CommunityAvatarProps {
  name: string
  url?: string | null
  className?: string
  as?: 'span' | 'div'
}

/** The person's photo when it is a public https URL that loads; their first initial otherwise. */
export function CommunityAvatar({ name, url, className = '', as: Tag = 'span' }: CommunityAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const showImage = Boolean(url?.startsWith('https://')) && failedUrl !== url
  return (
    <Tag className={`community-avatar ${className}`.trim()} aria-hidden="true">
      {showImage
        ? <img src={url ?? undefined} alt="" referrerPolicy="no-referrer" onError={() => setFailedUrl(url ?? null)} />
        : name.trim().slice(0, 1).toLocaleUpperCase('vi-VN') || 'H'}
    </Tag>
  )
}
