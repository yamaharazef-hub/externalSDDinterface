import { Icon } from './icons'
import { useNexus } from '../store'

export function ContextMenu(): JSX.Element | null {
  const menu = useNexus((state) => state.contextMenu)
  const closeContextMenu = useNexus((state) => state.closeContextMenu)
  if (!menu) return null

  const estimatedHeight = menu.items.length * 33 + 16
  const left = Math.min(menu.x, window.innerWidth - 240)
  const top = Math.max(8, Math.min(menu.y, window.innerHeight - estimatedHeight))

  return (
    <>
      <div
        style={{ position: 'fixed', inset: 0, zIndex: 199 }}
        onMouseDown={closeContextMenu}
        onContextMenu={(event) => {
          event.preventDefault()
          closeContextMenu()
        }}
      />
      <div className="context-menu" style={{ left, top }}>
        {menu.items.map((item) => (
          <div key={item.id}>
            {item.separatorBefore && <div className="context-separator" />}
            <button
              className={`context-item ${item.danger ? 'danger' : ''}`}
              disabled={item.disabled}
              onClick={() => {
                closeContextMenu()
                item.onClick()
              }}
            >
              {item.icon && <Icon name={item.icon} size={13} />}
              <span>{item.label}</span>
              {item.shortcut && <span className="shortcut">{item.shortcut}</span>}
            </button>
          </div>
        ))}
      </div>
    </>
  )
}
