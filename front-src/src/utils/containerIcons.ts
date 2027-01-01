import type { ContainerInfo } from '@/api'
import { parseImageRef } from '@/utils/format'

import audiobookshelfIcon from '@/assets/icons/audiobookshelf.png'
import byteMuseIcon from '@/assets/icons/byte-muse.jpg'
import codeServerIcon from '@/assets/icons/code-server.png'
import cookiecloudIcon from '@/assets/icons/cookiecloud.png'
import dockerCopilotIcon from '@/assets/icons/docker-copilot.png'
import embyserverIcon from '@/assets/icons/embyserver.png'
import fntvIcon from '@/assets/icons/fntv.png'
import itToolsIcon from '@/assets/icons/it-tools.webp'
import iyuuIcon from '@/assets/icons/iyuu.png'
import jellyfinIcon from '@/assets/icons/jellyfin.png'
import luckyIcon from '@/assets/icons/lucky.png'
import mdcIcon from '@/assets/icons/mdc.png'
import mediaSaberIcon from '@/assets/icons/media-saber.png'
import moviepilotIcon from '@/assets/icons/moviepilot.png'
import msTmdbIcon from '@/assets/icons/ms_tmdb.png'
import mtPhotosIcon from '@/assets/icons/mt-photos.png'
import mysqlIcon from '@/assets/icons/mysql.png'
import nextChatIcon from '@/assets/icons/next-chat.png'
import oneApiIcon from '@/assets/icons/one-api.png'
import oneHubIcon from '@/assets/icons/one-hub.png'
import postgresIcon from '@/assets/icons/postgres.png'
import qbittorrentIcon from '@/assets/icons/qbittorrent.webp'
import qdIcon from '@/assets/icons/qd.png'
import qinglongIcon from '@/assets/icons/qinglong.svg'
import redisIcon from '@/assets/icons/redis.png'
import richDogIcon from '@/assets/icons/rich-dog.svg'
import subStoreIcon from '@/assets/icons/sub-store.webp'
import sunPanelIcon from '@/assets/icons/sun-panel.png'
import transmissionIcon from '@/assets/icons/transmission.png'

/**
 * Exact repository matches (normalized lowercase, without registry prefix or tag).
 * Checked before short-name matches so forks with distinct logos (e.g. martialbe/one-api -> one-hub)
 * resolve accurately.
 */
const BUILTIN_REPO_ICONS: Record<string, string> = {
  '0nlylty/dockercopilot': dockerCopilotIcon,
  'zchjoe/dockercopilot': dockerCopilotIcon,
  'xylplm/media-saber': mediaSaberIcon,
  'xylplm/bm-simulate-xunlei-api-to-media-saber': mediaSaberIcon,
  'jxxghp/moviepilot-v2': moviepilotIcon,
  'jxxghp/moviepilot': moviepilotIcon,
  'mtphotos/mt-photos': mtPhotosIcon,
  'kqstone/mt-photos-insightface-unofficial': mtPhotosIcon,
  'mtphotos/mt-photos-ai': mtPhotosIcon,
  'corentinth/it-tools': itToolsIcon,
  'xream/sub-store': subStoreIcon,
  'nyanmisaka/jellyfin': jellyfinIcon,
  'jellyfin/jellyfin': jellyfinIcon,
  'linuxserver/jellyfin': jellyfinIcon,
  'hslr/sun-panel': sunPanelIcon,
  'whyour/qinglong': qinglongIcon,
  'linuxserver/transmission': transmissionIcon,
  'linuxserver/qbittorrent': qbittorrentIcon,
  'imgzcq/fndesk': fntvIcon,
  'qiaokes/fntv-record-view': fntvIcon,
  'easychen/cookiecloud': cookiecloudIcon,
  'codercom/code-server': codeServerIcon,
  'linuxserver/code-server': codeServerIcon,
  'iyuucn/iyuuplus': iyuuIcon,
  'iyuucn/iyuuplus-dev-nodb': iyuuIcon,
  'gdy666/lucky': luckyIcon,
  'amilys/embyserver': embyserverIcon,
  'emby/embyserver': embyserverIcon,
  'lovechen/embyserver': embyserverIcon,
  'linuxserver/emby': embyserverIcon,
  'advplyr/audiobookshelf': audiobookshelfIcon,
  'qdtoday/qd': qdIcon,
  'songquanpeng/one-api': oneApiIcon,
  'justsong/one-api': oneApiIcon,
  'martialbe/one-api': oneHubIcon,
  'martialbe/one-hub': oneHubIcon,
  'envyafish/byte-muse': byteMuseIcon,
  'yidadaa/chatgpt-next-web': nextChatIcon,
  'mdcng/mdc': mdcIcon,
  'zhaoyangguang/rebatedog': richDogIcon,
  'gatecross/ms_tmdb': msTmdbIcon,
}

