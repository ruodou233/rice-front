/// <reference types="vite/client" />
import { backend, RequestError, type BackendInit } from './http'
import type { RicePublicUser, RiceSession, RiceUser } from './models'

/**
 * 批 1「模拟账号」：`VITE_XIANGJIAN_DEMO_ACCOUNT=1` 时，网站一打开就是虚构的「示例用户」。
 * 自己的资料、钱包、勋章、通知返回本文件的假数据；公开页面（广场、任务、活动、节点、别人主页）
 * 去掉模拟 token 按访客转发，内容是真的；送稻米只在本进程内记账，不写真实后端。
 * 关闭开关时这里没有任何代码被走到，行为和原来一样。
 */

export const DEMO_RICE_TOKEN = 'demo-rice-token'
export const DEMO_PDS_ACCESS_TOKEN = 'demo-access'
const DEMO_REFRESH_TOKEN = 'demo-refresh'
const DEMO_PDS_SERVICE = 'https://pds.demo.example'
const DEMO_DID = 'did:plc:xiangjiandemoaccount'
const DEMO_HANDLE = 'demo.example'
const DEMO_USER_ID = 'demo-user'
const DEMO_WALLET_ADDRESS = 'xj1qxiangjiandemo0000000000000000000000000000'
const DEMO_STARTING_BALANCE = 700
/** 账面「累计获得」= 初始 700 + 流水里收到的 90，和余额不是同一笔账。 */
const DEMO_BASE_EARNED = 700
const DEMO_WALLET_PAGE_SIZE = 5

export type DemoWalletEntry = {
  id: string
  kind: 'reserved' | 'refunded' | 'grant' | 'gift' | 'reward' | 'task_reward' | 'event_fee' | 'community_fund'
  amount: number
  memo?: string | null
  subject_uri: string | null
  inserted_at: string
  from_user: Pick<RicePublicUser, 'id' | 'nickname' | 'handle'> | null
  to_user: Pick<RicePublicUser, 'id' | 'nickname' | 'handle'> | null
}
export type DemoWallet = { balance: number; frozen: number; earned: number; entries: DemoWalletEntry[]; next_cursor?: string | null }
export type DemoTransfer = { id: string; amount: number; to: Pick<RicePublicUser, 'id' | 'did' | 'handle' | 'nickname'>; inserted_at: string }

/** 开关每次调用都重新读，vitest 里可以 vi.stubEnv 切换。 */
export function demoAccountEnabled() {
  return import.meta.env.VITE_XIANGJIAN_DEMO_ACCOUNT === '1'
}

/** 命中模拟账号的两个 token（rice 会话 token 和 pds access_jwt）才进演示分支。 */
function hasDemoToken(token: string | undefined) {
  return token === DEMO_RICE_TOKEN || token === DEMO_PDS_ACCESS_TOKEN
}

const isProfilePath = (parts: string[]) => parts.length === 4 && parts[0] === 'api' && parts[1] === 'users' && parts[3] === 'profile'
const isBadgesPath = (parts: string[]) => parts.length === 4 && parts[0] === 'api' && parts[1] === 'users' && parts[3] === 'badges'
const isNodeTransferPath = (parts: string[]) => parts.length === 4 && parts[0] === 'api' && parts[1] === 'nodes' && parts[3] === 'grain_transfers'

/**
 * 带模拟 token 的请求，以及本人主页 / 勋章这两条公开接口：它们在页面里是**不带 token**
 * 调用的（`loadSocialProfile`、`getUserBadges`），不拦的话虚构用户查不到。
 */
export function isDemoRequest(token: string | undefined, path = '') {
  if (!demoAccountEnabled()) return false
  if (hasDemoToken(token)) return true
  if (token !== undefined) return false
  const parts = new URL(path, 'http://demo.invalid').pathname.split('/').filter(Boolean)
  return (isProfilePath(parts) || isBadgesPath(parts)) && isSelf(parts[2])
}

