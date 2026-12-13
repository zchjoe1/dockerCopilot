import React from 'react'

export function ConfirmDialog({ title, message, confirmText, danger = true, onConfirm, onCancel }) {
  if (!title) return null
  return (
    <div className="confirm-scrim" onClick={onCancel}>
      <div className="confirm" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="btns">
          <button className="btn" type="button" onClick={onCancel}>取消</button>
          {danger
            ? <button className="btn-danger" type="button" onClick={onConfirm}>{confirmText || '确认'}</button>
            : <button className="btn-primary" type="button" onClick={onConfirm}>{confirmText || '确认'}</button>}
        </div>
      </div>
    </div>
  )
}
