import { Children, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RiceSession } from '~/lib/models'
import { defaultParseSearch, Link } from '@tanstack/react-router'

const mock = vi.hoisted(() => ({
  recipient: vi.fn(), send: vi.fn(), session: null as RiceSession | null,
  stored: null as RiceSession | null, values: [] as unknown[], index: 0,
  parent: [] as unknown[], child: [] as unknown[], key: '', scanning: false, nodeId: undefined as string | undefined,
  navigate: vi.fn(), to: undefined as string | undefined, card: undefined as string | undefined,
  canGoBack: false, back: vi.fn(), badges: vi.fn(),
}))
vi.mock('./api', () => ({ findTransferRecipients: mock.recipient, sendPersonalGrains: mock.send }))
vi.mock('../profile/api', () => ({ getUserBadges: mock.badges }))
vi.mock('../session/session', () => ({ useStoredSession: () => ({ session: mock.session }), readStoredSession: () => mock.stored }))
vi.mock('@tanstack/react-router', async (original) => ({
  ...await original<typeof import('@tanstack/react-router')>(), Link: () => null,
  createFileRoute: () => (options: unknown) => ({ options }),
  useMatch: () => mock.scanning ? {} : undefined,
  useNavigate: () => mock.navigate,
  useCanGoBack: () => mock.canGoBack,
  useRouter: () => ({ history: { back: mock.back } }),
}))
vi.mock('~/features/social/UserProfilePage', () => ({ UserProfilePage: () => null }))
vi.mock('~/components/DetailDialog', () => ({ DetailDialog: () => null }))
vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  useCallback: (callback: unknown) => callback,
  useState: (initial: unknown) => {
    const index = mock.index++
    if (!(index in mock.values)) mock.values[index] = initial
    const values = mock.values
    return [values[index], (value: unknown) => { values[index] = value }]
  },
  useRef: (initial: unknown) => {
    const index = mock.index++
    return mock.values[index] ?? (mock.values[index] = { current: initial })
  },
  useEffect: (effect: () => void | (() => void)) => {
    const index = mock.index++
    if (!(index in mock.values)) mock.values[index] = { cleanup: effect() }
  },
}))

import { grainReceiveLink, PersonalGrainActions, ReceiveGrainPage, SendGrainPage } from './PersonalGrainActions'
import { renderToStaticMarkup } from 'react-dom/server'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'
import { GrainBurst } from '~/components/GrainBurst'
import { Copy } from 'lucide-react'
import { Route } from '~/routes/profile.$actor.index'
import { BADGE_CATALOG, DEFAULT_BADGE_ID, getBadge } from '~/features/badges/catalog'

const session = {
  token: 'rice-alice', user: { id: 'alice-id', handle: 'alice.example' },
  pds: { did: 'did:plc:alice', access_jwt: 'pds-alice' },
} as RiceSession
const recipient = { id: 'bob-id', did: 'did:plc:bob', handle: 'bob.example', nickname: 'Bob', avatar: null }
const receipt = { id: 'transfer-1', amount: 12, to: recipient }
const found = { exact: true, users: [recipient] }

