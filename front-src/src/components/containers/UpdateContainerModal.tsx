import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, ArrowUpCircle } from 'lucide-react'
import type { ContainerInfo } from '@/api'
import { Modal } from '@/components/Modal'

interface UpdateContainerModalProps {
  container: ContainerInfo | null
  submitting: boolean
  onClose: () => void
  onSubmit: (container: ContainerInfo, payload: { containerName: string; imageNameAndTag: string }) => void
}

export function UpdateContainerModal({
  container,
  submitting,
  onClose,
  onSubmit,
}: UpdateContainerModalProps) {
  const [containerName, setContainerName] = useState('')
  const [imageNameAndTag, setImageNameAndTag] = useState('')

  useEffect(() => {
    if (container) {
      setContainerName(container.name)
      setImageNameAndTag(container.createImage || container.usingImage || '')
    }
  }, [container])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!container) return
    const trimmedName = containerName.trim()
    const trimmedImage = imageNameAndTag.trim()
    if (!trimmedName || !trimmedImage) return
    onSubmit(container, {
      containerName: trimmedName,
      imageNameAndTag: trimmedImage,
    })
  }

  return (
    <Modal
      open={Boolean(container)}
      title="更新容器"
      subtitle={container ? `当前容器：${container.name}` : undefined}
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
            form="dc-update-container-form"
            disabled={submitting || !containerName.trim() || !imageNameAndTag.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-accent)] px-4 py-2 text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUpCircle className="h-4 w-4" />
            )}
            开始更新
          </button>
        </>
      }
    >
      <form id="dc-update-container-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="dc-update-image"
            className="block text-[12px] font-medium text-[var(--ios-fg-secondary)]"
          >
            目标镜像与标签
          </label>
          <input
            id="dc-update-image"
            type="text"
            value={imageNameAndTag}
            onChange={(e) => setImageNameAndTag(e.target.value)}
            placeholder="例如 nginx:latest"
            className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-fill)] px-3.5 py-2.5 font-mono text-[13px] text-[var(--ios-fg)] outline-none transition focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/25"
            required
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="dc-update-name"
            className="block text-[12px] font-medium text-[var(--ios-fg-secondary)]"
          >
            重建后的容器名称
          </label>
          <input
            id="dc-update-name"
            type="text"
            value={containerName}
            onChange={(e) => setContainerName(e.target.value)}
            placeholder="容器名称"
            className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-fill)] px-3.5 py-2.5 text-[13px] text-[var(--ios-fg)] outline-none transition focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/25"
            required
          />
        </div>

        <p className="rounded-xl bg-[var(--ios-fill)]/80 px-3.5 py-2.5 text-[12px] leading-relaxed text-[var(--ios-fg-secondary)]">
          将拉取指定镜像并沿用现有挂载、端口与网络配置重建容器。如新容器创建或启动失败，后端会自动回滚并恢复旧容器。
        </p>
      </form>
    </Modal>
  )
}