export const DEMO_USER: RiceUser = {
  id: DEMO_USER_ID,
  did: DEMO_DID,
  handle: DEMO_HANDLE,
  nickname: '示例用户',
  bio: '这是路演用的模拟账号，余额和稻米记录都是本地演示数据。',
  avatar: null,
  grain_balance: DEMO_STARTING_BALANCE,
  grain_frozen_balance: 0,
  node_member: false,
  can_publish_tasks: false,
  superuser: false,
  email: null,
  phone: null,
  phone_region: null,
  wallet_address: DEMO_WALLET_ADDRESS,
  inserted_at: '2026-11-01T02:00:00Z',
}

export function createDemoSession(): RiceSession {
  return {
    token: DEMO_RICE_TOKEN,
    user: { ...DEMO_USER },
    pds: {
      service: DEMO_PDS_SERVICE,
      did: DEMO_DID,
      handle: DEMO_HANDLE,
      access_jwt: DEMO_PDS_ACCESS_TOKEN,
      refresh_jwt: DEMO_REFRESH_TOKEN,
    },
  }
}

const demoUserRef = (user: Pick<RicePublicUser, 'id' | 'nickname' | 'handle'>) =>
  ({ id: user.id, nickname: user.nickname, handle: user.handle })

const partner = (id: string, handle: string, nickname: string): Pick<RicePublicUser, 'id' | 'nickname' | 'handle'> =>
  ({ id, nickname, handle })

const DEMO_RECEIVED_ENTRIES: DemoWalletEntry[] = [
  {
    id: 'demo-thanks-1', kind: 'gift', amount: 50, memo: '谢谢你来帮忙布置市集摊位，照片都拍得很好！',
    subject_uri: null, inserted_at: '2026-11-26T01:20:00Z',
    from_user: partner('demo-ying', 'aying.example', '阿英'), to_user: demoUserRef(DEMO_USER),
  },
  {
    id: 'demo-thanks-2', kind: 'gift', amount: 30, memo: '谢谢你帮我把工具搬到镇上，省了我一趟。',
    subject_uri: null, inserted_at: '2026-11-24T04:05:00Z',
    from_user: partner('demo-xiaoman', 'xiaoman.example', '小满'), to_user: demoUserRef(DEMO_USER),
  },
  {
    id: 'demo-sent-1', kind: 'gift', amount: 20, memo: '市集那天的饭钱，辛苦啦。',
    subject_uri: null, inserted_at: '2026-11-22T11:30:00Z',
    from_user: demoUserRef(DEMO_USER), to_user: partner('demo-ying', 'aying.example', '阿英'),
  },
  {
    id: 'demo-thanks-3', kind: 'gift', amount: 10, memo: '谢谢你在群里帮我找木工师傅。',
    subject_uri: null, inserted_at: '2026-11-19T07:40:00Z',
    from_user: partner('demo-laozhou', 'laozhou.example', '老周'), to_user: demoUserRef(DEMO_USER),
  },
]

// 官网后台的 13 枚勋章全集（id、名字照真实接口抄），没获得的 awarded_at 为 null。
// 图片是官网真实勋章图（压到 160px 存成 jpg），放在 public/badges/ 里，路演现场不依赖网络。
// official-1~6 是原有六张，official-7~13 按接口的 image.id 新下载。
const DEMO_BADGES = [
  { id: '3mtluowzvhgr5', name: 'badge', image: { url: '/badges/official-7.jpg' }, awarded_at: null },
  { id: '3mtluox3ugkr5', name: '乡建之星', image: { url: '/badges/official-8.jpg' }, awarded_at: null },
  { id: '3mtluox5fifr5', name: '终身成就', image: { url: '/badges/official-6.jpg' }, awarded_at: null },
  { id: '3mtluox6e6rr5', name: '乡建之星', image: { url: '/badges/official-9.jpg' }, awarded_at: null },
  { id: '3mtluox7e3lr5', name: '乡建之星“25周年”', image: { url: '/badges/official-10.jpg' }, awarded_at: null },
  { id: '3mtluoxae57r5', name: '开拓先锋', image: { url: '/badges/official-5.jpg' }, awarded_at: null },
  { id: '3mtluoxbdber5', name: '特殊贡献', image: { url: '/badges/official-11.jpg' }, awarded_at: null },
  { id: '3mtluoxcolzr5', name: '传播达人', image: { url: '/badges/official-3.jpg' }, awarded_at: '2026-11-21T06:10:00Z' },
  { id: '3mtluoxdtsar5', name: '“思”路行者', image: { url: '/badges/official-12.jpg' }, awarded_at: null },
  { id: '3mtluoxesrrr5', name: '鼎力支持', image: { url: '/badges/official-13.jpg' }, awarded_at: null },
  { id: '3mtluoxfuetr5', name: '服务标兵', image: { url: '/badges/official-2.jpg' }, awarded_at: '2026-11-12T08:30:00Z' },
  { id: '3mtluoxgycpr5', name: '乡建新秀', image: { url: '/badges/official-1.jpg' }, awarded_at: '2026-11-02T03:00:00Z' },
  { id: '3mtluoxhwsdr5', name: '乡建之星', image: { url: '/badges/official-4.jpg' }, awarded_at: null },
]