function elements(node: ReactNode): Array<ReactElement<Record<string, unknown>>> {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [node, ...elements(node.props.children as ReactNode)]
}
function cleanup() {
  for (const value of mock.child) {
    if (value && typeof value === 'object' && 'cleanup' in value && typeof value.cleanup === 'function') value.cleanup()
  }
}
function render() {
  mock.values = mock.parent; mock.index = 0
  const form = elements(SendGrainPage({ nodeId: mock.nodeId, to: mock.to, card: mock.card })).find((node) => node.props.session)
  if (!form) return []
  const key = String(form.key)
  if (key !== mock.key) { cleanup(); mock.child = []; mock.key = key }
  mock.values = mock.child; mock.index = 0
  const props = form.props
  return elements((form.type as (value: typeof props) => ReactNode)(props))
}
const field = (label: string) => render().find((node) => node.props.label === label)?.props
const change = (label: string, value: string) => (field(label)!.onChange as (value: string) => void)(value)
const action = (label: string) => field(label)!.clickAction as () => Promise<void>
const confirmation = () => render().find((node) => node.props.title === '确认送稻米')
// 新版表单里的原生按钮 / 输入框（12-A §4）：按文字和类名找
const text = (node: ReactElement<Record<string, unknown>>) => typeof node.props.children === 'string' ? node.props.children : ''
const button = (label: string) => render().find((node) => node.type === 'button' && text(node) === label)
const send = () => render().find((node) => node.type === 'button' && /^送出/.test(text(node)))
const click = (node: ReactElement<Record<string, unknown>>) => (node.props.onClick as (event: unknown) => Promise<void>)({ currentTarget: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }) } })
const amountInput = () => render().find((node) => node.type === 'input' && node.props.placeholder === '或者自己填')!
const setAmount = (value: string) => (amountInput().props.onChange as (event: { target: { value: string } }) => void)({ target: { value } })
const quickChips = () => render().filter((node) => node.props.className === 'xj-chip xj-chip--amount')
const recipientCard = () => render().find((node) => node.props.className === 'xj-recipient xj-rise-in')
const recipientHandle = () => { const children = elements(recipientCard()?.props.children as ReactNode).find((node) => node.props.className === 'xj-recipient__handle')?.props.children; return Array.isArray(children) ? children.join('') : children }
const receiptCard = () => render().find((node) => node.props.className === 'xj-receipt xj-rise-in')
// 18 批 A：送稻米页的徽章选择（专属徽章单选 / 官方勋章多选）。
// 徽章选择器和回执徽章都是组件内部渲染的，SSR 断言时手动跑一遍拿到它们的元素。
function componentView(name: string) {
  const node = render().find((item) => typeof item.type === 'function' && (item.type as { name?: string }).name === name)
  return node ? elements((node.type as (props: Record<string, unknown>) => ReactNode)(node.props)) : []
}
const pickerViews = () => componentView('BadgePicker')
const badgePicks = () => pickerViews().filter((node) => node.type === 'button' && node.props.role === 'radio')
const officialPicks = () => pickerViews().filter((node) => node.props.className === 'xj-badge-pick xj-badge-pick--official')
const pickBadge = (id: string) => (badgePicks().find((node) => node.props['aria-label'] === getBadge(id).name)!.props.onClick as () => void)()
const pickOfficial = (index: number) => (officialPicks()[index].props.onClick as () => void)()
const receiptBadgeViews = () => componentView('ReceiptBadges')
const official = (n: number) => ({ id: `official-${n}`, name: `勋章${n}`, imageUrl: `/badges/official-${n}.jpg`, awardedAt: '2026-06-01T00:00:00Z' })
async function confirmRecipient(identifier = '@bob.example') {
  change('送给谁', identifier); setAmount('12'); change('留言', '谢谢')
  await (send()!.props.onClick as () => Promise<void>)()
}
const confirmSend = () => click(button('确认送出')!)

beforeEach(() => {
  mock.session = session; mock.stored = session
  mock.recipient.mockResolvedValue(found)
  mock.badges.mockResolvedValue([])
  mock.nodeId = undefined
  mock.navigate.mockImplementation(async ({ to }: { to: string }) => { mock.scanning = to.endsWith('/scan') })
  vi.stubGlobal('window', Object.assign(new EventTarget(), { location: { origin: 'https://community.example' }, scrollTo: vi.fn(), setTimeout: (fn: () => void) => { fn(); return 1 }, clearTimeout: () => undefined }))
})
afterEach(() => {
  cleanup(); mock.values = []; mock.parent = []; mock.child = []; mock.key = ''
  mock.scanning = false; mock.navigate.mockReset(); mock.recipient.mockReset(); mock.send.mockReset(); vi.unstubAllGlobals()
  mock.canGoBack = false; mock.back.mockReset(); mock.badges.mockReset()
  mock.to = undefined; mock.card = undefined
})

