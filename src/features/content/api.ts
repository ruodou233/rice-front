import { createServerFn } from '@tanstack/react-start'

import { object, text } from '~/lib/validation'

import coopJson from '~/content/coop.json'
import daily1025 from '~/content/daily/2026-10-31.json'
import daily1127 from '~/content/daily/2026-11-27.json'
import helpJson from '~/content/help.json'
import thanksJson from '~/content/thanks.json'
import tipsJson from '~/content/tips.json'
import toolsJson from '~/content/tools.json'
import vendorsJson from '~/content/vendors.json'
import relayJson from '~/content/relay.json'
import { publicAttachmentUrl } from '~/lib/attachments'
import { backend } from '~/lib/http'
import { relayStats } from '~/features/relay/relay'
import type { Relay } from '~/features/relay/relay'

export type { Relay } from '~/features/relay/relay'

// 只读 JSON，打包进服务端产物（12 号方案 §5.1）。新增一天的日报：把文件放进 src/content/daily/ 并在 dailyFiles 加一行。

export type DailyRef = {
  type: 'event' | 'task' | 'thanks' | 'post'
  id: string
  amount?: number
  per?: string
  meta: string[]
  closed?: '已取消' | '已结束'
  from?: string
  to?: string
  author?: string
  sample?: boolean
}
export type DailySegment = { node: { id?: string; name: string }; items: { text: string; ref?: DailyRef }[]; chats: string[] }
export type DailyRefLink = { id: string; title: string; segment: string }
export type Daily = {
  date: string
  empty: boolean
  nodes: number
  empty_text?: string
  headline?: string
  stats?: { active_nodes: number; total: number }
  counts: { segments: number; items: number }
  ledger?: { label: string; value: number; of?: number }[]
  overview: { intro: string; list?: string[]; outro?: string }
  share_text: string
  segments: DailySegment[]
  refs: { events: DailyRefLink[]; tasks: DailyRefLink[]; thanks: DailyRefLink[] }
}

export type ThanksCard = {
  id: string
  sample: boolean
  group: string
  from: string
  to: string
  helper_handle: string | null
  action: string
  evidence: string[]
  impact: string | null
  state: 'pending' | 'confirmed'
  sent: boolean
}

export type HelpDraft = { title: string; description: string; requirement: string; capacity: number; rewardAmount: number; deadline: string; contact: string }
export type HelpItem = {
  id: string
  sample: boolean
  group: string
  speaker: string
  handle: string
  at: string
  ask: string
  evidence: string[]
  draft: HelpDraft
  state: 'open'
}

export type CoopPledge = { name: string; handle: string; amount: number; state: 'confirmed' | 'pending' | 'to_send' }
export type CoopEvent = {
  id: string
  sample: boolean
  title: string
  when: string
  where: string
  description: string
  target: number
  host: { name: string; handle: string }
  payee: { name: string; handle: string }
  pledges: CoopPledge[]
  uses: { item: string; amount: number }[]
}

export type Vendor = { name: string; handle: string; item: string; price: number; spot: string; note: string; active: boolean; sample: boolean; url?: string }

// 百事通经验卡（13 批 3 §5.1）：真实卡 node/author 用节点真实 id/handle；示例卡 node.id 为 null 时详情页不显示联系方式。
export type TipNode = { id: string | null; name: string }
export type TipAuthor = { name: string; handle: string }
export type TipSource = { kind: string; label: string; url?: string }
export type Tip = {
  id: string
  sample: boolean
  question: string
  category: string
  tags: string[]
  steps: string[]
  fit: string
  node: TipNode
  author: TipAuthor
  source?: TipSource | null
  useful: number
  created_at: string
  transcript?: string[]
  link?: string
}

// 工具箱（13 批 3 §5.2/§5.8）：apps 由 /api/apps 与 tools.json 手工应用合并；works 只有 5 个真实作品。
export type ToolApp = { id: string; name: string; desc: string; url: string; logo: string | null; from: 'api' | 'manual' }
export type ToolWorkLink = { label: string; url: string }
export type ToolWork = {
  id: string
  name: string
  desc: string
  by: string
  edition: string
  mine: boolean
  cover: string | null
  links: ToolWorkLink[]
  report: string | null
  sample: boolean
}
export type Toolbox = { apps: ToolApp[]; works: ToolWork[] }

