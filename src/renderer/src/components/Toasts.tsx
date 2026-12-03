import { Icon } from './icons'
import { useNexus } from '../store'

export function Toasts(): JSX.Element {
  const toasts = useNexus((state) => state.toasts)
  const dismissToast = useNexus((state) => state.dismissToast)

  return (
    <div className="toast-stack">
      {toasts.map((toast) => (
        <div className="toast" key={toast.id}>
          <span
            className="toast-icon"
            style={{
              color:
                toast.tone === 'success'
                  ? 'var(--green)'
                  : toast.tone === 'error'
                    ? 'var(--red)'
                    : 'var(--cyan)'
            }}
          >
            <Icon
              name={toast.tone === 'success' ? 'check' : toast.tone === 'error' ? 'info' : 'zap'}
              size={15}
            />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="toast-title">{toast.title}</div>
            {toast.message && <div className="toast-message">{toast.message}</div>}
          </div>
          <button
            style={{ color: 'var(--text-faint)', alignSelf: 'flex-start' }}
            onClick={() => dismissToast(toast.id)}
          >
            <Icon name="x" size={12} />
          </button>
        </div>
      ))}
    </div>
  )
}
