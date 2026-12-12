import React from 'react'
import { useBackups, useProgress } from './data'
import { containerAPI } from '../api/client'
import { ConfirmDialog } from './Confirm'
import { EmptyState } from './EmptyState'
import { Ico } from './icons'

// 备份页：列表 / 立即备份 / 恢复 / 删除，照 Vesper 表格骨架。
export function BackupsPage() {
  const { items, refresh } = useBackups()
  const [confirm, setConfirm] = React.useState(null)
  const [msg, setMsg] = React.useState('')
  const [task, setTask] = React.useState(null)
  const poll = useProgress((d, done) => {
    setTask(d.status || d.msg || '')
    if (done || d.status === 'error') { setMsg(done ? '操作完成' : (d.msg || '操作失败')); refresh() }
  })

  const backup = async () => {
    try {
      const r = await containerAPI.backupContainer()
      const tid = r.data?.data?.taskid || r.data?.taskid
      setMsg('已开始备份')
      if (tid) poll(tid)
      else refresh()
    } catch (e) { setMsg(`备份失败：${e.message}`) }
  }
  const restore = async (filename) => {
    try {
      const r = await containerAPI.restoreContainer(filename)
      const tid = r.data?.data?.taskid || r.data?.taskid
      setMsg('已开始恢复')
      if (tid) poll(tid)
      else refresh()
    } catch (e) { setMsg(`恢复失败：${e.message}`) }
  }
  const del = async (filename) => {
    try {
      await containerAPI.deleteBackup(filename)
      setMsg(`已删除 ${filename}`); refresh()
    } catch (e) { setMsg(`删除失败：${e.message}`) }
  }

  const names = Array.isArray(items) ? items : []
  return (
    <>
      <div className="top"><h1>镜像备份</h1><span className="sp" />
        <button className="btn" onClick={refresh}>刷新</button>
        <button className="btn green" onClick={backup}>立即备份</button>
      </div>
      {msg || task ? <div className="card"><div className="cb" style={{ padding: 8, fontSize: 12, color: 'var(--muted)' }}>{msg} {task ? `· ${task}` : ''}</div></div> : null}
      <div className="card"><div className="ch"><span className="t">备份文件</span><span className="d">{names.length ? `${names.length} 个` : '尚无备份'}</span></div>
        {names.length === 0 ? (
          <EmptyState
            icon={<Ico.backup />}
            title="还没有备份"
            hint="为当前容器配置做一次备份，需要时可以从这里恢复。"
            action={<button className="btn green" onClick={backup}>立即备份</button>}
          />
        ) : (
          <div className="cb"><div className="tblwrap"><table className="tbl">
            <colgroup><col style={{ width: '62%' }} /><col style={{ width: '38%' }} /></colgroup>
            <thead><tr><th>文件名</th><th>操作</th></tr></thead>
            <tbody>{names.map((f) => {
              const filename = typeof f === 'string' ? f : (f.filename || f.name || JSON.stringify(f))
              return <tr key={filename}>
                <td className="ell mono">{filename}</td>
                <td><div className="rowacts-v3">
                  <button className="mini-btn green" onClick={() => setConfirm({ title: `恢复备份 ${filename}？`, message: '将覆盖当前容器配置，此操作需要二次确认。', confirmText: '确认恢复', danger: false, run: () => restore(filename) })}>恢复</button>
                  <button className="mini-btn danger" onClick={() => setConfirm({ title: `删除备份 ${filename}？`, message: '备份文件删除后不可恢复。', confirmText: '确认删除', run: () => del(filename) })}>删除</button>
                </div></td>
              </tr>
            })}</tbody>
          </table></div></div>
        )}
      </div>
      <ConfirmDialog title={confirm?.title} message={confirm?.message} confirmText={confirm?.confirmText} danger={confirm?.danger}
        onCancel={() => setConfirm(null)} onConfirm={() => { confirm?.run?.(); setConfirm(null) }} />
    </>
  )
}
