import React from 'react'
import { useImages, useProgress, fmtBytes } from './data'
import { imageAPI } from '../api/client'
import { ConfirmDialog } from './Confirm'
import { EmptyState } from './EmptyState'
import { Ico } from './icons'

// 镜像页：列表/删除/Tag，照 v3-containers 的表格骨架，语义换镜像。
export function ImagesPage() {
  const { items, refresh } = useImages()
  const [q, setQ] = React.useState('')
  const [confirm, setConfirm] = React.useState(null)
  const [tagFor, setTagFor] = React.useState(null)
  const [newTag, setNewTag] = React.useState('')
  const [msg, setMsg] = React.useState('')

  const shown = items.filter((m) => !q || `${m.imageName} ${m.imageTag} ${m.ID}`.toLowerCase().includes(q.toLowerCase()))

  const remove = (m, force) => imageAPI.deleteImage(m.ID, force).then((r) => {
    setMsg(r.data?.code === 200 || r.data?.code === 0 ? `已删除 ${m.imageName}` : (r.data?.msg || '删除失败'))
    refresh()
  }).catch((e) => setMsg(`删除失败：${e.message}`))

  const doTag = async () => {
    if (!tagFor || !newTag) return
    const fd = new FormData()
    fd.append('source', tagFor.ID); fd.append('target', newTag)
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.post('/api/image/tag', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
    setMsg(res.data?.code === 200 || res.data?.code === 0 ? `已打标签 ${newTag}` : (res.data?.msg || '打标签失败'))
    setTagFor(null); setNewTag(''); refresh()
  }

  return (
    <>
      <div className="top"><h1>镜像</h1><span className="live"><i />Live</span><span className="sp" />
        <button className="btn" onClick={refresh}>刷新</button>
      </div>
      <div className="toolrow">
        <span className="chip">共 {items.length} 个镜像</span><span className="sp" />
        <span className="search"><Ico.search /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索镜像…" aria-label="搜索镜像" style={{ border: 0, outline: 0, background: 'transparent' }} /></span>
      </div>
      {msg ? <div className="card"><div className="cb" style={{ padding: 8, fontSize: 12, color: 'var(--muted)' }}>{msg}</div></div> : null}
      {shown.length === 0 ? (
        <div className="card"><EmptyState
          icon={<Ico.image />}
          title={items.length === 0 ? '还没有镜像' : '没有匹配的镜像'}
          hint={items.length === 0 ? '拉取镜像后会出现在这里。' : '换个关键词再搜索。'}
        /></div>
      ) : (
        <div className="tblwrap"><table className="tbl">
          <colgroup><col style={{ width: '34%' }} /><col style={{ width: '14%' }} /><col style={{ width: '16%' }} /><col style={{ width: '12%' }} /><col style={{ width: '24%' }} /></colgroup>
          <thead><tr><th>镜像</th><th>标签</th><th>ID</th><th>大小</th><th>操作</th></tr></thead>
          <tbody>{shown.map((m, i) => <tr key={m.ID || i}>
            <td className="ell mono">{m.imageName || (m.RepoTags?.[0] || '—')}</td>
            <td><span className="plan">{m.imageTag || '—'}</span></td>
            <td className="mono sub">{(m.ID || '').replace('sha256:', '').slice(0, 12)}</td>
            <td className="num">{m.SizeFormat || fmtBytes(m.Size)}</td>
            <td><div className="rowacts-v3">
              <button className="mini-btn" onClick={() => { setTagFor(m); setNewTag(`${m.imageName || 'new'}:latest`) }}>Tag</button>
              <button className="mini-btn danger" onClick={() => setConfirm({ title: `删除镜像 ${m.imageName}？`, message: '删除不可恢复。若镜像正被容器使用，需要勾选强制删除。', confirmText: '确认删除', run: () => remove(m, m.InUsed) })}>删除</button>
            </div></td>
          </tr>)}</tbody>
        </table></div>
      )}
      {tagFor ? <div className="card" style={{ marginTop: 12 }}><div className="cb" style={{ padding: 12, display: 'flex', gap: 8, alignItems: 'center' }}>
        <span style={{ fontSize: 12 }}>新标签</span>
        <input className="inp mono-inp" value={newTag} onChange={(e) => setNewTag(e.target.value)} aria-label="新标签" />
        <button className="btn green" onClick={doTag}>确认</button>
        <button className="btn" onClick={() => setTagFor(null)}>取消</button>
      </div></div> : null}
      <ConfirmDialog title={confirm?.title} message={confirm?.message} confirmText={confirm?.confirmText}
        onCancel={() => setConfirm(null)} onConfirm={() => { confirm?.run?.(); setConfirm(null) }} />
    </>
  )
}