/**
 * Short-name matches (last path segment of image repo, lowercase).
 */
const BUILTIN_SHORT_ICONS: Record<string, string> = {
  dockercopilot: dockerCopilotIcon,
  'docker-copilot': dockerCopilotIcon,
  'media-saber': mediaSaberIcon,
  moviepilot: moviepilotIcon,
  'moviepilot-v2': moviepilotIcon,
  'mt-photos': mtPhotosIcon,
  'mt-photos-ai': mtPhotosIcon,
  'it-tools': itToolsIcon,
  'sub-store': subStoreIcon,
  jellyfin: jellyfinIcon,
  redis: redisIcon,
  postgres: postgresIcon,
  postgresql: postgresIcon,
  postgis: postgresIcon,
  pgvector: postgresIcon,
  timescaledb: postgresIcon,
  'sun-panel': sunPanelIcon,
  qinglong: qinglongIcon,
  transmission: transmissionIcon,
  qbittorrent: qbittorrentIcon,
  fndesk: fntvIcon,
  'fntv-record-view': fntvIcon,
  fntv: fntvIcon,
  cookiecloud: cookiecloudIcon,
  'code-server': codeServerIcon,
  iyuuplus: iyuuIcon,
  'iyuuplus-dev-nodb': iyuuIcon,
  iyuu: iyuuIcon,
  lucky: luckyIcon,
  embyserver: embyserverIcon,
  emby: embyserverIcon,
  audiobookshelf: audiobookshelfIcon,
  mysql: mysqlIcon,
  qd: qdIcon,
  qiandao: qdIcon,
  'one-api': oneApiIcon,
  'new-api': oneApiIcon,
  'one-hub': oneHubIcon,
  'byte-muse': byteMuseIcon,
  'chatgpt-next-web': nextChatIcon,
  nextchat: nextChatIcon,
  'next-chat': nextChatIcon,
  mdc: mdcIcon,
  rebatedog: richDogIcon,
  ms_tmdb: msTmdbIcon,
}

/**
 * Substring fallbacks for bundled icons (only distinctive keywords >= 4 chars).
 */
const BUILTIN_SUBSTRING_ICONS: [string, string][] = [
  ['dockercopilot', dockerCopilotIcon],
  ['docker-copilot', dockerCopilotIcon],
  ['moviepilot', moviepilotIcon],
  ['media-saber', mediaSaberIcon],
  ['mt-photos', mtPhotosIcon],
  ['it-tools', itToolsIcon],
  ['sub-store', subStoreIcon],
  ['jellyfin', jellyfinIcon],
  ['sun-panel', sunPanelIcon],
  ['qinglong', qinglongIcon],
  ['transmission', transmissionIcon],
  ['qbittorrent', qbittorrentIcon],
  ['cookiecloud', cookiecloudIcon],
  ['code-server', codeServerIcon],
  ['iyuuplus', iyuuIcon],
  ['embyserver', embyserverIcon],
  ['audiobookshelf', audiobookshelfIcon],
  ['chatgpt-next-web', nextChatIcon],
  ['byte-muse', byteMuseIcon],
  ['rebatedog', richDogIcon],
  ['ms_tmdb', msTmdbIcon],
  ['one-hub', oneHubIcon],
  ['one-api', oneApiIcon],
  ['postgres', postgresIcon],
  ['redis', redisIcon],
  ['mysql', mysqlIcon],
]