it.each(['@bob.example', '13800138000'])('checks %s after input and writes the resolved id once while pending', async (identifier) => {
  change('送给谁', identifier); setAmount('1.5')
  expect(send()?.props.disabled).toBe(true)
  expect(text(send()!)).toBe('送出')
  await (send()!.props.onClick as () => Promise<void>)()
  expect(mock.recipient).not.toHaveBeenCalled()
  ;(field('送给谁')!.onBlur as () => void)()
  expect(mock.recipient).toHaveBeenCalledWith({ data: { token: 'rice-alice', identifier } })
  await vi.waitFor(() => expect(recipientCard()).toBeDefined())
  expect(recipientHandle()).toBe('@bob.example')
  setAmount('12'); change('留言', '谢谢')
  expect(text(send()!)).toBe('送出 12 稻米')
  expect(quickChips().every((chip) => chip.props['aria-pressed'] === false)).toBe(true)
  await (send()!.props.onClick as () => Promise<void>)()
  expect(mock.recipient).toHaveBeenCalledTimes(1)
  expect(mock.send).not.toHaveBeenCalled()
  expect(confirmation()).toBeDefined()
  let finish!: (value: typeof receipt) => void
  mock.send.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  const pending = confirmSend()
  expect(mock.send).toHaveBeenCalledTimes(1)
  expect(mock.send).toHaveBeenCalledWith({ data: { token: 'rice-alice', to: 'bob-id', amount: 12, memo: '谢谢', clientRequestId: expect.any(String) } })
  expect(button('送出中…')?.props.disabled).toBe(true)
  const closeConfirmation = confirmation()!.props.onClose as () => void
  closeConfirmation()
  expect(confirmation()).toBeDefined()
  expect(button('返回修改')?.props.disabled).toBe(true)
  finish(receipt); await pending
  expect(confirmation()).toBeUndefined()
  const shown = elements(receiptCard()!.props.children as ReactNode)
  expect(Children.toArray(shown.find((node) => node.props.className === 'xj-receipt__to')!.props.children as ReactNode).filter((node) => typeof node === 'string')).toEqual(['已送给 ', 'Bob'])
  expect(shown.some((node) => node.type === GrainBurst)).toBe(true)
})

it.each(['返回修改', '关闭或 Escape'])('returns from confirmation through %s with the form editable and values retained', async (close) => {
  await confirmRecipient()
  expect(field('送给谁')).toBeUndefined()
  expect(send()).toBeUndefined()
  if (close === '返回修改') (button(close)!.props.onClick as () => void)()
  else (confirmation()!.props.onClose as () => void)()
  expect(confirmation()).toBeUndefined()
  // 识别过的收件人还显示成卡片；点「换一个」才退回输入框
  expect(recipientHandle()).toBe('@bob.example')
  ;(button('换一个')!.props.onClick as () => void)()
  expect(recipientCard()).toBeUndefined()
  expect(field('送给谁')?.isDisabled).toBe(false)
  expect(field('送给谁')?.value).toBe('@bob.example')
  expect(amountInput().props.value).toBe('12')
  expect(field('留言')?.value).toBe('谢谢')
  expect(send()?.props.disabled).toBe(false)
  expect(mock.send).not.toHaveBeenCalled()
})

it('reports an unknown phone after input and keeps the form editable', async () => {
  mock.recipient.mockRejectedValue(new Error('没找到这位伙伴，再核对一下账号。'))
  change('送给谁', '13800138000')
  ;(field('送给谁')!.onKeyDown as (event: unknown) => void)({ key: 'Enter', nativeEvent: { isComposing: true } })
  expect(mock.recipient).not.toHaveBeenCalled()
  ;(field('送给谁')!.onBlur as () => void)()
  await vi.waitFor(() => expect(render().find((node) => node.props.role === 'alert')?.props.children).toBe('没找到这位伙伴，再核对一下账号。'))
  ;(field('送给谁')!.onKeyDown as (event: unknown) => void)({ key: 'Enter', nativeEvent: { isComposing: false } })
  expect(mock.recipient).toHaveBeenCalledTimes(1)
  setAmount('12')
  await (send()!.props.onClick as () => Promise<void>)()
  expect(render().find((node) => node.props.role === 'alert')?.props.children).toBe('没找到这位伙伴，再核对一下账号。')
  expect(mock.send).not.toHaveBeenCalled()
  expect(button('确认送出')).toBeUndefined()
  expect(field('送给谁')?.isDisabled).toBe(false)
})

