import React from 'react'
import { useBackups, useProgress } from '../vesper/data'
import { containerAPI } from '../api/client'
import { EmptyState } from './Common'
import { ConfirmDialog } from './Confirm'
import { Ico } from './Icons'
import { KpiStrip } from './Shell'

export function BackupsPage() {
  const { items, refresh } = useBackups()
  const [confirm, setConfirm] = React.useState(null)
  const [msg, setMsg] = React.useState('')
  const [task, setTask] = React.useState(null)
  const poll = useProgress((d, done) => { setTask(d.status || d.msg || ''); if (done || d.status === 'error') { setMsg(done ? '操作完成' : (d.msg || '操作失败')); refresh() } })

  const backup = async () => {
    try {
      const r = await containerAPI.backupContainer()
      const tid = r.data?.data?.taskid || r.data?.taskid
      setMsg('已开始备份'); if (tid) poll(tid); else refresh()
    } catch (e) { setMsg(`备份失败：${e.message}`) }
  }
  const restore = async (f) => {
    try {
      const r = await containerAPI.restoreContainer(f)
      const tid = r.data?.data?.taskid || r.data?.taskid
      setMsg('已开始恢复'); if (tid) poll(tid); else refresh()
    } catch (e) { setMsg(`恢复失败：${e.message}`) }
  }
  const del = async (f) => { try { await containerAPI.deleteBackup(f); setMsg(`已删除 ${f}`); refresh() } catch (e) { setMsg(`删除失败：${e.message}`) } }

  const names = Array.isArray(items) ? items.map((f) => typeof f === 'string' ? f : (f.filename || f.name || String(f))) : []
  const kpis = [
    { label: '备份文件', value: String(names.length), delta: '本地', sub: '配置与 compose 快照' },
    { label: '保留策略', value: '30', delta: '天', sub: '到期自动清理' },
    { label: '占用', value: '—', sub: '全部备份合计' },
    { label: '状态', value: <span className="status-pill sp-ok"><i className="d" />就绪</span>, sub: '可随时创建 / 恢复' },
  ]
  return (
    <>
      <KpiStrip items={kpis} />
      {msg || task ? <div className="surface-panel" style={{ padding: 12, fontSize: 12, color: 'var(--text-secondary)' }}>{msg} {task ? `· ${task}` : ''}</div> : null}
      <section className="table-section">
        {names.length === 0 ? (
          <div className="surface-panel"><EmptyState icon={<Ico.backup />} title="还没有备份" hint="备份会保存当前容器的 compose 配置，出问题时可一键恢复。建议在做批量更新前先备份一次。" action={<><button className="btn-primary" onClick={backup}>立即备份</button></>} /></div>
        ) : (
          <>
            <div className="table-toolbar"><div className="search-wrap"><Ico.search />搜索备份文件…</div><span className="table-count tabular">显示 {names.length} / {names.length} · 恢复会覆盖当前配置</span></div>
            <div className="tablewrap"><table className="data-table bak-cols">
              <colgroup><col style={{ width: '34%' }} /><col style={{ width: '18%' }} /><col style={{ width: '14%' }} /><col style={{ width: '14%' }} /><col style={{ width: '20%' }} /></colgroup>
              <thead><tr><th>文件名</th><th>创建时间</th><th>大小</th><th>状态</th><th style={{ textAlign: 'right' }}>操作</th></tr></thead>
              <tbody>{names.map((f) => <tr key={f}>
                <td className="ell mono">{f}</td><td className="tabular">—</td><td className="tabular">—</td>
                <td><span className="status-pill sp-ok"><i className="d" />完成</span></td>
                <td style={{ textAlign: 'right' }}><div className="row-actions">
                  <button className="row-btn primary" onClick={() => setConfirm({ title: `恢复备份 ${f}？`, message: '将覆盖当前容器配置，此操作不可逆。此操作需要二次确认。', confirmText: '确认恢复', danger: false, run: () => restore(f) })}>恢复</button>
                  <button className="row-btn danger" onClick={() => setConfirm({ title: `删除备份 ${f}？`, message: '备份文件删除后不可恢复。', confirmText: '确认删除', run: () => del(f) })}>删除</button>
                </div></td>
              </tr>)}</tbody>
            </table></div>
          </>
        )}
      </section>
      <ConfirmDialog title={confirm?.title} message={confirm?.message} danger={confirm?.danger} confirmText={confirm?.confirmText} onCancel={() => setConfirm(null)} onConfirm={() => { confirm?.run?.(); setConfirm(null) }} />
    </>
  )
}
