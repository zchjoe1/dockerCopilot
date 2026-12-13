import React from 'react'
import { useImages } from '../vesper/data'
import { imageAPI } from '../api/client'
import apiClient from '../api/client'
import { EmptyState } from './Common'
import { ConfirmDialog } from './Confirm'
import { Ico } from './Icons'
import { KpiStrip } from './Shell'

// 镜像页：真字段 name/tag/id/size/inUsed/createTime（保留上一轮修复，不回退）。
export function ImagesPage() {
  const { items, refresh } = useImages()
  const [q, setQ] = React.useState('')
  const [tab, setTab] = React.useState('all')
  const [confirm, setConfirm] = React.useState(null)
  const [tagFor, setTagFor] = React.useState(null)
  const [newTag, setNewTag] = React.useState('')
  const [msg, setMsg] = React.useState('')

  const shown = items.filter((m) => {
    if (tab === 'used' && !m.inUsed) return false
    if (tab === 'dangling' && m.inUsed) return false
    if (q && !`${m.name} ${m.tag} ${m.id}`.toLowerCase().includes(q.toLowerCase())) return false
    return true
  })
  const used = items.filter((m) => m.inUsed).length

  const remove = (m) => imageAPI.deleteImage(m.id, m.inUsed).then((r) => {
    setMsg(r.data?.code === 200 || r.data?.code === 0 ? `已删除 ${m.name}` : (r.data?.msg || '删除失败'))
    refresh()
  }).catch((e) => setMsg(`删除失败：${e.message}`))

  const doTag = async () => {
    if (!tagFor || !newTag) return
    const source = `${tagFor.name}:${tagFor.tag}`
    try {
      const r = await apiClient.post('/api/image/tag', { source, target: newTag })
      setMsg(r.data?.code === 200 || r.data?.code === 0 ? `已打标签 ${newTag}` : (r.data?.msg || '打标签失败'))
    } catch (e) { setMsg(`打标签失败：${e.message}`) }
    setTagFor(null); setNewTag(''); refresh()
  }

  const kpis = [
    { label: '镜像总数', value: String(items.length), delta: '全部本地', sub: `${used} 使用中 · ${items.length - used} 悬空` },
    { label: '使用中', value: String(used), sub: '运行中容器引用' },
    { label: '悬空镜像', value: String(items.length - used), delta: '可安全清理', warn: items.length - used > 0, sub: '无标签' },
    { label: '状态', value: <span className="status-pill sp-ok"><i className="d" />就绪</span>, sub: '可 Tag / 清理' },
  ]

  return (
    <>
      <KpiStrip items={kpis} />
      {msg ? <div className="surface-panel" style={{ padding: 12, fontSize: 12, color: 'var(--text-secondary)' }}>{msg}</div> : null}
      <section className="table-section">
        <div className="table-toolbar">
          <div className="search-wrap"><Ico.search /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索仓库或摘要…" aria-label="搜索镜像" style={{ border: 0, outline: 0, background: 'transparent', width: '100%', color: 'var(--text-primary)' }} /></div>
          <div className="filter-pills">
            {[['all', '全部'], ['used', '使用中'], ['dangling', '悬空']].map(([id, label]) => <button key={id} className={`filter-pill${tab === id ? ' is-active' : ''}`} onClick={() => setTab(id)}>{label}</button>)}
          </div>
          <span className="table-count tabular">显示 {shown.length} / {items.length}</span>
        </div>
        {shown.length === 0 ? (
          <div className="surface-panel"><EmptyState icon={<Ico.images />} title={items.length === 0 ? '还没有镜像' : '没有匹配的镜像'} hint={items.length === 0 ? '拉取镜像后会出现在这里。' : '换个关键词再搜索。'} /></div>
        ) : (
          <div className="tablewrap"><table className="data-table img-cols">
            <colgroup><col style={{ width: '30%' }} /><col style={{ width: '12%' }} /><col style={{ width: '22%' }} /><col style={{ width: '12%' }} /><col style={{ width: '12%' }} /><col style={{ width: '12%' }} /></colgroup>
            <thead><tr><th>仓库</th><th>标签</th><th>摘要 ID</th><th>大小</th><th>使用中</th><th style={{ textAlign: 'right' }}>操作</th></tr></thead>
            <tbody>{shown.map((m) => <tr key={m.id}>
              <td className="ell mono">{m.name || '—'}</td>
              <td className="mono">{m.tag || '—'}</td>
              <td className="mono sub">{(m.id || '').replace('sha256:', '').slice(0, 12)}</td>
              <td className="tabular">{m.size || '—'}</td>
              <td><span className={`status-pill ${m.inUsed ? 'sp-ok' : 'sp-trial'}`}><i className="d" />{m.inUsed ? '是' : '否'}</span></td>
              <td style={{ textAlign: 'right' }}><div className="row-actions">
                <button className="row-btn" onClick={() => { setTagFor(m); setNewTag(`${m.name}:${m.tag}`) }}>Tag</button>
                <button className="row-btn danger" onClick={() => setConfirm({ title: `删除镜像 ${m.name}？`, message: '删除不可恢复。请先确认没有容器依赖此镜像。', confirmText: '确认删除', run: () => remove(m) })}>删除</button>
              </div></td>
            </tr>)}</tbody>
          </table></div>
        )}
      </section>
      {tagFor ? <div className="surface-panel" style={{ marginTop: 12, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12 }}>新标签</span><input className="inp mono" value={newTag} onChange={(e) => setNewTag(e.target.value)} aria-label="新标签" />
        <button className="btn-primary" onClick={doTag}>确认</button><button className="btn" onClick={() => setTagFor(null)}>取消</button>
      </div> : null}
      <ConfirmDialog title={confirm?.title} message={confirm?.message} confirmText={confirm?.confirmText} onCancel={() => setConfirm(null)} onConfirm={() => { confirm?.run?.(); setConfirm(null) }} />
    </>
  )
}