it('lists candidates for an inexact name and sends to the one picked', async () => {
  const carol = { id: 'carol-id', did: 'did:plc:carol', handle: 'carol.example', nickname: 'Bob 的朋友', avatar: null }
  mock.recipient.mockResolvedValueOnce({ exact: false, users: [recipient, carol] })
  change('送给谁', 'bob'); setAmount('12')
  await (send()!.props.onClick as () => Promise<void>)()
  expect(confirmation()).toBeUndefined()
  const options = () => render().filter((node) => node.props.role === 'option')
  expect(options()).toHaveLength(2)
  expect(elements(options()[1].props.children as ReactNode).some((node) => elements(node.props.detail as ReactNode).some((detail) => detail.props.children === 'did:plc:carol'))).toBe(true)
  ;(options()[1].props.onClick as () => void)()
  expect(options()).toHaveLength(0)
  expect(recipientHandle()).toBe('@carol.example')
  await (send()!.props.onClick as () => Promise<void>)()
  expect(mock.recipient).toHaveBeenCalledTimes(1)
  mock.send.mockResolvedValueOnce({ ...receipt, to: carol })
  await confirmSend()
  expect(mock.send).toHaveBeenCalledWith({ data: expect.objectContaining({ to: 'carol-id', amount: 12 }) })
})

it('reports no match when the search finds nobody', async () => {
  mock.recipient.mockResolvedValueOnce({ exact: false, users: [] })
  change('送给谁', '没有这个人')
  ;(field('送给谁')!.onBlur as () => void)()
  await vi.waitFor(() => expect(render().find((node) => node.props.role === 'alert')?.props.children).toBe('没找到这位伙伴，再核对一下账号。'))
})

it('节点发放页用同一套扫码，扫完留在节点发放页', async () => {
  mock.nodeId = '3mtluow7pbfr5'
  setAmount('12')
  ;(field('扫一扫')!.onClick as () => void)()
  expect(mock.navigate).toHaveBeenLastCalledWith({ to: '/nodes/$nodeId/grains/send/scan', params: { nodeId: '3mtluow7pbfr5' } })
  const scanner = render().find((node) => typeof node.props.onRead === 'function')!
  ;(scanner.props.onRead as (value: string) => void)('13800138000')
  expect(mock.navigate).toHaveBeenLastCalledWith({ to: '/nodes/$nodeId/grains/send', params: { nodeId: '3mtluow7pbfr5' } })
  expect(field('送给谁')?.value).toBe('13800138000')
  expect(amountInput().props.value).toBe('12')
  expect(mock.recipient).toHaveBeenCalledWith({ data: { token: 'rice-alice', identifier: '13800138000' } })
  await vi.waitFor(() => expect(recipientCard()).toBeDefined())
  await (send()!.props.onClick as () => Promise<void>)()
  mock.send.mockResolvedValueOnce(receipt)
  await confirmSend()
  expect(mock.send).toHaveBeenCalledWith({ data: expect.objectContaining({ to: 'bob-id', amount: 12, nodeId: '3mtluow7pbfr5' }) })
})

it('checks a scanned recipient once before sending', async () => {
  setAmount('12')
  ;(field('扫一扫')!.onClick as () => void)()
  const scanner = render().find((node) => typeof node.props.onRead === 'function')!
  ;(scanner.props.onRead as (value: string) => void)('13800138000')
  expect(mock.navigate).toHaveBeenLastCalledWith({ to: '/me/grains/send', search: {} })
  expect(field('送给谁')?.value).toBe('13800138000')
  expect(amountInput().props.value).toBe('12')
  expect(render().some((node) => typeof node.props.onRead === 'function')).toBe(false)
  expect(mock.recipient).toHaveBeenCalledWith({ data: { token: 'rice-alice', identifier: '13800138000' } })
  await vi.waitFor(() => expect(recipientCard()).toBeDefined())
  await (send()!.props.onClick as () => Promise<void>)()
  expect(mock.recipient).toHaveBeenCalledTimes(1)
  expect(confirmation()).toBeDefined()
  expect(mock.send).not.toHaveBeenCalled()
})

