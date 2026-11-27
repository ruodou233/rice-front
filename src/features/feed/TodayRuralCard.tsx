import { Link } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'

import { BACKEND_BASE, requestJson, searchParams } from '~/lib/http'
import { appviewImageUrl } from '~/lib/pds'
import { object, text } from '~/lib/validation'

/** 卡片上的三样东西：当天最新一条日报、今天的感谢数、今天的感谢人头像（最多 3 个）。 */
export type TodaySummary = {
  daily: { uri: string; title: string } | null
  thanksToday: number
  thanksAvatars: { url?: string; name: string }[]
}

const DAILY_TAG = '乡建日报'
const THANKS_TAG = '谢谢'
const MAX_AVATARS = 3
const THANKS_SAMPLE = 20
const TITLE_MAX_CHARS = 24

type TaggedPost = {
  uri?: string
  record?: { text?: string; createdAt?: string }
  author?: { displayName?: string; handle?: string; avatar?: string }
}
type TaggedPage = { posts?: TaggedPost[]; hitsTotal?: number }

/** 日报标题取正文第一行，最多 24 个汉字，超出加「…」。 */
export function dailyTitle(value: string) {
  const line = value.split('\n').map((item) => item.trim()).find(Boolean) ?? ''
  const chars = Array.from(line)
  return chars.length > TITLE_MAX_CHARS ? `${chars.slice(0, TITLE_MAX_CHARS).join('')}…` : line
}

/** 今天这一页里真正的帖子；没有 uri / 正文、或 createdAt 早于今日 00:00 的都不算。 */
function todayPosts(page: TaggedPage, sinceMs: number) {
  return (page.posts ?? []).flatMap((post) => {
    const uri = post.uri
    const body = post.record?.text
    if (typeof uri !== 'string' || typeof body !== 'string') return []
    const created = Date.parse(post.record?.createdAt ?? '')
    if (!Number.isFinite(created) || created < sinceMs) return []
    return [{ uri, text: body, author: post.author }]
  })
}

/** 两个请求都空 → null，整张卡不渲染（03b §4 的「空」状态）。 */
export function summarizeToday(daily: TaggedPage, thanks: TaggedPage, sinceMs: number): TodaySummary | null {
  const dailyPosts = todayPosts(daily, sinceMs)
  const thanksPosts = todayPosts(thanks, sinceMs)
  // since 已经由接口过滤，hitsTotal 是今天 #谢谢 的总数；接口没给时才退回本页条数。
  const hits = thanks.hitsTotal
  const thanksToday = typeof hits === 'number' && Number.isFinite(hits) && hits >= thanksPosts.length ? hits : thanksPosts.length
  const first = dailyPosts[0]
  const summary: TodaySummary = {
    daily: first ? { uri: first.uri, title: dailyTitle(first.text) } : null,
    thanksToday,
    thanksAvatars: thanksPosts.slice(0, MAX_AVATARS).map((post) => ({
      ...(post.author?.avatar ? { url: post.author.avatar } : {}),
      name: post.author?.displayName || post.author?.handle?.split('.')[0] || '伙伴',
    })),
  }
  return summary.daily || summary.thanksToday > 0 ? summary : null
}

function fetchTagPage(tag: string, limit: number, since: string) {
  return requestJson<TaggedPage>(`${BACKEND_BASE}/bsky/xrpc/aerox.feed.listPosts?${searchParams({ tag, limit, since })}`)
}

/**
 * 浏览器只拿同源的 /bsky/img，其余 AppView 请求走服务端函数（见 README「构建与部署」）；
 * 所以这里不是浏览器直接打 xjdao.xyz，而是由服务端代取这两个公开接口。
 */
const getTodayPlaza = createServerFn({ method: 'GET' })
  .validator(object({ since: text(64, 1) }))
  .handler(async ({ data }) => {
    const sinceMs = Date.parse(data.since)
    const [daily, thanks] = await Promise.all([
      fetchTagPage(DAILY_TAG, 1, data.since),
      fetchTagPage(THANKS_TAG, THANKS_SAMPLE, data.since),
    ])
    const summary = summarizeToday(daily, thanks, Number.isFinite(sinceMs) ? sinceMs : 0)
    if (!summary) return null
    return {
      ...summary,
      thanksAvatars: summary.thanksAvatars.map((avatar) => (
        avatar.url ? { ...avatar, url: appviewImageUrl(avatar.url) } : avatar
      )),
    }
  })

const loadTodaySummary = (since: string) => getTodayPlaza({ data: { since } })

type CardState = { status: 'loading' | 'ready' | 'error'; summary: TodaySummary | null }

/** 浏览器本地时区的今天 00:00。 */
function startOfToday() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

const dateLabel = (date: Date) => `${date.getMonth() + 1}月${date.getDate()}日`

export default function TodayRuralCard({ load = loadTodaySummary }: { load?: (since: string) => Promise<TodaySummary | null> } = {}) {
  const [state, setState] = useState<CardState>({ status: 'loading', summary: null })

  useEffect(() => {
    // 「今天」按浏览器本地时区算；跨日不自动刷新，用户刷新页面才更新（03b §5）。
    let active = true
    load(startOfToday().toISOString())
      .then((summary) => { if (active) setState({ status: 'ready', summary }) })
      .catch((reason: unknown) => {
        if (!active) return
        // 出错不弹提示：首页不该出现错误块（03b §4），只留一条控制台记录。
        console.warn('今日乡建卡片加载失败', reason)
        setState({ status: 'error', summary: null })
      })
    return () => { active = false }
  }, [])

  if (state.status === 'loading') return <div className="content-card today-rural-card is-loading" aria-hidden="true" />

  const summary = state.summary
  if (!summary) return null
  const extraAvatars = summary.thanksToday - summary.thanksAvatars.length
  const dailyLabel = summary.daily ? dateLabel(startOfToday()) : '今天还没发'

  return (
    <Link
      className="content-card today-rural-card"
      to="/"
      search={{ tag: DAILY_TAG }}
      title={summary.daily ? `乡建日报：${summary.daily.title}` : '乡建日报今天还没发'}
    >
      <span className="today-rural-line today-rural-line--daily">
        <span aria-hidden="true">📮</span>
        <span className="today-rural-text">乡建日报 · {dailyLabel}</span>
        <ChevronRight className="today-rural-chevron" aria-hidden="true" />
      </span>
      <span className="today-rural-line">
        <span aria-hidden="true">🙏</span>
        <span className="today-rural-text">今天 {summary.thanksToday} 次感谢</span>
        {summary.thanksAvatars.length ? (
          <span className="today-rural-avatars">
            {summary.thanksAvatars.map((avatar, index) => (
              <span className="today-rural-avatar" key={`${avatar.name}-${index}`}>
                {avatar.url ? <img src={avatar.url} alt="" loading="lazy" /> : avatar.name.slice(0, 1)}
              </span>
            ))}
            {extraAvatars > 0 ? <span className="today-rural-avatar today-rural-avatar--more">+{extraAvatars}</span> : null}
          </span>
        ) : null}
      </span>
    </Link>
  )
}
