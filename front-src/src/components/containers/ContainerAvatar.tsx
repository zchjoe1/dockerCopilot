import { useEffect, useMemo, useRef, useState } from 'react'
import { getAvatarGradient } from '@/utils/format'
import {
  isIconUrlFailed,
  isLocalIconUrl,
  markIconUrlFailed,
} from '@/utils/containerIcons'

interface ContainerAvatarProps {
  name: string
  iconUrls: string[]
  size?: 'sm' | 'md' | 'lg'
}

export function ContainerAvatar({
  name,
  iconUrls,
  size = 'md',
}: ContainerAvatarProps) {
  const candidates = useMemo(
    () => iconUrls.filter((u) => Boolean(u) && !isIconUrlFailed(u)),
    [iconUrls],
  )
  const candidatesKey = candidates.join('|')

  const [activeIdx, setActiveIdx] = useState(0)
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)

  useEffect(() => {
    setActiveIdx(0)
  }, [candidatesKey])

  const currentUrl = activeIdx < candidates.length ? candidates[activeIdx] : null

  useEffect(() => {
    const img = imgRef.current
    if (currentUrl && img && img.complete && img.naturalWidth > 0) {
      setLoadedUrl(currentUrl)
    }
  }, [currentUrl])

  const cleanName = (name || '?').replace(/^[^a-zA-Z0-9\u4e00-\u9fa5]+/, '') || '?'
  const initials = cleanName.slice(0, 2).toUpperCase()
  const gradient = getAvatarGradient(name || 'docker')

  const sizeClass =
    size === 'lg'
      ? 'h-16 w-16 rounded-[18px] text-[18px]'
      : size === 'sm'
        ? 'h-9 w-9 rounded-[11px] text-[12px]'
        : 'h-11 w-11 rounded-[14px] text-[14px]'

  const innerFrameClass =
    size === 'lg'
      ? 'rounded-[18px] p-1.5'
      : size === 'sm'
        ? 'rounded-[11px] p-1'
        : 'rounded-[14px] p-1.5'

  const isVisible =
    Boolean(currentUrl) && (loadedUrl === currentUrl || isLocalIconUrl(currentUrl!))

  return (
    <div className={`relative shrink-0 overflow-hidden ${sizeClass}`}>
      {/* Gradient initials fallback — stays visible while remote icons load or when no icon matches */}
      <div
        aria-hidden={isVisible}
        className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${gradient} font-bold tracking-tight text-white shadow-sm transition-opacity duration-150 ${
          isVisible ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {initials}
      </div>

      {/* Real icon surface */}
      {currentUrl && (
        <div
          className={`absolute inset-0 flex items-center justify-center border border-[var(--ios-border)] bg-[var(--ios-card-elevated)] shadow-sm transition-opacity duration-150 ${innerFrameClass} ${
            isVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <img
            ref={imgRef}
            key={currentUrl}
            src={currentUrl}
            alt={name}
            decoding="async"
            loading="lazy"
            onLoad={() => setLoadedUrl(currentUrl)}
            onError={() => {
              markIconUrlFailed(currentUrl)
              setActiveIdx((prev) => prev + 1)
            }}
            className="h-full w-full rounded-lg object-contain"
          />
        </div>
      )}
    </div>
  )
}