// 本进程内「已送出」的总额和流水。dev server 重启清零；dev server 可能在服务端执行，所以不碰 window。
let demoSpent = 0
let demoTransferSeq = 0
const demoSentEntries: DemoWalletEntry[] = []

/** 测试和演示重跑用：清掉本次进程记下的送出。 */
export function resetDemoAccount() {
  demoSpent = 0
  demoTransferSeq = 0
  demoSentEntries.length = 0
}

const availableBalance = () => DEMO_STARTING_BALANCE - demoSpent

function demoWallet(before?: string): DemoWallet {
  const all = [...demoSentEntries, ...DEMO_RECEIVED_ENTRIES]
  let start = 0
  if (before) {
    const index = all.findIndex((entry) => entry.id === before)
    // 找不到游标（比如重启后）就当没有更多。
    start = index < 0 ? -1 : index + 1
  }
  const entries = start < 0 ? [] : all.slice(start, start + DEMO_WALLET_PAGE_SIZE)
  // next_cursor 是这一页最后一条；下一轮用 before=它继续往后取。
  const lastId = entries.length ? entries[entries.length - 1].id : null
  const hasMore = start >= 0 && start + entries.length < all.length
  const earned = DEMO_BASE_EARNED + DEMO_RECEIVED_ENTRIES.reduce((sum, entry) => sum + entry.amount, 0)
  return {
    balance: availableBalance(),
    frozen: 0,
    earned,
    entries,
    next_cursor: hasMore ? lastId : null,
  }
}

const selfIdentifiers = new Set([DEMO_USER_ID, DEMO_DID, DEMO_HANDLE])

function isSelf(identifier: string) {
  let decoded = identifier
  try { decoded = decodeURIComponent(identifier) } catch { /* 保持原样 */ }
  return selfIdentifiers.has(decoded)
}

/** 公开接口查一个人，带 id/did/handle 都能查；查不到返回 null，不抛错。 */
async function fetchPublicUser(identifier: string): Promise<RicePublicUser | null> {
  const query = identifier.trim()
  if (!query) return null
  try {
    const body = await backend<{ data?: RicePublicUser }>(`/api/users/${encodeURIComponent(query)}/profile`)
    const user = body?.data
    if (!user || typeof user.id !== 'string' || !user.id) return null
    return user
  } catch {
    return null
  }
}

type TransferRequest = { to?: unknown; amount?: unknown; memo?: unknown; subject_uri?: unknown }

function parseAmount(value: unknown) {
  return typeof value === 'number' ? value : Number(value)
}

async function createDemoTransfer(init: BackendInit): Promise<DemoTransfer> {
  const json = (init.json ?? {}) as TransferRequest
  const to = typeof json.to === 'string' ? json.to.trim() : ''
  const amount = parseAmount(json.amount)
  if (!to || !Number.isSafeInteger(amount) || amount < 1) {
    throw new RequestError('请选择送给谁，并输入正整数稻米数量。', 422, '')
  }
  if (amount > availableBalance()) throw new RequestError('稻米余额不足', 422, '')

  // 收件人信息按请求里的 id 去公开接口补齐；补不到就用请求里的 id 兜一个 handle。
  const found = await fetchPublicUser(to)
  const recipient = found
    ? { id: found.id, did: typeof found.did === 'string' ? found.did : '', handle: found.handle || to, nickname: found.nickname ?? found.handle ?? to }
    : { id: to, did: '', handle: to, nickname: to }

  const memo = typeof json.memo === 'string' && json.memo.trim() ? json.memo.trim() : null
  const subjectUri = typeof json.subject_uri === 'string' ? json.subject_uri : null
  const insertedAt = new Date().toISOString()
  const id = `demo-transfer-${++demoTransferSeq}`

  demoSpent += amount
  demoSentEntries.unshift({
    id, kind: 'gift', amount, memo, subject_uri: subjectUri, inserted_at: insertedAt,
    from_user: demoUserRef(DEMO_USER), to_user: recipient,
  })
  return { id, amount, to: recipient, inserted_at: insertedAt }
}