it('reuses a blur lookup when the user immediately presses next', async () => {
  let finish!: (value: typeof found) => void
  mock.recipient.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  change('送给谁', '13800138000'); setAmount('12')
  ;(field('送给谁')!.onBlur as () => void)()
  expect(send()?.props.disabled).toBe(false)
  const pending = (send()!.props.onClick as () => Promise<void>)()
  expect(mock.recipient).toHaveBeenCalledTimes(1)
  finish(found); await pending
  expect(confirmation()).toBeDefined()
})

it('ignores a recipient lookup after the identifier changes', async () => {
  let finish!: (value: typeof found) => void
  mock.recipient.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  change('送给谁', '13800138000')
  ;(field('送给谁')!.onBlur as () => void)()
  change('送给谁', '13900139000')
  finish(found); await Promise.resolve()
  expect(recipientCard()).toBeUndefined()
  expect(field('送给谁')?.value).toBe('13900139000')
})

it('ignores a recipient lookup after switching accounts', async () => {
  let finish!: (value: typeof found) => void
  mock.recipient.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  change('送给谁', '13800138000')
  ;(field('送给谁')!.onBlur as () => void)()
  mock.session = { ...session, token: 'rice-carol' }; mock.stored = mock.session
  render()
  finish(found); await Promise.resolve()
  expect(recipientCard()).toBeUndefined()
})

it('retries a failed send with the same request id, so it can only be debited once', async () => {
  await confirmRecipient()
  mock.send.mockRejectedValueOnce(new Error('Failed to fetch'))
  await confirmSend()
  // 网络失败不等于没送出:提示先查记录,再点确认仍用同一个标识
  expect(render().find((node) => node.props.role === 'alert')?.props.children).toBe('Failed to fetch 可能已经送出，改动前请先查看稻米记录。')
  await confirmSend()
  const ids = mock.send.mock.calls.map(([arg]) => arg.data.clientRequestId)
  expect(ids).toHaveLength(2)
  expect(ids[0]).toEqual(expect.any(String))
  expect(ids[1]).toBe(ids[0])
})

it('rejects transfers to self before any write', async () => {
  mock.recipient.mockResolvedValueOnce({ exact: true, users: [{ ...recipient, did: session.pds.did }] })
  await confirmRecipient()
  expect(render().find((node) => node.props.role === 'alert')?.props.children).toBe('不能送给自己。')
  expect(button('确认送出')).toBeUndefined()
  expect(mock.send).not.toHaveBeenCalled()
})

it('drops completed receipts on account change and ignores an old account response still pending', async () => {
  await confirmRecipient()
  mock.send.mockResolvedValueOnce(receipt)
  await confirmSend()
  expect(receiptCard()).toBeDefined()
  mock.session = { ...session, token: 'rice-carol', pds: { ...session.pds, did: 'did:plc:carol' } }; mock.stored = mock.session
  expect(receiptCard()).toBeUndefined()
  await confirmRecipient()
  let finish!: (value: typeof receipt) => void
  mock.send.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
  const pending = confirmSend()
  mock.session = session; mock.stored = session
  render()
  const changed = vi.fn(); window.addEventListener('rice-changed', changed)
  finish(receipt); await pending
  expect(receiptCard()).toBeUndefined()
  expect(field('送给谁')?.value).toBe('')
  expect(changed).not.toHaveBeenCalled()
})


// ---------- 12-A §4：快捷金额、?to= 收件人卡、回执按钮 ----------

it('送稻米页有页头标题；返回箭头由全局顶栏提供，页内不重复', () => {
  const head = () => elements(render().find((node) => node.props.className === 'xj-page-head')?.props.children as ReactNode)
  const title = () => { const h1 = head().find((node) => node.type === 'h1'); return h1 ? text(h1) : '' }
  expect(title()).toBe('送稻米')
  expect(head().some((node) => node.type === 'button')).toBe(false)
  // 页头在余额行（GrainBalance）之前
  const order = render()
  expect(order.findIndex((node) => node.props.className === 'xj-page-head')).toBeLessThan(order.findIndex((node) => node.props.token === 'rice-alice'))
  mock.nodeId = 'node-1'
  expect(title()).toBe('发放稻米')
})