// JSON 导入的字面量会被放宽成 string，这里按上面声明的类型收窄
const dailyFiles: Record<string, Daily> = { '2026-10-31': daily1025 as Daily, '2026-11-27': daily1127 as Daily }
const thanksCards = thanksJson.cards as ThanksCard[]
const helpItems = helpJson.items as HelpItem[]
const coopEvents = coopJson.events as CoopEvent[]
const vendors = vendorsJson.vendors as Vendor[]
const tips = tipsJson.tips as Tip[]
const toolsApps = toolsJson.apps as { id: string; name: string; desc: string; url: string }[]
const toolsWorks = toolsJson.works as ToolWork[]
const relays = relayJson.relays as Relay[]

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function loadDailyDates(): string[] {
  return Object.keys(dailyFiles).sort().reverse()
}

export function loadDaily(date: string): Daily | null {
  return DATE_RE.test(date) ? dailyFiles[date] ?? null : null
}

export function loadThanks(): ThanksCard[] {
  return thanksCards
}

export function loadHelp(): HelpItem[] {
  return helpItems
}

export function loadCoop(): CoopEvent[] {
  return coopEvents
}

export function loadCoopEvent(id: string): CoopEvent | null {
  return coopEvents.find((event) => event.id === id) ?? null
}

export function loadVendors(): Vendor[] {
  return vendors
}

export function loadTips(): Tip[] {
  return tips
}

export function loadTip(id: string): Tip | null {
  return tips.find((tip) => tip.id === id) ?? null
}

export function loadRelays(): Relay[] {
  return relays
}

export function loadRelay(id: string): Relay | null {
  return relays.find((relay) => relay.id === id) ?? null
}

/** tools.json 手工应用（不带 logo，来源 manual）+ 真实作品，给入口卡首帧同步用。 */
export function loadToolboxJson(): Toolbox {
  return {
    apps: toolsApps.map((app) => ({ ...app, logo: null, from: 'manual' as const })),
    works: toolsWorks,
  }
}

export const listDailyDates = createServerFn({ method: 'POST' }).handler(() => loadDailyDates())

export const getDaily = createServerFn({ method: 'POST' })
  .validator(object({ date: text(10, 1) }))
  .handler(({ data }) => loadDaily(data.date))

export const getThanks = createServerFn({ method: 'POST' }).handler(() => loadThanks())

export const getHelp = createServerFn({ method: 'POST' }).handler(() => loadHelp())

export const listCoop = createServerFn({ method: 'POST' }).handler(() => loadCoop())

export const getCoop = createServerFn({ method: 'POST' })
  .validator(object({ id: text(64, 1) }))
  .handler(({ data }) => loadCoopEvent(data.id))

export const getVendors = createServerFn({ method: 'POST' }).handler(() => loadVendors())

export const getTips = createServerFn({ method: 'POST' }).handler(() => loadTips())

export const getTip = createServerFn({ method: 'POST' })
  .validator(object({ id: text(64, 1) }))
  .handler(({ data }) => loadTip(data.id))

/** 按最后一棒日期倒序（13 批 5 §4.2：列表只按时间排）。 */
export const listRelays = createServerFn({ method: 'POST' }).handler(() =>
  [...loadRelays()].sort((a, b) => relayStats(b).lastAt.localeCompare(relayStats(a).lastAt)))

export const getRelay = createServerFn({ method: 'POST' })
  .validator(object({ id: text(64, 1) }))
  .handler(({ data }) => loadRelay(data.id))

type ApiApp = { id: string; name: string; position?: number | null; description?: string | null; url: string; logo: { url: string } | null }

/** 工具箱（13 批 3 §6）：并行取 /api/apps（失败返回空数组，不抛）+ tools.json 手工应用，合并成 { apps, works }。 */
export const getToolbox = createServerFn({ method: 'POST' }).handler(async (): Promise<Toolbox> => {
  const [result] = await Promise.allSettled([backend<{ data: ApiApp[] }>('/api/apps')])
  const apiApps: ToolApp[] = result.status === 'fulfilled'
    ? [...result.value.data]
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((app) => ({
          id: app.id,
          name: app.name,
          desc: app.description ?? '',
          url: app.url,
          logo: app.logo?.url ? publicAttachmentUrl(app.logo.url) : null,
          from: 'api' as const,
        }))
    : []
  return { apps: [...apiApps, ...loadToolboxJson().apps], works: toolsWorks }
})
