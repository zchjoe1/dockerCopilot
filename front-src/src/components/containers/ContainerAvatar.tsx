import { useState } from 'react'
import { getAvatarGradient } from '@/utils/format'

interface ContainerAvatarProps {
  name: string
  iconUrl: string | null
}

export function ContainerAvatar({ name, iconUrl }: ContainerAvatarProps) {
  const [failed, setFailed] = useState(false)
  const cleanName = (name || '?').replace(/^[^a-zA-Z0-9\u4e00-\u9fa5]+/, '') || '?'
  const initials = cleanName.slice(0, 2).toUpperCase()
  const gradient = getAvatarGradient(name || 'docker')

  if (iconUrl && !failed) {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-[var(--ios-border)] bg-[var(--ios-card-elevated)] p-1.5 shadow-sm">
        <img
          src={iconUrl}
          alt={name}
          onError={() => setFailed(true)}
          className="h-full w-full rounded-lg object-contain"
          loading="lazy"
        />
      </div>
    )
  }

  return (
    <div
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br ${gradient} text-[14px] font-bold tracking-tight text-white shadow-sm`}
    >
      {initials}
    </div>
  )
}
