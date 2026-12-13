import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { containerAPI } from '../api/client.js'
import apiClient from '../api/client.js'
import { Shell } from './Shell'
import { OverviewPage } from './OverviewPage'
import { ContainersPage } from './ContainersPage'
import { LogsPage } from './LogsPage'
import { ImagesPage } from './ImagesPage'
import { BackupsPage } from './BackupsPage'
import { ComposePage } from './ComposePage'
import { SettingsPage } from './SettingsPage'
import { CommandPalette } from './CommandPalette'
import { ConfirmDialog } from './Confirm'
import './lp.css'

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } } })
const PAGES = ['overview', 'containers', 'logs', 'images', 'backups', 'compose', 'settings']

function LedgerPulseApp() {
  const [authed, setAuthed] = React.useState(() => !!localStorage.getItem('docker_copilot_token'))
  const [page, setPage] = React.useState(() => {
    const p = new URLSearchParams(window.location.search).get('p')
    return PAGES.includes(p) ? p : 'overview'
  })
  const [command, setCommand] = React.useState(false)
  const [logsFor, setLogsFor] = React.useState(null)
  const [confirm, setConfirm] = React.useState(null)
  const [toasts, setToasts] = React.useState([])
  const [renameFor, setRenameFor] = React.useState(null)
  const [newName, setNewName] = React.useState('')

  React.useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCommand((v) => !v) }
      if (e.key === 'Escape') { setCommand(false); setLogsFor(null) }
    }
    const onPop = () => { const p = new URLSearchParams(window.location.search).get('p'); if (p) setPage(p) }
    window.addEventListener('keydown', onKey); window.addEventListener('popstate', onPop)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop) }
  }, [])

  const note = (text, kind = 'ok') => {
    setToasts((t) => [...t.slice(-3), { id: Date.now(), text, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.text !== text)), 3000)
  }

  // 更新进度：每个容器独立一条进度（id → {name, taskID, status, detailMsg, percentage}）。
  // 多个更新并发时各自轮询、互不覆盖；行内进度（1440）/ 就地卡（390）都读这份 state。
  const [updateMap, setUpdateMap] = React.useState({})
  const pollTimers = React.useRef({})

  const setOne = (id, patch) => setUpdateMap((m) => ({ ...m, [id]: { ...(m[id] || {}), ...patch } }))

  // 单容器进度轮询（复用 progressAPI，与 useProgress 同一接口；带 containerId 定位，支持并发）。
  const startUpdatePoll = (containerId, taskID, name) => {
    if (pollTimers.current[containerId]) clearInterval(pollTimers.current[containerId])
    let n = 0
    const timer = setInterval(async () => {
      n += 1
      try {
        const r = await apiClient.get(`/api/progress/${encodeURIComponent(taskID)}`)
        const d = r?.data?.data || r?.data || {}
        const status = d.status || ''
        const done = status === 'done' || status === 'success' || d.done === true
        const failed = status === 'error'
        const pct = typeof d.percentage === 'number' ? d.percentage : undefined
        setOne(containerId, { name, status, detailMsg: d.detailMsg || d.msg || '', percentage: pct, done, failed })
        if (done || failed || n > 120) {
          clearInterval(timer)
          delete pollTimers.current[containerId]
          // 完成/失败给一条结果 toast（不逐帧刷），几秒后行内进度自行收起。
          note(done ? `更新完成 · ${name}` : `更新失败 · ${name}`, done ? 'ok' : 'err')
          setTimeout(() => setUpdateMap((m) => { const next = { ...m }; delete next[containerId]; return next }), done ? 4000 : 6000)
          queryClient.invalidateQueries({ queryKey: ['containers'] })
        }
      } catch {
        if (n > 120) { clearInterval(timer); delete pollTimers.current[containerId] }
      }
    }, 700)
    pollTimers.current[containerId] = timer
  }

  React.useEffect(() => () => { Object.values(pollTimers.current).forEach(clearInterval) }, [])
  const call = async (fn, okText) => {
    try {
      const r = await fn()
      if (r?.data?.code === 200 || r?.data?.code === 0) note(okText)
      else note(r?.data?.msg || '操作失败', 'err')
    } catch (e) { note(`操作失败：${e.message}`, 'err') }
    queryClient.invalidateQueries({ queryKey: ['containers'] })
  }

  // 三处修复之一：更新按钮逻辑复用原样（update 接口 + 二次确认），只换视觉。
  const doAction = (key, c) => {
    const id = c.id
    if (key === 'stop') call(() => containerAPI.stopContainer(id), `已停止 ${c.name}`)
    else if (key === 'start') call(() => containerAPI.startContainer(id), `已启动 ${c.name}`)
    else if (key === 'restart') call(() => containerAPI.restartContainer(id), `已重启 ${c.name}`)
    else if (key === 'rename') { setRenameFor(c); setNewName(c.name || '') }
    else if (key === 'backup') call(() => containerAPI.backupContainer(), `已备份 ${c.name}`)
    else if (key === 'update') setConfirm({
      title: `更新容器 ${c.name}？`, message: '将拉取新镜像并重建容器，服务短暂中断。此操作需要二次确认。',
      confirmText: '确认更新', danger: false,
      run: async () => {
        try {
          const r = await containerAPI.updateContainer(id, c.name, c.usingImage, true)
          // 后端统一包 {code,msg,data}，taskID 在 data.taskID（也可能 taskid）。
          const d = r?.data?.data || r?.data || {}
          const taskID = d.taskID || d.taskid
          // 立刻在行内/卡片点亮「更新中」，随后由轮询逐帧推进。
          setOne(id, { name: c.name, status: 'running', detailMsg: '准备更新中…', percentage: 18, done: false, failed: false })
          if (taskID) startUpdatePoll(id, taskID, c.name)
          else { setOne(id, { status: 'done', detailMsg: '更新完成', percentage: 100, done: true }); note(`更新完成 · ${c.name}`, 'ok'); setTimeout(() => setUpdateMap((m) => { const n = { ...m }; delete n[id]; return n }), 4000) }
          queryClient.invalidateQueries({ queryKey: ['containers'] })
        } catch (e) {
          setOne(id, { status: 'error', detailMsg: e.message, failed: true })
          note(`更新 ${c.name} 失败：${e.message}`, 'err')
          setTimeout(() => setUpdateMap((m) => { const n = { ...m }; delete n[id]; return n }), 6000)
        }
      },
    })
    else if (key === 'remove') setConfirm({ title: `删除容器 ${c.name}？`, message: '删除不可恢复，请先备份配置。', confirmText: '确认删除', run: () => note('后端未提供删除容器接口') })
  }
  const doRename = () => { if (!renameFor || !newName.trim()) return; call(() => containerAPI.renameContainer(renameFor.id, newName.trim()), `已重命名为 ${newName.trim()}`); setRenameFor(null) }
  const viewLogs = (c) => { setLogsFor(c); setPage('logs') }

  if (!authed) return <LoginGate onLogin={() => setAuthed(true)} />

  const pages = {
    overview: <OverviewPage onNav={setPage} />,
    containers: <ContainersPage onAction={doAction} onLogs={viewLogs} updateMap={updateMap} />,
    logs: <LogsPage initial={logsFor} />,
    images: <ImagesPage />,
    backups: <BackupsPage />,
    compose: <ComposePage />,
    settings: <SettingsPage />,
  }
  return (
    <>
      <Shell page={page} onNav={setPage} onCommand={() => setCommand(true)}>{pages[page] || pages.containers}</Shell>
      <CommandPalette open={command} onClose={() => setCommand(false)} onNav={setPage} onAction={doAction} />
      {confirm ? <ConfirmDialog title={confirm.title} message={confirm.message} danger={confirm.danger} confirmText={confirm.confirmText} onCancel={() => setConfirm(null)} onConfirm={() => { confirm.run?.(); setConfirm(null) }} /> : null}
      {renameFor ? <div className="confirm-scrim" style={{ zIndex: 41 }}><div className="confirm"><h3>重命名 {renameFor.name}</h3><p>输入新容器名。</p><div className="btns"><input className="inp mono" value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="新容器名" /><button className="btn" onClick={() => setRenameFor(null)}>取消</button><button className="btn-primary" onClick={doRename}>确认重命名</button></div></div></div> : null}
      <div style={{ position: 'fixed', right: 18, bottom: 18, zIndex: 60, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {toasts.map((t) => <div key={t.id} className="surface-panel" style={{ padding: '10px 14px', fontSize: 13, color: t.kind === 'err' ? 'var(--status-due-fg)' : t.kind === 'progress' ? 'var(--accent)' : 'var(--text-primary)', boxShadow: 'var(--shadow-toast)' }}>{t.text}</div>)}
      </div>
    </>
  )
}

function LoginGate({ onLogin }) {
  const [key, setKey] = React.useState('')
  const [err, setErr] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    try {
      const fd = new FormData(); fd.append('secretKey', key)
      const r = await apiClient.post('/api/auth', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      if (r.data?.code === 200) { localStorage.setItem('docker_copilot_token', r.data.data.jwt); onLogin() }
      else setErr(r.data?.msg || '认证失败')
    } catch (e) { setErr('网络错误，请检查后端服务') } finally { setBusy(false) }
  }
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-surface)', display: 'grid', placeItems: 'center', padding: 20 }}>
      <form onSubmit={submit} style={{ width: 'min(380px,100%)', padding: 24, display: 'flex', flexDirection: 'column', gap: 14, background: 'var(--bg-canvas)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-float)' }}>
        <div className="brand"><span className="mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 17l5-6 4 3 7-8" /></svg></span>Docker Copilot</div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>请输入访问密钥以继续</div>
        <input className="inp" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="访问密钥" aria-label="访问密钥" />
        {err ? <div style={{ fontSize: 12, color: 'var(--status-due-fg)' }}>{err}</div> : null}
        <button className="btn-primary" type="submit" disabled={busy || !key}>{busy ? '登录中…' : '登录'}</button>
      </form>
    </div>
  )
}

export default function App() {
  return <QueryClientProvider client={queryClient}><LedgerPulseApp /></QueryClientProvider>
}
