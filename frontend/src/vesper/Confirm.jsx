import React from 'react'

// 危险动作二次确认；危险按钮红底白字（v4 修掉的硬伤：令牌 --r 改名 --red）。
export function ConfirmDialog({ title, message, danger = true, confirmText, onConfirm, onCancel }) {
  if (!title) return null
  return (
    <div className="confirm-scrim" onClick={onCancel}>
      <div className="confirm" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="btns">
          <button className="btn" type="button" onClick={onCancel}>取消</button>
          <button className={`btn${danger ? ' danger' : ' green'}`} type="button" onClick={onConfirm}>
            {confirmText || '确认'}
          </button>
        </div>
      </div>
    </div>
  )
}