it('留言是 3 行多行框', () => {
  const memo = render().find((node) => node.type === TextArea)
  expect(memo?.props).toMatchObject({ label: '留言', rows: 3 })
  expect(render().some((node) => node.type === TextInput && node.props.label === '留言')).toBe(false)
})

it('留言胶囊：空则直接填，非空追加在末尾，不覆盖已经写的内容', () => {
  expect(field('留言')?.value).toBe('')
  ;(button('TA 很靠谱，值得信任')!.props.onClick as () => void)()
  expect(field('留言')?.value).toBe('TA 很靠谱，值得信任')
  // 再点一个：接在末尾，用空格隔开
  ;(button('谢谢你帮了我')!.props.onClick as () => void)()
  expect(field('留言')?.value).toBe('TA 很靠谱，值得信任 谢谢你帮了我')
  // 手写过的内容同样只追加不覆盖
  change('留言', '摊位辛苦啦')
  ;(button('推荐给大家认识')!.props.onClick as () => void)()
  expect(field('留言')?.value).toBe('摊位辛苦啦 推荐给大家认识')
  // 清空后再点：又变回直接填
  change('留言', '   ')
  ;(button('谢谢你帮了我')!.props.onClick as () => void)()
  expect(field('留言')?.value).toBe('谢谢你帮了我')
})

it('fills the amount from a quick chip, keeps manual edits and re-selects the chip when the value matches', async () => {
  const pressed = () => quickChips().map((chip) => chip.props['aria-pressed'])
  expect(pressed()).toEqual([false, false, false, false])
  expect(text(send()!)).toBe('送出')
  ;(quickChips()[1]!.props.onClick as () => void)()
  expect(amountInput().props.value).toBe('20')
  expect(pressed()).toEqual([false, true, false, false])
  expect(text(send()!)).toBe('送出 20 稻米')
  setAmount('30')
  expect(pressed()).toEqual([false, false, false, false])
  expect(text(send()!)).toBe('送出 30 稻米')
  setAmount('50')
  expect(pressed()).toEqual([false, false, true, false])
  setAmount('1.5')
  expect(pressed()).toEqual([false, false, false, false])
  expect(text(send()!)).toBe('送出')
  expect(send()?.props.disabled).toBe(true)
  expect(render().some((node) => node.props.role === 'alert' && String(node.props.children).includes('稻米数量请输入'))).toBe(true)
})

it('shows the recipient card directly for ?to= once the lookup resolves', async () => {
  mock.to = 'bob.example'
  expect(recipientCard()).toBeUndefined()
  expect(render().find((node) => node.props.className === 'xj-recipient xj-recipient--looking')?.props.children).toBe('正在找这位伙伴…')
  expect(field('送给谁')).toBeUndefined()
  expect(mock.recipient).toHaveBeenCalledWith({ data: { token: 'rice-alice', identifier: 'bob.example' } })
  await vi.waitFor(() => expect(recipientCard()).toBeDefined())
  expect(recipientHandle()).toBe('@bob.example')
  expect(field('送给谁')).toBeUndefined()
  expect(render().find((node) => node.props.className === 'xj-recipient xj-recipient--looking')).toBeUndefined()
})

it('falls back to the input with an error when ?to= finds nobody', async () => {
  mock.to = 'sample-nobody'
  mock.recipient.mockRejectedValue(new Error('没找到这位伙伴，再核对一下账号。'))
  await vi.waitFor(() => expect(field('送给谁')).toBeDefined())
  expect(field('送给谁')?.value).toBe('sample-nobody')
  expect(render().find((node) => node.props.className === 'xj-recipient xj-recipient--looking')).toBeUndefined()
  expect(render().find((node) => node.props.role === 'alert')?.props.children).toBe('没找到这位伙伴，再核对一下账号。')
})

