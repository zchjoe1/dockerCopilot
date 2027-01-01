import type { ReactNode } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { Modal } from './Modal'

interface ConfirmModalProps {
  open: boolean
  title: string
  subtitle?: string
  description: ReactNode
  confirmText?: string
  cancelText?: string
  tone?: 'danger' | 'warning' | 'primary'
  loading?: boolean
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmModal({
  open,
  title,
  subtitle,
  description,
  confirmText = '确认',
  cancelText = '取消',
  tone = 'danger',
  loading = false,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  const buttonClass =
    tone === 'danger'
      ? 'bg-[var(--ios-red)] text-white hover:brightness-110'
      : tone === 'warning'
        ? 'bg-[var(--ios-orange)] text-white hover:brightness-110'
        : 'bg-[var(--ios-accent)] text-white hover:brightness-110'

  const iconBgClass =
    tone === 'danger'
      ? 'bg-[var(--ios-red)]/14 text-[var(--ios-red)]'
      : tone === 'warning'
        ? 'bg-[var(--ios-orange)]/15 text-[var(--ios-orange)]'
        : 'bg-[var(--ios-accent)]/14 text-[var(--ios-accent)]'

  return (
    <Modal
      open={open}
      title={title}
      subtitle={subtitle}
      onClose={() => !loading && onClose()}
      footer={
        <>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="rounded-xl bg-[var(--ios-fill)] px-4 py-2 text-[13px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-semibold transition active:scale-95 disabled:opacity-50 ${buttonClass}`}
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {confirmText}
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconBgClass}`}>
          <AlertTriangle className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0 flex-1 text-[13px] leading-relaxed text-[var(--ios-fg-secondary)]">
          {description}
        </div>
      </div>
    </Modal>
  )
}
