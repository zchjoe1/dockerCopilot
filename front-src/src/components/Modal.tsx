import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  open: boolean
  title: string
  subtitle?: string
  size?: 'md' | 'lg'
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

export function Modal({
  open,
  title,
  subtitle,
  size = 'md',
  onClose,
  children,
  footer,
}: ModalProps) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="dc-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`dc-modal-in ios-card w-full ${size === 'lg' ? 'max-w-lg' : 'max-w-md'} overflow-hidden rounded-[22px] text-[var(--ios-fg)] shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--ios-border)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold tracking-tight">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 truncate text-[12px] text-[var(--ios-fg-tertiary)]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] transition hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-4">{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--ios-border)] bg-[var(--ios-card-elevated)]/60 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
