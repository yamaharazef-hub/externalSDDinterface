import { useEffect, useRef, useState } from 'react'
import { Icon } from './icons'
import { useNexus } from '../store'

export function Dialog(): JSX.Element | null {
  const dialog = useNexus((state) => state.dialog)
  const closeDialog = useNexus((state) => state.closeDialog)
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (dialog?.kind === 'input') {
      setValue(dialog.value ?? '')
      setTimeout(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
      }, 0)
    }
  }, [dialog])

  if (!dialog) return null

  const submit = (): void => {
    if (dialog.kind === 'input' && !value.trim()) return
    const callback = dialog.onConfirm
    closeDialog()
    callback(dialog.kind === 'input' ? value.trim() : undefined)
  }

  return (
    <div className="modal-backdrop" onMouseDown={closeDialog}>
      <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
        <h2 className="modal-title">{dialog.title}</h2>
        {dialog.kind === 'confirm' ? (
          <div className="modal-message">{dialog.message}</div>
        ) : (
          <>
            <label className="modal-label">{dialog.label}</label>
            <input
              ref={inputRef}
              className="text-input"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submit()
                if (event.key === 'Escape') closeDialog()
              }}
            />
          </>
        )}
        <div className="modal-actions">
          <button className="btn" onClick={closeDialog}>
            Cancel
          </button>
          <button
            className={`btn ${dialog.danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={submit}
          >
            {dialog.danger ? <Icon name="trash" size={12} /> : <Icon name="check" size={12} />}
            {dialog.confirmLabel ?? 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  )
}
