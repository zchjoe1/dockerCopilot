import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ImagePlus, Loader2, Upload } from 'lucide-react'
import type { ContainerInfo } from '@/api'
import { Modal } from '@/components/Modal'
import { parseImageRef } from '@/utils/format'
import { ContainerAvatar } from './ContainerAvatar'

interface UploadIconModalProps {
  container: ContainerInfo | null
  currentIconUrls: string[]
  submitting: boolean
  onClose: () => void
  onSubmit: (imageName: string, file: File) => void
}

const VALID_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._/:-]*$/
const MAX_ICON_BYTES = 10 * 1024 * 1024

export function UploadIconModal({
  container,
  currentIconUrls,
  submitting,
  onClose,
  onSubmit,
}: UploadIconModalProps) {
  const [imageName, setImageName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (container) {
      const candidate =
        container.createImage ||
        (container.usingImage && !container.usingImage.startsWith('sha256:')
          ? container.usingImage
          : '')
      const { repo } = parseImageRef(candidate)
      setImageName(repo || container.name)
      setFile(null)
      setFileError(null)
      setPreviewUrl(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }, [container])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] ?? null
    e.target.value = ''
    if (!picked) return
    if (picked.size > MAX_ICON_BYTES) {
      setFileError('图片文件超过 10MB 限制，请选择更小的图片')
      return
    }
    setFileError(null)
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setFile(picked)
    setPreviewUrl(URL.createObjectURL(picked))
  }

  const trimmedKey = imageName.trim()
  const keyValid = VALID_KEY_RE.test(trimmedKey)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!file || !keyValid) return
    onSubmit(trimmedKey, file)
  }

  return (
    <Modal
      open={Boolean(container)}
      title="自定义容器图标"
      subtitle={container ? `容器：${container.name}` : undefined}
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
            form="dc-upload-icon-form"
            disabled={submitting || !file || !keyValid}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-accent)] px-4 py-2 text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            上传并应用
          </button>
        </>
      }
    >
      <form id="dc-upload-icon-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="group relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[18px] border border-dashed border-[var(--ios-fill-strong)] bg-[var(--ios-fill)] transition hover:border-[var(--ios-accent)]"
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="图标预览"
                className="h-full w-full object-contain p-1.5"
              />
            ) : currentIconUrls.length > 0 && container ? (
              <ContainerAvatar name={container.name} iconUrls={currentIconUrls} size="lg" />
            ) : (
              <ImagePlus className="h-6 w-6 text-[var(--ios-fg-tertiary)] group-hover:text-[var(--ios-accent)]" />
            )}
          </button>

          <div className="min-w-0 flex-1 space-y-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-fill)] px-3 py-1.5 text-[12px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)]"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              {file ? '重新选择图片' : '选择本地图片'}
            </button>
            <p className="truncate text-[11px] text-[var(--ios-fg-tertiary)]">
              {file ? `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)` : '支持 PNG / JPG / WebP / GIF，最大 10MB'}
            </p>
            {fileError && (
              <p className="text-[11px] font-medium text-[var(--ios-red)]">{fileError}</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="dc-icon-key"
            className="block text-[12px] font-medium text-[var(--ios-fg-secondary)]"
          >
            匹配键名（镜像仓库名或容器名）
          </label>
          <input
            id="dc-icon-key"
            type="text"
            value={imageName}
            onChange={(e) => setImageName(e.target.value)}
            placeholder="例如 nginx 或 library/nginx"
            className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-fill)] px-3.5 py-2.5 font-mono text-[13px] text-[var(--ios-fg)] outline-none transition focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/25"
            required
          />
          {trimmedKey && !keyValid && (
            <p className="text-[11px] text-[var(--ios-red)]">
              键名仅支持字母、数字及 . _ / : - 且需以字母或数字开头
            </p>
          )}
        </div>
      </form>
    </Modal>
  )
}
