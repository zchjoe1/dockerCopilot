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
import './vesper.css'

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } } })

function VesperApp() {
  const [authed, setAuthed] = React.useState(() => !!localStorage.getItem('docker_copilot_token'))
  const [page, setPage] = React.useState(() => {
    const p = new URLSearchParams(window.location.search).get('p')
    return ['overview','containers','logs','images','backups','compose','settings'].includes(p) ? p : 'containers'
  })
  const [command, setCommand] = React.useState(false)
  const [logsFor, setLogsFor] = React.useState(null)
  const [confirm, setConfirm] = React.useState(null)
  const [toasts, setToasts] = React.useState([])
  const [renameFor, setRenameFor] = React.useState(null)
  const [newName, setNewName] = React.useState('')

  // ⌘K / Ctrl+K 打开命令面板
  React.useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCommand((v) => !v) }
      if (e.key === 'Escape') { setCommand(false); setLogsFor(null) }
    }
    const onPop = () => {
      const p = new URLSearchParams(window.location.search).get('p')
      if (p) setPage(p)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('popstate', onPop)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop) }
  }, [])

  const note = (text, kind = 'ok') => {
    setToasts((t) => [...t.slice(-3), { id: Date.now(), text, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.text !== text)), 3000)
  }

  const call = async (fn, okText) => {
    try {
      const r = await fn()
      if (r?.data?.code === 200 || r?.data?.code === 0) note(okText)
      else note(r?.data?.msg || '操作失败', 'err')
    } catch (e) { note(`操作失败：${e.message}`, 'err') }
    queryClient.invalidateQueries({ queryKey: ['containers'] })
  }

  const doAction = (key, c) => {
    const id = c.id
    if (key === 'stop') call(() => containerAPI.stopContainer(id), `已停止 ${c.name}`)
    else if (key === 'start') call(() => containerAPI.startContainer(id), `已启动 ${c.name}`)
    else if (key === 'restart') call(() => containerAPI.restartContainer(id), `已重启 ${c.name}`)
    else if (key === 'rename') { setRenameFor(c); setNewName(c.name || '') }
    else if (key === 'backup') call(() => containerAPI.backupContainer(), `已备份 ${c.name}`)
    else if (key === 'update') {
      setConfirm({
        title: `更新容器 ${c.name}？`, message: '将拉取新镜像并重建容器，服务短暂中断。此操作需要二次确认。',
        confirmText: '确认更新', danger: false,
        run: () => call(() => containerAPI.updateContainer(id, c.name, c.usingImage, true), `已开始更新 ${c.name}`),
      })
    } else if (key === 'remove') {
      setConfirm({
        title: `删除容器 ${c.name}？`, message: '删除不可恢复，请先备份配置。此操作需要二次确认。',
        confirmText: '确认删除', run: () => note('后端未提供删除容器接口'),
      })
    }
  }

  const doRename = () => {
    if (!renameFor || !newName.trim()) return
    call(() => containerAPI.renameContainer(renameFor.id, newName.trim()), `已重命名为 ${newName.trim()}`)
    setRenameFor(null)
  }

  const viewLogs = (c) => { setLogsFor(c); setPage('logs') }

  if (!authed) return <LoginGate onLogin={() => setAuthed(true)} />

  const pages = {
    overview: <OverviewPage onNav={setPage} />,
    containers: <ContainersPage onAction={doAction} onLogs={viewLogs} />,
    logs: <LogsPage initial={logsFor} />,
    images: <ImagesPage />,
    backups: <BackupsPage />,
    compose: <ComposePage />,
    settings: <SettingsPage />,
  }

  return (
    <>
      <Shell page={page} onNav={setPage} onCommand={() => setCommand(true)}>
        {pages[page] || pages.containers}
      </Shell>
      <CommandPalette open={command} onClose={() => setCommand(false)} onNav={setPage} onAction={doAction} />
      {confirm ? <ConfirmDialog title={confirm.title} message={confirm.message} confirmText={confirm.confirmText} danger={confirm.danger}
        onCancel={() => setConfirm(null)} onConfirm={() => { confirm.run?.(); setConfirm(null) }} /> : null}
      {renameFor ? <div className="confirm-scrim" style={{ zIndex: 41 }}><div className="confirm">
        <h3>重命名 {renameFor.name}</h3><p>输入新容器名。</p>
        <div className="btns"><input className="inp" value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="新容器名" /><button className="btn" onClick={() => setRenameFor(null)}>取消</button><button className="btn green" onClick={doRename}>确认重命名</button></div>
      </div></div> : null}
      <div style={{ position: 'fixed', right: 18, bottom: 18, zIndex: 60, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {toasts.map((t) => <div key={t.id} className={`chip${t.kind === 'err' ? ' st r' : ''}`} style={{ background: '#fff', boxShadow: '0 4px 16px rgba(20,40,25,.12)' }}>{t.text}</div>)}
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
    <div style={{ minHeight: '100vh', background: 'var(--canvas)', display: 'grid', placeItems: 'center', padding: 20 }}>
      <form className="card" onSubmit={submit} style={{ width: 'min(380px,100%)', padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ fontSize: 18, fontWeight: 650 }}>docker copilot</div>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>请输入访问密钥以继续</div>
        <input className="inp" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="访问密钥" aria-label="访问密钥" />
        {err ? <div style={{ fontSize: 12, color: 'var(--red)' }}>{err}</div> : null}
        <button className="btn green" type="submit" disabled={busy || !key} style={{ minHeight: 34 }}>{busy ? '登录中…' : '登录'}</button>
      </form>
    </div>
  )
}

export default function App() {
  return <QueryClientProvider client={queryClient}><VesperApp /></QueryClientProvider>
}