async function findDemoRecipients(queryString: string) {
  const q = (new URLSearchParams(queryString).get('q') ?? '').trim().replace(/^@/, '')
  if (!q) return { data: [], exact: false }
  const exact = await fetchPublicUser(q)
  if (exact) return { data: [exact], exact: true }
  try {
    const page = await backend<{ data?: RicePublicUser[] }>(`/api/users/search?${new URLSearchParams({ q, limit: '10' })}`)
    return { data: Array.isArray(page?.data) ? page.data : [], exact: false }
  } catch {
    return { data: [], exact: false }
  }
}

/** 去掉模拟 token（以及手写的 Authorization），其余参数照旧，按访客转发。 */
function guestInit(init: BackendInit): BackendInit {
  const clean: BackendInit = { ...init }
  delete clean.token
  if (clean.headers) {
    const headers = Object.fromEntries(Object.entries(clean.headers).filter(([key]) => key.toLowerCase() !== 'authorization'))
    if (Object.keys(headers).length) clean.headers = headers
    else delete clean.headers
  }
  return clean
}

async function routeDemoRequest(path: string, init: BackendInit): Promise<unknown> {
  const method = (init.method ?? 'GET').toUpperCase()
  const url = new URL(path, 'http://demo.invalid')
  const { pathname, search } = url
  const parts = pathname.split('/').filter(Boolean)

  if (method === 'GET') {
    // 余额看 /api/wallet；这里用固定值，免得 /me 的 loader 把演示用户写回 localStorage、盖掉真实登录。
    if (pathname === '/api/users/me') return { data: { ...DEMO_USER } }
    if (isProfilePath(parts) && isSelf(parts[2])) {
      return {
        data: {
          id: DEMO_USER.id, did: DEMO_USER.did, handle: DEMO_USER.handle, nickname: DEMO_USER.nickname,
          bio: DEMO_USER.bio, avatar: DEMO_USER.avatar, node_member: DEMO_USER.node_member,
          wallet_address: DEMO_USER.wallet_address,
        },
      }
    }
    if (isBadgesPath(parts) && isSelf(parts[2])) return { data: DEMO_BADGES }
    if (pathname === '/api/wallet') return { data: demoWallet(new URLSearchParams(search).get('before') ?? undefined) }
    if (pathname === '/api/nodes' && new URLSearchParams(search).has('mine')) return { data: [] }
    if (pathname === '/api/notifications') return { notifications: [], cursor: null }
    if (pathname === '/api/grain_transfers/recipients') return findDemoRecipients(search)
    if (pathname === '/pds/xrpc/app.bsky.notification.listNotifications') return { notifications: [] }
    if (pathname === '/pds/xrpc/app.bsky.feed.getTimeline') return { feed: [] }
    if (pathname === '/pds/xrpc/com.atproto.repo.listRecords') return { records: [] }
    // 公开页面按访客转发：任务、活动、节点、别人主页、搜索都还能看到真实内容。
    if (pathname.startsWith('/api/')) return backend(path, guestInit(init))
    if (pathname.startsWith('/pds/xrpc/')) return backend(path.replace(/^\/pds\/xrpc\//, '/bsky/xrpc/'), guestInit(init))
    return backend(path, guestInit(init))
  }

  if (method === 'POST' && (pathname === '/api/grain_transfers' || isNodeTransferPath(parts))) {
    return { data: await createDemoTransfer(init) }
  }
  // 403 而不是 401：401 会被前端当成登录失效，把会话清掉。
  throw new RequestError('演示账号不能执行此操作', 403, '')
}

export function demoBackend<T = unknown>(path: string, init: BackendInit): Promise<T> {
  return routeDemoRequest(path, init) as Promise<T>
}