/**
 * Curated slug mapping for Dashboard Icons / selfh.st Icons CDN.
 * Maps normalized image repos or short names to canonical icon slugs.
 */
const REMOTE_SLUG_ALIASES: Record<string, string> = {
  // Reverse proxies & web servers
  nginx: 'nginx',
  'nginx-proxy-manager': 'nginx-proxy-manager',
  'jc21/nginx-proxy-manager': 'nginx-proxy-manager',
  caddy: 'caddy',
  traefik: 'traefik',
  haproxy: 'haproxy',
  openresty: 'openresty',
  apache: 'apache',
  httpd: 'apache',
  zoraxy: 'zoraxy',

  // Networking, tunnels & VPN
  cloudflared: 'cloudflare',
  'cloudflare/cloudflared': 'cloudflare',
  tailscale: 'tailscale',
  headscale: 'headscale',
  wireguard: 'wireguard',
  'wg-easy': 'wg-easy',
  zerotier: 'zerotier',
  adguardhome: 'adguard-home',
  'adguard/adguardhome': 'adguard-home',
  'adguard-home': 'adguard-home',
  pihole: 'pi-hole',
  'pi-hole': 'pi-hole',
  unbound: 'unbound',
  'ddns-go': 'ddns-go',
  'jeessy/ddns-go': 'ddns-go',
  clash: 'clash',
  'clash-meta': 'clash',
  mihomo: 'clash',
  metacubex: 'clash',
  'metacubexd': 'clash',
  singbox: 'sing-box',
  'sing-box': 'sing-box',
  frps: 'frp',
  frpc: 'frp',
  frp: 'frp',
  'x-ui': '3x-ui',
  '3x-ui': '3x-ui',
  openwrt: 'openwrt',
  easytier: 'easytier',
  nps: 'nps',
  npc: 'nps',

  // Container & infrastructure management
  portainer: 'portainer',
  'portainer-ce': 'portainer',
  'portainer-ee': 'portainer',
  'portainer/portainer-ce': 'portainer',
  'portainer/portainer-ee': 'portainer',
  watchtower: 'watchtower',
  'containrrr/watchtower': 'watchtower',
  dozzle: 'dozzle',
  'amir20/dozzle': 'dozzle',
  beszel: 'beszel',
  'beszel-agent': 'beszel',
  'uptime-kuma': 'uptime-kuma',
  'louislam/uptime-kuma': 'uptime-kuma',
  nezha: 'nezha',
  'nezha-dashboard': 'nezha',
  registry: 'docker',
  docker: 'docker',
  dind: 'docker',
  dockge: 'dockge',
  komodo: 'komodo',
  diun: 'diun',
  wud: 'whats-up-docker',

  // Monitoring & observability
  grafana: 'grafana',
  prometheus: 'prometheus',
  loki: 'grafana-loki',
  alertmanager: 'prometheus',
  cadvisor: 'cadvisor',
  'node-exporter': 'prometheus',
  influxdb: 'influxdb',
  victoria: 'victoriametrics',
  victoriametrics: 'victoriametrics',
  netdata: 'netdata',
  glances: 'glances',
  jaeger: 'jaeger',
  sentry: 'sentry',
  umami: 'umami',
  plausible: 'plausible',

  // Databases, caches & queues
  mariadb: 'mariadb',
  mongo: 'mongodb',
  mongodb: 'mongodb',
  'mongo-express': 'mongodb',
  memcached: 'memcached',
  valkey: 'valkey',
  dragonfly: 'dragonfly',
  clickhouse: 'clickhouse',
  'clickhouse-server': 'clickhouse',
  elasticsearch: 'elasticsearch',
  kibana: 'kibana',
  opensearch: 'opensearch',
  meilisearch: 'meilisearch',
  qdrant: 'qdrant',
  milvus: 'milvus',
  weaviate: 'weaviate',
  rabbitmq: 'rabbitmq',
  kafka: 'apache-kafka',
  nats: 'nats',
  mosquitto: 'eclipse-mosquitto',
  'eclipse-mosquitto': 'eclipse-mosquitto',
  minio: 'minio',
  etcd: 'etcd',
  consul: 'consul',
  vault: 'hashicorp-vault',
  adminer: 'adminer',
  phpmyadmin: 'phpmyadmin',
  pgadmin: 'pgadmin',
  pgadmin4: 'pgadmin',

  // Media, arr stack & downloads
  plex: 'plex',
  'pms-docker': 'plex',
  sonarr: 'sonarr',
  radarr: 'radarr',
  prowlarr: 'prowlarr',
  jackett: 'jackett',
  bazarr: 'bazarr',
  lidarr: 'lidarr',
  readarr: 'readarr',
  overseerr: 'overseerr',
  jellyseerr: 'jellyseerr',
  tautulli: 'tautulli',
  flaresolverr: 'flaresolverr',
  navidrome: 'navidrome',
  komga: 'komga',
  kavita: 'kavita',
  calibre: 'calibre',
  'calibre-web': 'calibre-web',
  'calibre-web-automated': 'calibre-web',
  aria2: 'aria2',
  'aria2-pro': 'aria2',
  ariang: 'ariang',
  metube: 'metube',
  chinesesubfinder: 'chinesesubfinder',
  nastool: 'nas-tools',
  'nas-tools': 'nas-tools',
  'nas-tool': 'nas-tools',

  // Photos, files & cloud storage
  immich: 'immich',
  'immich-server': 'immich',
  'immich-machine-learning': 'immich',
  'immich-web': 'immich',
  photoprism: 'photoprism',
  alist: 'alist',
  'xhofe/alist': 'alist',
  openlist: 'openlist',
  clouddrive: 'clouddrive',
  clouddrive2: 'clouddrive',
  nextcloud: 'nextcloud',
  owncloud: 'owncloud',
  seafile: 'seafile',
  filebrowser: 'filebrowser',
  cloudreve: 'cloudreve',
  kodbox: 'kodbox',
  syncthing: 'syncthing',
  rclone: 'rclone',
  duplicati: 'duplicati',
  kopia: 'kopia',
  restic: 'restic',
  'paperless-ngx': 'paperless-ngx',
  paperless: 'paperless-ngx',
  'stirling-pdf': 'stirling-pdf',
  's-pdf': 'stirling-pdf',
  'frooodle/s-pdf': 'stirling-pdf',

  // AI & automation
  ollama: 'ollama',
  'open-webui': 'open-webui',
  'ghcr.io/open-webui/open-webui': 'open-webui',
  'lobe-chat': 'lobechat',
  lobechat: 'lobechat',
  'lobehub/lobe-chat': 'lobechat',
  dify: 'dify',
  'dify-web': 'dify',
  'dify-api': 'dify',
  'dify-worker': 'dify',
  'dify-sandbox': 'dify',
  'dify-plugin-daemon': 'dify',
  n8n: 'n8n',
  'n8nio/n8n': 'n8n',
  comfyui: 'comfyui',
  fastgpt: 'fastgpt',
  ragflow: 'ragflow',
  anythingllm: 'anythingllm',
  openclaw: 'openclaw',

  // Smart home
  homeassistant: 'home-assistant',
  'home-assistant': 'home-assistant',
  'home-assistant/home-assistant': 'home-assistant',
  zigbee2mqtt: 'zigbee2mqtt',
  esphome: 'esphome',
  'node-red': 'node-red',
  nodered: 'node-red',
  frigate: 'frigate',
  homebridge: 'homebridge',
  scrypted: 'scrypted',

  // Security, auth & notifications
  vaultwarden: 'vaultwarden',
  'vaultwarden/server': 'vaultwarden',
  bitwarden: 'bitwarden',
  authelia: 'authelia',
  authentik: 'authentik',
  keycloak: 'keycloak',
  ntfy: 'ntfy',
  gotify: 'gotify',
  bark: 'bark',
  'bark-server': 'bark',
  fail2ban: 'fail2ban',
  crowdsec: 'crowdsec',

  // Productivity, notes & wiki
  memos: 'memos',
  'neosmemo/memos': 'memos',
  siyuan: 'siyuan',
  'b3log/siyuan': 'siyuan',
  trilium: 'trilium',
  joplin: 'joplin',
  outline: 'outline',
  bookstack: 'bookstack',
  wiki: 'wikijs',
  wikijs: 'wikijs',
  hedgedoc: 'hedgedoc',
  excalidraw: 'excalidraw',
  drawio: 'drawio',
  onlyoffice: 'onlyoffice',
  freshrss: 'freshrss',
  miniflux: 'miniflux',
  ttrss: 'tiny-tiny-rss',
  wallabag: 'wallabag',
  linkding: 'linkding',
  linkwarden: 'linkwarden',
  hoarder: 'karakeep',
  karakeep: 'karakeep',
  'actual-server': 'actual-budget',
  'actual-budget': 'actual-budget',
  'firefly-iii': 'firefly-iii',
  wallos: 'wallos',
  changedetection: 'changedetection',
  'changedetection.io': 'changedetection',

  // Dev & git
  gitea: 'gitea',
  gitlab: 'gitlab',
  'gitlab-ce': 'gitlab',
  'gitlab-ee': 'gitlab',
  forgejo: 'forgejo',
  jenkins: 'jenkins',
  drone: 'drone',
  woodpecker: 'woodpecker',
  sonarqube: 'sonarqube',
  harbor: 'harbor',
  nexus: 'nexus',
  verdaccio: 'verdaccio',
  wordpress: 'wordpress',
  ghost: 'ghost',
  strapi: 'strapi',
  supabase: 'supabase',
  pocketbase: 'pocketbase',

  // Dashboards & remote desktop
  homarr: 'homarr',
  homepage: 'homepage',
  heimdall: 'heimdall',
  dashy: 'dashy',
  rustdesk: 'rustdesk',
  'rustdesk-server': 'rustdesk',
  hbbs: 'rustdesk',
  hbbr: 'rustdesk',
  guacamole: 'apache-guacamole',
  guacd: 'apache-guacamole',
  meshcentral: 'meshcentral',

  // Base runtimes / OS
  node: 'nodejs',
  nodejs: 'nodejs',
  python: 'python',
  golang: 'go',
  rust: 'rust',
  ubuntu: 'ubuntu',
  debian: 'debian',
  alpine: 'alpine',
}

