import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Loader2, Pencil } from 'lucide-react'
import type { ContainerInfo } from '@/api'
import { Modal } from '@/components/Modal'
import { isDesktopPointer } from '@/utils/clipboard'

interface RenameContainerModalProps {
  container: ContainerInfo | null
  submitting: boolean
  onClose: () => void
  onSubmit: (container: ContainerInfo, newName: string) => void
}

export function RenameContainerModal({
  container,
  submitting,
  onClose,
  onSubmit,
}: RenameContainerModalProps) {
  const [newName, setNewName] = useState('')
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (container) {
      setNewName(container.name)
      if (isDesktopPointer()) {
        requestAnimationFrame(() => inputRef.current?.focus())
      }
    }
  }, [container])

  const trimmed = newName.trim()
  const unchanged = !container || trimmed === container.name

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!container || !trimmed || unchanged) return
    onSubmit(container, trimmed)
  }

  return (
    <Modal
      open={Boolean(container)}
      title="重命名容器"
      subtitle={container ? `原名称：${container.name}` : undefined}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl bg-[var(--ios-fill)] px-4 py-2 text-[13px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="submit"
            form="dc-rename-container-form"
            disabled={submitting || !trimmed || unchanged}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-accent)] px-4 py-2 text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pencil className="h-3.5 w-3.5" />}
            确认重命名
          </button>
        </>
      }
    >
      <form id="dc-rename-container-form" onSubmit={handleSubmit} className="space-y-3">
        <div className="space-y-1.5">
          <label
            htmlFor="dc-rename-input"
            className="block text-[12px] font-medium text-[var(--ios-fg-secondary)]"
          >
            新容器名称
          </label>
          <input
            ref={inputRef}
            id="dc-rename-input"
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="输入新的容器名称"
            className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-fill)] px-3.5 py-2.5 text-[13px] text-[var(--ios-fg)] outline-none transition focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/25"
            required
          />
        </div>
      </form>
    </Modal>
  )
}
