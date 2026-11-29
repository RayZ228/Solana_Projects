import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, ExternalLink, Info, Loader2, X, XCircle } from 'lucide-react'
import { useI18n } from '../lib/i18n'

export type ToastType = 'pending' | 'success' | 'error' | 'info'
export type Toast = { id: number; type: ToastType; title: string; description?: string; link?: string }

type Ctx = {
  push: (t: Omit<Toast, 'id'>) => number
  update: (id: number, t: Partial<Omit<Toast, 'id'>>) => void
  dismiss: (id: number) => void
}
const ToastContext = createContext<Ctx | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())
  const { t } = useI18n()

  const dismiss = useCallback((id: number) => {
    setToasts((ts) => ts.filter((x) => x.id !== id))
    const tm = timers.current.get(id)
    if (tm) clearTimeout(tm)
    timers.current.delete(id)
  }, [])

  const schedule = useCallback(
    (id: number, type: ToastType) => {
      const prev = timers.current.get(id)
      if (prev) clearTimeout(prev)
      if (type === 'pending') return
      timers.current.set(id, setTimeout(() => dismiss(id), type === 'error' ? 9000 : 6000))
    },
    [dismiss],
  )

  const push = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = ++seq.current
      setToasts((ts) => [...ts.slice(-4), { ...toast, id }])
      schedule(id, toast.type)
      return id
    },
    [schedule],
  )

  const update = useCallback(
    (id: number, patch: Partial<Omit<Toast, 'id'>>) => {
      setToasts((ts) => ts.map((x) => (x.id === id ? { ...x, ...patch } : x)))
      if (patch.type) schedule(id, patch.type)
    },
    [schedule],
  )

  const value = useMemo(() => ({ push, update, dismiss }), [push, update, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((x) => (
          <div key={x.id} className={`toast toast--${x.type}`}>
            <span className="toast__icon">
              {x.type === 'pending' && <Loader2 className="spin" size={18} />}
              {x.type === 'success' && <CheckCircle2 size={18} />}
              {x.type === 'error' && <XCircle size={18} />}
              {x.type === 'info' && <Info size={18} />}
            </span>
            <div className="toast__body">
              <div className="toast__title">{x.title}</div>
              {x.description && <div className="toast__desc">{x.description}</div>}
              {x.link && (
                <a className="toast__link" href={x.link} target="_blank" rel="noreferrer">
                  {t('tx.view')} <ExternalLink size={12} />
                </a>
              )}
            </div>
            <button className="toast__close" onClick={() => dismiss(x.id)} aria-label="Close">
              <X size={14} />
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