const DASHBOARD_ICONS_BASE = 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png'
const SELFHST_ICONS_BASE = 'https://cdn.jsdelivr.net/gh/selfhst/icons/png'

const failedIconUrls = new Set<string>()

export function markIconUrlFailed(url: string): void {
  if (url) failedIconUrls.add(url)
}

export function isIconUrlFailed(url: string): boolean {
  return failedIconUrls.has(url)
}

export function clearFailedIconUrl(url: string): void {
  failedIconUrls.delete(url)
}

export function isLocalIconUrl(url: string): boolean {
  return (
    url.startsWith('/') ||
    url.startsWith('data:') ||
    url.startsWith('blob:')
  )
}

function isDigestOnly(ref: string): boolean {
  const s = ref.trim().toLowerCase()
  return !s || s.startsWith('sha256:') || /^[0-9a-f]{12,64}$/.test(s)
}

/**
 * Strips registry host (e.g. ghcr.io/, docker.io/, lscr.io/) and Docker Hub `library/` prefix.
 */
function stripRegistry(repo: string): string {
  const lower = repo.trim().toLowerCase().replace(/^\/+|\/+$/g, '')
  if (!lower) return ''
  const parts = lower.split('/')
  if (parts.length > 1) {
    const first = parts[0]
    if (first.includes('.') || first.includes(':') || first === 'localhost') {
      parts.shift()
    }
  }
  if (parts.length === 2 && parts[0] === 'library') {
    parts.shift()
  }
  return parts.join('/')
}