it('offers 回到谢谢卡 instead of the record link and 完成 when the send came from a thanks card', async () => {
  mock.card = 'card-1'
  await confirmRecipient()
  mock.send.mockResolvedValueOnce({ ...receipt, inserted_at: '2026-11-28T06:32:00Z' })
  await confirmSend()
  // A §5.6：回执「回到谢谢卡」是站内 Link，不是整页刷新的 <a href>
  const back = render().find((node) => node.type === Link)!
  expect(back.props.to).toBe('/thanks')
  expect(back.props.search).toEqual({ sent: 'card-1' })
  expect(back.props.children).toBe('回到谢谢卡')
  expect(button('完成')).toBeUndefined()
  expect(render().some((node) => node.props.to === '/me/grains')).toBe(false)
  expect(Children.toArray(elements(receiptCard()!.props.children as ReactNode).find((node) => node.props.className === 'xj-receipt__meta xj-rise-in')!.props.children as ReactNode).join('')).toBe('已记在 TA 的账上 · 11月28日 14:32')
  const copy = render().find((node) => node.props.className === 'xj-btn xj-btn--lg xj-btn--primary xj-btn--block xj-copy-btn')!
  expect(Children.toArray(copy.props.children as ReactNode).filter((node) => typeof node === 'string')).toEqual(['复制给 TA'])
  expect(elements(copy.props.children as ReactNode).some((node) => node.type === Copy)).toBe(true)
})

it('keeps 查看稻米记录 and 完成 on a plain send, and no 复制给 TA on a node grant', async () => {
  await confirmRecipient()
  mock.send.mockResolvedValueOnce(receipt)
  await confirmSend()
  expect(render().some((node) => node.props.to === '/thanks')).toBe(false)
  expect(render().some((node) => node.props.to === '/me/grains')).toBe(true)
  expect(button('完成')).toBeDefined()
  expect(text(button('完成')!)).toBe('完成')
  mock.card = undefined
})

it('节点发放的回执写「已发放给」，没有复制给 TA', async () => {
  mock.nodeId = '3mtluow7pbfr5'
  setAmount('12'); change('送给谁', '@bob.example')
  ;(field('送给谁')!.onBlur as () => void)()
  await vi.waitFor(() => expect(recipientCard()).toBeDefined())
  await (send()!.props.onClick as () => Promise<void>)()
  mock.send.mockResolvedValueOnce(receipt)
  await confirmSend()
  const to = elements(receiptCard()!.props.children as ReactNode).find((node) => node.props.className === 'xj-receipt__to')!
  expect(Children.toArray(to.props.children as ReactNode).filter((node) => typeof node === 'string')).toEqual(['已发放给 ', 'Bob'])
  expect(render().some((node) => node.props.className === 'xj-btn xj-btn--lg xj-btn--primary xj-btn--block xj-copy-btn')).toBe(false)
  expect(render().some((node) => node.props.to === '/nodes/$nodeId/grains')).toBe(true)
})

it('keeps the QR receive link send flag after Router parses the query and rejects unknown values', () => {
  const did = 'did:plc:bob'
  const url = new URL(grainReceiveLink('https://community.example', did))
  expect(url.pathname).toBe(`/profile/${encodeURIComponent(did)}`)
  const search = defaultParseSearch(url.search)
  expect(search).toEqual({ send: 1 })
  const validate = Route.options.validateSearch as (search: Record<string, unknown>) => { send?: '1' }
  expect(validate(search)).toEqual({ send: '1' })
  expect(validate({ send: '1' })).toEqual({ send: '1' })
  for (const send of [undefined, null, true, 0, '0', 'true', 'other']) expect(validate({ send })).toEqual({})
})

it('shows the receiver avatar, nickname and handle centered under the QR code', () => {
  mock.session = { ...session, user: { ...session.user, nickname: '爱丽丝', avatar: { url: '/a.png' } } } as RiceSession
  const html = renderToStaticMarkup(<ReceiveGrainPage />)
  const card = html.slice(html.indexOf('grain-receive-card'), html.indexOf('请对方扫描'))
  expect(card).toContain('收稻米码')
  expect(card).toContain('class="avatar avatar--normal"')
  expect(card).toContain('<strong>爱丽丝</strong>')
  expect(card).toContain('@alice.example')
})

