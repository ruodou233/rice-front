import { createServerFn } from '@tanstack/react-start'

import { object, text } from '~/lib/validation'

import coopJson from '~/content/coop.json'
import daily1025 from '~/content/daily/2026-10-31.json'
import daily1127 from '~/content/daily/2026-11-27.json'
import helpJson from '~/content/help.json'
import thanksJson from '~/content/thanks.json'
import vendorsJson from '~/content/vendors.json'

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

export type Vendor = { name: string; handle: string; item: string; price: number; spot: string; note: string; active: boolean; sample: boolean }

// JSON 导入的字面量会被放宽成 string，这里按上面声明的类型收窄
const dailyFiles: Record<string, Daily> = { '2026-10-31': daily1025 as Daily, '2026-11-27': daily1127 as Daily }
const thanksCards = thanksJson.cards as ThanksCard[]
const helpItems = helpJson.items as HelpItem[]
const coopEvents = coopJson.events as CoopEvent[]
const vendors = vendorsJson.vendors as Vendor[]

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