interface ParsedRef {
  raw: string
  repo: string
  strippedRepo: string
  shortName: string
}

function collectContainerRefs(container: ContainerInfo): ParsedRef[] {
  const refs: ParsedRef[] = []
  const seen = new Set<string>()

  // Prefer createImage first because usingImage can turn into a bare sha256 digest after tag updates.
  for (const candidate of [container.createImage, container.usingImage]) {
    const trimmed = (candidate || '').trim()
    if (!trimmed || isDigestOnly(trimmed) || seen.has(trimmed)) continue
    seen.add(trimmed)
    const { repo, shortName } = parseImageRef(trimmed)
    const strippedRepo = stripRegistry(repo)
    const finalShort = (shortName || strippedRepo.split('/').pop() || '').toLowerCase()
    refs.push({
      raw: trimmed,
      repo: repo.toLowerCase(),
      strippedRepo,
      shortName: finalShort,
    })
  }
  return refs
}

function matchCustomIcon(
  container: ContainerInfo,
  refs: ParsedRef[],
  customIcons: Record<string, string>,
): string | null {
  const entries = Object.entries(customIcons)
  if (entries.length === 0) return null

  // Build lowercase index for case-insensitive lookups
  const lowerMap = new Map<string, string>()
  for (const [k, v] of entries) {
    if (k && v) lowerMap.set(k.toLowerCase(), v)
  }

  const directKeys: string[] = []
  for (const ref of refs) {
    directKeys.push(ref.raw, ref.repo, ref.strippedRepo, ref.shortName)
  }
  if (container.name) {
    directKeys.push(container.name)
  }

  for (const key of directKeys) {
    if (!key) continue
    if (customIcons[key]) return customIcons[key]
    const lowerHit = lowerMap.get(key.toLowerCase())
    if (lowerHit) return lowerHit
  }

  // Fallback compatibility with legacy ko() prefix matching
  for (const ref of refs) {
    for (const [rawKey, val] of entries) {
      if (!rawKey || !val) continue
      const key = rawKey.toLowerCase()
      const keyRepo = key.split(':')[0]
      if (
        ref.repo === key ||
        ref.strippedRepo === key ||
        ref.repo === keyRepo ||
        ref.strippedRepo === keyRepo ||
        ref.repo.startsWith(`${key}:`) ||
        ref.repo.startsWith(`${key}/`) ||
        ref.strippedRepo.startsWith(`${key}/`)
      ) {
        return val
      }
    }
  }

  return null
}

