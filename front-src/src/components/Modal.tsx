import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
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

// 引用计数管理 body 滚动锁，防止连续/嵌套弹窗切换时提前解锁
let openModalCount = 0
let savedBodyOverflow = ''

function lockBodyScroll() {
  if (typeof document === 'undefined') return
  if (openModalCount === 0) {
    savedBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  openModalCount += 1
}

function unlockBodyScroll() {
  if (typeof document === 'undefined') return
  openModalCount = Math.max(0, openModalCount - 1)
  if (openModalCount === 0) {
    document.body.style.overflow = savedBodyOverflow
  }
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
  const pointerDownOnBackdropRef = useRef(false)

  useEffect(() => {
    if (!open) return
    lockBodyScroll()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      unlockBodyScroll()
    }
  }, [open, onClose])

  if (!open) return null

  // 挂到 document.body：避免祖先 .dc-page-enter 的 transform 形成 fixed 包含块，
  // 否则弹窗背板会相对超高页面容器定位，卡片可能跑出视口只剩遮罩。
  return createPortal(
    <div
      className="dc-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/40 px-2.5 pt-3 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-[6px] dark:bg-black/60 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        pointerDownOnBackdropRef.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (pointerDownOnBackdropRef.current && e.target === e.currentTarget) {
          onClose()
        }
        pointerDownOnBackdropRef.current = false
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`dc-modal-in ios-modal flex max-h-[88dvh] w-full flex-col ${size === 'lg' ? 'max-w-lg' : 'max-w-md'} overflow-hidden rounded-[28px] text-[var(--ios-fg)] sm:rounded-[26px]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div aria-hidden="true" className="mx-auto mt-2 h-[5px] w-9 shrink-0 rounded-full bg-[var(--ios-fill-strong)] sm:hidden" />
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--ios-separator)] px-5 pt-3 pb-3.5 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 truncate text-[12px] text-[var(--ios-fg-tertiary)]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] transition hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)] active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {children}
        </div>

        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[var(--ios-separator)] bg-[var(--ios-card-elevated)]/50 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
