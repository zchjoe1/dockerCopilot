import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

export type ToastTone = 'success' | 'error' | 'info'

interface ToastItem {
  id: number
  tone: ToastTone
  message: string
}

interface ToastContextValue {
  toast: (message: string, tone?: ToastTone) => void
  success: (message: string) => void
  error: (message: string) => void
  info: (message: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const push = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = nextId++
      setItems((prev) => [...prev.slice(-3), { id, tone, message }])
      window.setTimeout(() => dismiss(id), tone === 'error' ? 4500 : 2800)
    },
    [dismiss],
  )

  const value = useMemo<ToastContextValue>(
    () => ({
      toast: push,
      success: (m) => push(m, 'success'),
      error: (m) => push(m, 'error'),
      info: (m) => push(m, 'info'),
    }),
    [push],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[max(0.875rem,env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-3 sm:px-4"
      >
        {items.map((item) => (
          <div
            key={item.id}
            className="dc-toast-in ios-chrome pointer-events-auto flex max-w-[calc(100vw-1.5rem)] items-center gap-2.5 rounded-2xl border border-[var(--ios-border)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--ios-fg)] shadow-lg sm:max-w-md sm:px-4 sm:text-sm"
          >
            {item.tone === 'success' && (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ios-green)]" />
            )}
            {item.tone === 'error' && (
              <AlertCircle className="h-4 w-4 shrink-0 text-[var(--ios-red)]" />
            )}
            {item.tone === 'info' && (
              <Info className="h-4 w-4 shrink-0 text-[var(--ios-accent)]" />
            )}
            <span className="min-w-0 break-words leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="关闭通知"
              className="ml-1 shrink-0 rounded-full p-1 text-[var(--ios-fg-tertiary)] transition hover:bg-[var(--ios-fill)] hover:text-[var(--ios-fg)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