function matchBuiltinIcon(container: ContainerInfo, refs: ParsedRef[]): string | null {
  // 1. Exact repository match (stripped of registry prefix)
  for (const ref of refs) {
    if (BUILTIN_REPO_ICONS[ref.strippedRepo]) return BUILTIN_REPO_ICONS[ref.strippedRepo]
    if (BUILTIN_REPO_ICONS[ref.repo]) return BUILTIN_REPO_ICONS[ref.repo]
  }

  // 2. Exact short-name match
  for (const ref of refs) {
    if (BUILTIN_SHORT_ICONS[ref.shortName]) return BUILTIN_SHORT_ICONS[ref.shortName]
  }

  // 3. Safe substring match against repo / shortName
  for (const ref of refs) {
    for (const [needle, icon] of BUILTIN_SUBSTRING_ICONS) {
      if (ref.strippedRepo.includes(needle) || ref.shortName.includes(needle)) {
        return icon
      }
    }
  }

  // 4. Container name fallback (exact short-name match or safe substring)
  const containerName = (container.name || '').trim().toLowerCase()
  if (containerName) {
    if (BUILTIN_SHORT_ICONS[containerName]) return BUILTIN_SHORT_ICONS[containerName]
    for (const [needle, icon] of BUILTIN_SUBSTRING_ICONS) {
      if (containerName.includes(needle)) return icon
    }
  }

  return null
}

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/_/g, '-')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

