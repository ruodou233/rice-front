import { Link } from '@tanstack/react-router'
import { ChevronRight, HandHelping, HeartHandshake, Newspaper, Wheat } from 'lucide-react'

import { loadDaily, loadDailyDates, loadHelp, type Daily } from '~/features/content/api'
import { latestDailyDate, stampLabel, todayLabel } from '~/features/daily/format'
import { useThanksCount } from '~/features/thanks/store'

// 12 §4.2 ①、B §1：首页「今日乡建」一大三小。日报通栏（左日期印、右头条）+ 三小格（谢谢卡 / 求助 / 能换什么）。
// 数据是打包进来的 JSON：日报、求助同步读；谢谢卡数走 store（JSON + 本机新建 − 本机删除）；「能换什么」的数在批 3。
// 批 3 接入时：从兑换页同一个服务端函数取 countExchangeItems() 传进来或在这里调用，拿不到时仍显示「去看看」。

const EXCHANGE_COUNT: number | null = null

export type TodayCell = { key: 'thanks' | 'help' | 'exchange'; label: string; unit: string; count: number | null; zero: string }
export type TodayDaily = { date: string; stamp: { day: string; label: string }; meta: string; headline: string | null }

/** 最新一期（B §1.4）：日期最大且不是空日报；全是空的取日期最大的一份。 */
export function latestTodayDaily(dates: string[] = loadDailyDates()): Daily | null {
  const days = dates.flatMap((date) => { const day = loadDaily(date); return day ? [day] : [] })
  const latest = latestDailyDate(days)
  return latest ? loadDaily(latest) : null
}

/** 日报格的三行文字：日期印、第二行计数、头条。 */
export function dailySummary(day: Daily): TodayDaily {
  const dayNumber = Number(day.date.slice(8, 10))
  const meta = day.empty
    ? '这天没有新动态'
    : day.stats
      ? `${day.stats.active_nodes > 0 ? `${day.stats.active_nodes} 个节点有动态` : '群里有动态'} · ${day.stats.total} 条`
      : `${day.counts.segments} 个节点有动态 · ${day.counts.items} 条`
  return {
    date: day.date,
    stamp: { day: String(dayNumber), label: stampLabel(day.date) },
    meta,
    headline: day.empty ? null : (day.headline ?? null),
  }
}

/** 三小格的数：有数就显示「数字 + 单位」；0 显示各自的空话（谢谢卡「还没有」、求助「都帮完了」）；拿不到显示「去看看」。 */
export function todayCells(thanksCount: number | null, helpCount: number | null, exchangeCount: number | null = EXCHANGE_COUNT): TodayCell[] {
  return [
    { key: 'thanks', label: '谢谢卡', unit: '张', count: thanksCount, zero: '还没有' },
    { key: 'help', label: '求助', unit: '条', count: helpCount, zero: '都帮完了' },
    { key: 'exchange', label: '能换什么', unit: '样', count: exchangeCount, zero: '去看看' },
  ]
}

function CellText({ cell }: { cell: TodayCell }) {
  if (cell.count === null) return <span className="xj-today-fallback">去看看</span>
  if (cell.count === 0) return <span className="xj-today-fallback is-zero">{cell.zero}</span>
  return <span className="xj-today-num">{cell.count}<span className="xj-today-unit">{cell.unit}</span></span>
}

const CELL_ICONS = { thanks: HeartHandshake, help: HandHelping, exchange: Wheat } as const

export default function TodayRuralCard() {
  const thanksCount = useThanksCount()
  const day = latestTodayDaily()
  const helpCount = loadHelp().length
  const cells = todayCells(thanksCount, helpCount)
  const summary = day ? dailySummary(day) : null

  return <section className="xj-today xj-rise-in" aria-labelledby="today-title">
    <div className="xj-today-head">
      <h2 className="xj-today-title" id="today-title">今日乡建</h2>
      <span className="xj-today-date">{todayLabel()}</span>
    </div>
    <div className="xj-today-grid">
      {summary ? (
        <Link className="xj-today-cell xj-today-daily" to="/daily/$date" params={{ date: summary.date }}
          aria-label={`乡建日报，${summary.stamp.label.split(' ')[0]}${summary.stamp.day}日，${summary.meta}${summary.headline ? `，${summary.headline}` : ''}`}>
          <span className="xj-today-stamp" aria-hidden="true"><b>{summary.stamp.day}</b><small>{summary.stamp.label}</small></span>
          <span className="xj-today-daily-body">
            <span className="xj-today-name"><Newspaper strokeWidth={1.75} aria-hidden="true" />乡建日报</span>
            <span className="xj-today-daily-meta">{summary.meta}</span>
            {summary.headline ? <span className="xj-today-headline">{summary.headline}</span> : null}
          </span>
          <ChevronRight className="xj-today-chevron" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : (
        // 一份日报都没有：日报格仍在，写「去看看」，保证四格位置固定
        <span className="xj-today-cell xj-today-daily" aria-disabled="true">
          <span className="xj-today-stamp" aria-hidden="true"><b>—</b><small>日报</small></span>
          <span className="xj-today-daily-body">
            <span className="xj-today-name"><Newspaper strokeWidth={1.75} aria-hidden="true" />乡建日报</span>
            <span className="xj-today-daily-meta xj-today-fallback">去看看</span>
          </span>
        </span>
      )}
      {cells.map((cell) => {
        const Icon = CELL_ICONS[cell.key]
        const ariaLabel = cell.count === null || cell.count === 0 ? `${cell.label}，${cell.count === null ? '去看看' : cell.zero}` : `${cell.label} ${cell.count} ${cell.unit}`
        const className = `xj-today-cell${cell.key === 'exchange' ? ' xj-today-cell--grain' : ''}`
        const body = <><Icon strokeWidth={1.75} aria-hidden="true" /><span className="xj-today-name">{cell.label}</span><CellText cell={cell} /></>
        if (cell.key === 'thanks') return <Link key={cell.key} className={className} to="/thanks" aria-label={ariaLabel}>{body}</Link>
        // 批 3 建好 /tasks?tab=help（search 参数）后换成 <Link>；/alliance/exchange 路由批 3 才有，先 <a>
        return <a key={cell.key} className={className} href={cell.key === 'help' ? '/tasks?tab=help' : '/alliance/exchange'} aria-label={ariaLabel}>{body}</a>
      })}
    </div>
  </section>
}