// 节点管理员在「我的 - 节点稻米」上也要有这两个按钮,指向节点的收 / 发页面
it('节点稻米账户上给出发放和接收两个按钮', () => {
  mock.session = session
  const html = renderToStaticMarkup(<PersonalGrainActions nodeId="3mtluow7pbfr5" />)
  expect(html).toContain('发放稻米')
  expect(html).toContain('/nodes/3mtluow7pbfr5/grains/send')
  expect(html).toContain('/nodes/3mtluow7pbfr5/grains/receive')
})

it('个人稻米账户上还是送稻米和接收稻米', () => {
  mock.session = session
  const html = renderToStaticMarkup(<PersonalGrainActions />)
  expect(html).toContain('/me/grains/send')
  expect(html).toContain('/me/grains/receive')
  expect(html).not.toContain('发放稻米')
})

// ---------- 18 批 A：送稻米时选徽章 ----------

it('默认选中黑猫八爪鱼那枚专属徽章，列全部徽章', () => {
  expect(BADGE_CATALOG[0].id).toBe(DEFAULT_BADGE_ID)
  expect(badgePicks()).toHaveLength(BADGE_CATALOG.length)
  // 选择器里画的是动图（静图只留给记录图）
  expect(pickerViews().filter((node) => node.type === 'img').map((node) => node.props.src)).toEqual(BADGE_CATALOG.map((badge) => badge.anim))
  const selected = badgePicks().filter((node) => node.props['aria-checked'] === true)
  expect(selected).toHaveLength(1)
  expect(selected[0].props['aria-label']).toBe(getBadge(DEFAULT_BADGE_ID).name)
  // 没有已获得的官方勋章时整行不显示，不报错
  expect(pickerViews().some((node) => node.props.className === 'xj-badge-picker__official')).toBe(false)
})

it('点孙悟空版后，回执和记录图都换成孙悟空版', async () => {
  const wukong = getBadge('wukong')
  expect(wukong.still).toBe('/badges/wukong-badge.png')
  pickBadge('wukong')
  const selected = badgePicks().filter((node) => node.props['aria-checked'] === true)
  expect(selected).toHaveLength(1)
  expect(selected[0].props['aria-label']).toBe(wukong.name)

  await confirmRecipient()
  mock.send.mockResolvedValueOnce(receipt)
  await confirmSend()
  const views = receiptBadgeViews()
  const shown = views.find((node) => node.props.badgeId)
  expect(shown?.props.badgeId).toBe('wukong')
  expect(shown?.props.size).toBe(40)
  expect(views.some((node) => node.props.className === 'badge-dot')).toBe(false)
  // 保存图片的数据也带上选中的徽章
  const poster = render().find((node) => typeof node.type === 'function' && (node.type as { name?: string }).name === 'ReceiptPosterButton')
  expect((poster!.props.data as { badgeId?: string }).badgeId).toBe('wukong')
})

it('官方勋章默认附前 3 枚、最多 3 枚，回执只显示勾选的', async () => {
  mock.badges.mockResolvedValue([1, 2, 3, 4].map(official))
  render()
  await vi.waitFor(() => expect(officialPicks()).toHaveLength(4))
  expect(officialPicks().map((node) => node.props['aria-pressed'])).toEqual([true, true, true, false])
  // 已经 3 枚，第 4 枚点不了
  expect(officialPicks()[3].props.disabled).toBe(true)
  // 取消一枚，第 4 枚就能点，总数仍然最多 3
  pickOfficial(0)
  expect(officialPicks().map((node) => node.props['aria-pressed'])).toEqual([false, true, true, false])
  expect(officialPicks()[3].props.disabled).toBe(false)
  pickOfficial(3)
  expect(officialPicks().map((node) => node.props['aria-pressed'])).toEqual([false, true, true, true])
  expect(officialPicks()[0].props.disabled).toBe(true)

  await confirmRecipient()
  mock.send.mockResolvedValueOnce(receipt)
  await confirmSend()
  const dots = receiptBadgeViews().filter((node) => node.props.className === 'badge-dot')
  expect(dots.map((node) => node.props['aria-label'])).toEqual(['勋章2', '勋章3', '勋章4'])
})