function deriveRemoteSlugs(container: ContainerInfo, refs: ParsedRef[]): string[] {
  const slugs: string[] = []
  const addSlug = (s: string | undefined) => {
    if (!s) return
    const clean = sanitizeSlug(s)
    if (clean && clean.length >= 2 && !slugs.includes(clean)) {
      slugs.push(clean)
    }
  }

  for (const ref of refs) {
    // 1. Curated alias map first (exact repo, stripped repo, shortName)
    addSlug(REMOTE_SLUG_ALIASES[ref.repo])
    addSlug(REMOTE_SLUG_ALIASES[ref.strippedRepo])
    addSlug(REMOTE_SLUG_ALIASES[ref.shortName])

    // 2. Raw shortName as slug
    const cleanShort = sanitizeSlug(ref.shortName)
    addSlug(cleanShort)

    // 3. Strip common Docker image suffixes (e.g. foo-server, foo-web, foo-ce)
    const strippedSuffix = cleanShort.replace(
      /-(server|web|api|worker|app|docker|ce|ee|alpine|official|stable|latest|v\d+)$/,
      '',
    )
    if (strippedSuffix && strippedSuffix !== cleanShort) {
      addSlug(REMOTE_SLUG_ALIASES[strippedSuffix] ?? strippedSuffix)
    }

    // 4. Namespace fallback when shortName is generic (e.g. vaultwarden/server, adguard/adguardhome)
    const repoParts = ref.strippedRepo.split('/')
    if (repoParts.length >= 2) {
      const org = sanitizeSlug(repoParts[repoParts.length - 2])
      if (
        ['server', 'web', 'app', 'docker', 'core', 'service', 'client', 'agent'].includes(cleanShort)
      ) {
        addSlug(REMOTE_SLUG_ALIASES[org] ?? org)
      }
    }
  }

  // 5. Container name alias check (only curated aliases to avoid noisy 404s for arbitrary names)
  const cleanContainerName = sanitizeSlug(container.name || '')
  if (cleanContainerName && REMOTE_SLUG_ALIASES[cleanContainerName]) {
    addSlug(REMOTE_SLUG_ALIASES[cleanContainerName])
  }

  return slugs.slice(0, 2)
}

/**
 * Resolves a prioritized list of real icon URLs for a Docker container:
 *   1. User-uploaded custom icon (/api/icons/)
 *   2. Locally bundled built-in app icon (offline-safe, zero latency)
 *   3. Dashboard Icons / selfh.st Icons CDN fallbacks
 */
export function resolveContainerIcons(
  container: ContainerInfo,
  customIcons: Record<string, string>,
): string[] {
  const urls: string[] = []
  const push = (url: string | null) => {
    if (url && !urls.includes(url)) urls.push(url)
  }

  const refs = collectContainerRefs(container)

  // Tier 1: Custom uploaded icon takes highest priority
  push(matchCustomIcon(container, refs, customIcons))

  // Tier 2: Locally bundled real app icon
  const builtin = matchBuiltinIcon(container, refs)
  if (builtin) {
    push(builtin)
    // Built-in icon is guaranteed local; no need to hit external CDNs
    return urls
  }

  // Tier 3: Dashboard Icons + selfh.st CDN fallback
  const slugs = deriveRemoteSlugs(container, refs)
  for (const slug of slugs) {
    push(`${DASHBOARD_ICONS_BASE}/${slug}.png`)
    push(`${SELFHST_ICONS_BASE}/${slug}.png`)
  }

  return urls
}
