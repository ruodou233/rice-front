import { afterEach, describe, expect, it, vi } from 'vitest'

import { BACKEND_BASE, backend, RequestError } from './http'
import {
  DEMO_PDS_ACCESS_TOKEN,
  DEMO_RICE_TOKEN,
  DEMO_USER,
  resetDemoAccount,
  type DemoTransfer,
  type DemoWallet,
} from './demo-account'
import { readStoredSession } from '~/features/session/session'
import { isRiceSession } from '~/features/session/session-data'

const demoOn = () => vi.stubEnv('VITE_XIANGJIAN_DEMO_ACCOUNT', '1')
const demoOff = () => vi.stubEnv('VITE_XIANGJIAN_DEMO_ACCOUNT', '0')

function mockFetch(response: Response = Response.json({ data: {} })) {
  const request = vi.fn().mockResolvedValue(response)
  vi.stubGlobal('fetch', request)
  return request
}

function mockOffline() {
  const request = vi.fn(() => Promise.reject(new Error('不应打真实网络')))
  vi.stubGlobal('fetch', request)
  return request
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  resetDemoAccount()
})

describe('演示账号开关', () => {
  it('打开时读到内置模拟会话，且能通过 isRiceSession', () => {
    demoOn()
    const session = readStoredSession()
    expect(isRiceSession(session)).toBe(true)
    expect(session).toMatchObject({
      token: DEMO_RICE_TOKEN,
      user: { id: 'demo-user', handle: 'demo.example', nickname: '示例用户', wallet_address: expect.any(String) },
      pds: { did: session?.user.did, handle: 'demo.example', access_jwt: 'demo-access' },
    })
    expect(session?.user.did).toBe(session?.pds.did)
    expect(session?.pds.refresh_jwt).toBeTruthy()
  })

  it('关闭时没有模拟会话，也不拦截请求', async () => {
    demoOff()
    expect(readStoredSession()).toBeNull()

    const request = mockFetch(Response.json({ data: { id: 'real-user' } }))
    await backend('/api/users/me', { token: DEMO_RICE_TOKEN })

    expect(request).toHaveBeenCalledOnce()
    const [input, init] = request.mock.calls[0] as [string, RequestInit]
    expect(input).toBe(`${BACKEND_BASE}/api/users/me`)
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${DEMO_RICE_TOKEN}`)
  })
})

describe('演示账号本人数据', () => {
  it('GET /api/wallet 从 700 起算，流水里有收到的谢谢', async () => {
    demoOn()
    const request = mockOffline()
    const { data: wallet } = await backend<{ data: DemoWallet }>('/api/wallet', { token: DEMO_RICE_TOKEN })

    expect(wallet.balance).toBe(700)
    expect(wallet.frozen).toBe(0)
    expect(wallet.entries.some((entry) => entry.kind === 'gift' && entry.to_user?.id === DEMO_USER.id && entry.memo)).toBe(true)
    expect(wallet.entries.some((entry) => entry.kind === 'gift' && entry.from_user?.id === DEMO_USER.id && entry.memo)).toBe(true)
    expect(request).not.toHaveBeenCalled()
  })

  it('GET /api/wallet?before= 能翻到下一页', async () => {
    demoOn()
    mockOffline()
    const { data: wallet } = await backend<{ data: DemoWallet }>('/api/wallet?before=demo-thanks-2', { token: DEMO_RICE_TOKEN })
    expect(wallet.entries.map((entry) => entry.id)).toEqual(['demo-sent-1', 'demo-thanks-3'])
    expect(wallet.next_cursor).toBeNull()
  })

  it('送过几笔后分页游标不重不漏', async () => {
    demoOn()
    mockFetch(Response.json({ data: { id: 'real-user-1', did: 'did:plc:realuser', handle: 'real.example', nickname: '真伙伴' } }))
    for (const amount of [30, 30, 30]) {
      await backend('/api/grain_transfers', { method: 'POST', token: DEMO_RICE_TOKEN, json: { to: 'real-user-1', amount, kind: 'gift' } })
    }

    const { data: first } = await backend<{ data: DemoWallet }>('/api/wallet', { token: DEMO_RICE_TOKEN })
    expect(first.entries).toHaveLength(5)
    expect(first.entries[0].id).toBe('demo-transfer-3')
    expect(first.next_cursor).toBe('demo-thanks-2')

    const { data: second } = await backend<{ data: DemoWallet }>(`/api/wallet?before=${first.next_cursor}`, { token: DEMO_RICE_TOKEN })
    expect(second.entries.map((entry) => entry.id)).toEqual(['demo-sent-1', 'demo-thanks-3'])
    expect(second.next_cursor).toBeNull()
  })

  it('本人公开主页和勋章不带 token 也命中（页面就是这么调的）', async () => {
    demoOn()
    const request = mockOffline()

    const profile = await backend<{ data: { wallet_address?: string } }>(`/api/users/${DEMO_USER.did}/profile`)
    expect(profile.data.wallet_address).toBeTruthy()

    const badges = await backend<{ data: unknown[] }>(`/api/users/${DEMO_USER.handle}/badges`)
    expect(badges.data.length).toBeGreaterThan(0)
    expect(request).not.toHaveBeenCalled()
  })

  it('别人的公开主页不带 token 时照常转发', async () => {
    demoOn()
    const request = mockFetch(Response.json({ data: { id: 'someone' } }))
    await backend('/api/users/someone.example/profile')

    expect(request).toHaveBeenCalledOnce()
    expect(request.mock.calls[0][0]).toBe(`${BACKEND_BASE}/api/users/someone.example/profile`)
  })

  it('本人资料、勋章、通知、我的节点都返回假数据', async () => {
    demoOn()
    const request = mockOffline()

    const me = await backend<{ data: typeof DEMO_USER }>('/api/users/me', { token: DEMO_RICE_TOKEN })
    expect(me.data.id).toBe(DEMO_USER.id)
    expect(me.data.did).toBe(DEMO_USER.did)

    const profile = await backend<{ data: { wallet_address?: string } }>(`/api/users/${DEMO_USER.did}/profile`, { token: DEMO_RICE_TOKEN })
    expect(profile.data.wallet_address).toBeTruthy()

    const badges = await backend<{ data: Array<{ name: string; awarded_at: string | null }> }>(`/api/users/${DEMO_USER.handle}/badges`, { token: DEMO_RICE_TOKEN })
    expect(badges.data.length).toBeGreaterThan(0)
    expect(badges.data.some((badge) => badge.awarded_at === null)).toBe(true)
    expect(badges.data.some((badge) => typeof badge.awarded_at === 'string')).toBe(true)

    expect(await backend('/api/nodes?mine=managed', { token: DEMO_RICE_TOKEN })).toEqual({ data: [] })
    expect(await backend('/api/notifications', { token: DEMO_RICE_TOKEN })).toEqual({ notifications: [], cursor: null })
    expect(await backend('/pds/xrpc/app.bsky.notification.listNotifications?limit=30', { token: DEMO_PDS_ACCESS_TOKEN })).toEqual({ notifications: [] })
    expect(await backend('/pds/xrpc/app.bsky.feed.getTimeline?limit=50', { token: DEMO_PDS_ACCESS_TOKEN })).toEqual({ feed: [] })
    expect(await backend('/pds/xrpc/com.atproto.repo.listRecords?repo=did', { token: DEMO_PDS_ACCESS_TOKEN })).toEqual({ records: [] })
    expect(request).not.toHaveBeenCalled()
  })
})

describe('演示账号送稻米', () => {
  it('回执字段齐全，余额扣减并多一条 gift 流水', async () => {
    demoOn()
    const request = mockFetch(Response.json({
      data: { id: 'real-user-1', did: 'did:plc:realuser', handle: 'real.example', nickname: '真伙伴', bio: null, avatar: null, node_member: false },
    }))

    const { data: receipt } = await backend<{ data: DemoTransfer }>('/api/grain_transfers', {
      method: 'POST', token: DEMO_RICE_TOKEN,
      json: { to: 'real-user-1', amount: 30, kind: 'gift', memo: '谢谢你的帮忙', client_request_id: 'demo-request' },
    })

    // 和 features/grains/api.ts、feed/reward.ts 的前端校验对齐
    expect(receipt.id).toBeTruthy()
    expect(receipt.amount).toBe(30)
    expect(receipt.to.id).toBe('real-user-1')
    expect(receipt.to.did).toBe('did:plc:realuser')
    expect(receipt.to.handle).toBe('real.example')
    expect(receipt.to.nickname).toBe('真伙伴')
    expect(Number.isFinite(new Date(receipt.inserted_at).getTime())).toBe(true)
    // 收件人资料来自公开接口，且这一次确实转发了（按访客）
    expect(request).toHaveBeenCalledOnce()

    const { data: wallet } = await backend<{ data: DemoWallet }>('/api/wallet', { token: DEMO_RICE_TOKEN })
    expect(wallet.balance).toBe(670)
    expect(wallet.entries[0]).toMatchObject({
      kind: 'gift', amount: 30, memo: '谢谢你的帮忙',
      from_user: { id: DEMO_USER.id }, to_user: { id: 'real-user-1' },
    })
  })

  it('收件人查不到时用请求里的 id 兜一个 handle', async () => {
    demoOn()
    const request = vi.fn().mockRejectedValue(new TypeError('fetch failed'))
    vi.stubGlobal('fetch', request)

    const { data: receipt } = await backend<{ data: DemoTransfer }>('/api/nodes/node-1/grain_transfers', {
      method: 'POST', token: DEMO_RICE_TOKEN, json: { to: 'ghost-user', amount: 5, kind: 'gift' },
    })

    expect(receipt.amount).toBe(5)
    expect(receipt.to).toMatchObject({ id: 'ghost-user', handle: 'ghost-user' })
  })

  it('超过余额报 422「稻米余额不足」，余额不变', async () => {
    demoOn()
    mockOffline()
    const error = await backend('/api/grain_transfers', {
      method: 'POST', token: DEMO_RICE_TOKEN, json: { to: 'real-user-1', amount: 701, kind: 'gift' },
    }).catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(RequestError)
    expect((error as RequestError).status).toBe(422)
    expect((error as Error).message).toBe('稻米余额不足')

    const { data: wallet } = await backend<{ data: DemoWallet }>('/api/wallet', { token: DEMO_RICE_TOKEN })
    expect(wallet.balance).toBe(700)
  })
})

describe('演示账号写操作与转发', () => {
  it('其他写请求返回 403，不是 401', async () => {
    demoOn()
    mockOffline()
    for (const [method, path] of [['POST', '/api/moderation/check'], ['PATCH', '/api/users/me'], ['DELETE', '/api/session']] as const) {
      const error = await backend(path, { method, token: DEMO_RICE_TOKEN, json: { text: '帖子' } }).catch((reason: unknown) => reason)
      expect(error).toBeInstanceOf(RequestError)
      expect((error as RequestError).status).toBe(403)
      expect((error as RequestError).status).not.toBe(401)
      expect((error as Error).message).toBe('演示账号不能执行此操作')
    }
  })

  it('公开 GET 去掉 token 再转发', async () => {
    demoOn()
    const request = mockFetch(Response.json({ data: [] }))
    await backend('/api/events?limit=10', { token: DEMO_RICE_TOKEN })

    expect(request).toHaveBeenCalledOnce()
    const [input, init] = request.mock.calls[0] as [string, RequestInit]
    expect(input).toBe(`${BACKEND_BASE}/api/events?limit=10`)
    expect(init.headers ?? {}).not.toHaveProperty('Authorization')
  })

  it('PDS 读取改写成公开 AppView，同样去掉 token', async () => {
    demoOn()
    const request = mockFetch(Response.json({ thread: {} }))
    await backend('/pds/xrpc/app.bsky.feed.getPostThread?uri=at%3A%2F%2Fdemo', { token: DEMO_PDS_ACCESS_TOKEN })

    expect(request).toHaveBeenCalledOnce()
    const [input, init] = request.mock.calls[0] as [string, RequestInit]
    expect(input).toBe(`${BACKEND_BASE}/bsky/xrpc/app.bsky.feed.getPostThread?uri=at%3A%2F%2Fdemo`)
    expect(init.headers ?? {}).not.toHaveProperty('Authorization')
  })

  it('找收件人先查公开资料，命中就是 exact', async () => {
    demoOn()
    const request = mockFetch(Response.json({
      data: { id: 'real-user-2', did: 'did:plc:realuser2', handle: 'partner.example', nickname: '伙伴', bio: null, avatar: null, node_member: false },
    }))

    const body = await backend<{ data: Array<{ id: string }>; exact: boolean }>('/api/grain_transfers/recipients?q=partner.example', { token: DEMO_RICE_TOKEN })

    expect(body.exact).toBe(true)
    expect(body.data.map((user) => user.id)).toEqual(['real-user-2'])
    expect(request.mock.calls[0][0]).toBe(`${BACKEND_BASE}/api/users/partner.example/profile`)
  })

  it('公开资料没命中时退回公开搜索', async () => {
    demoOn()
    const request = vi.fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(Response.json({ data: [{ id: 'real-user-3', did: 'did:plc:realuser3', handle: 'p3.example', nickname: '候选', bio: null, avatar: null, node_member: false }] }))
    vi.stubGlobal('fetch', request)

    const body = await backend<{ data: Array<{ id: string }>; exact: boolean }>('/api/grain_transfers/recipients?q=候选', { token: DEMO_RICE_TOKEN })

    expect(body.exact).toBe(false)
    expect(body.data.map((user) => user.id)).toEqual(['real-user-3'])
    expect(String(request.mock.calls[1][0])).toContain('/api/users/search?q=%E5%80%99%E9%80%89')
  })
})
