/**
 * 14 批 3a：日报「保存图片」长图。canvas 逻辑与 React 分开，3b 在这里加各节点段落和预览层。
 * 版式见策划案《14-日报长图与布置摊位》§4.2，断行见 §4.3，取数见 §5.1。
 *
 * 两遍画法：高度要先知道才能建 canvas。paintPoster(draw=false) 在 1080×1 的草稿画布上只量字、累加 y；
 * 拿到总高后建正式画布，paintPoster(draw=true) 用同一套代码真画，量和画不会对不上。
 */

import type { Daily } from '~/features/content/api'
import { canvasToBlob, download, loadImage, svgDataUrl } from '../grains/qr-export'
import { parseDailyDate } from './format'

export const POSTER_WIDTH = 1080
const MARGIN = 72
const CONTENT = POSTER_WIDTH - MARGIN * 2 // 936
const PAD = 48
const RADIUS = 36

/** §4.2 颜色（canvas 里写死十六进制，不读 CSS 变量）。 */
const COLORS = {
  bg: '#F5F3EC',
  card: '#FFFEFA',
  tint: '#EEF3DF',
  text: '#173D2F',
  sub: '#52675E',
  weak: '#63776B',
  accent: '#1F5B43',
  line: '#E2E2DA',
  lineStrong: '#CFD5CC',
  gold: '#B87D2B',
} as const

const FONT = '-apple-system, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Source Han Sans SC", system-ui, sans-serif'

export const POSTER_FAIL = '长图没生成出来，再点一次试试'

/** 二维码目标：3a 先指正式站首页（/daily/<日期> 正式站还没部署，扫码会 404）。赛后部署日报页后改成带日期的那一期。 */
export function posterQrUrl(): string {
  return 'https://xjdao.xyz/'
}

/** 下载文件名：乡建日报-2026-11-27.png */
export function posterFileName(date: string): string {
  const safe = date.trim().replace(/[\\/:*?"<>|]/g, '-')
  return `乡建日报-${safe || 'daily'}.png`
}

// ---------- §4.3 中文断行 ----------

/** 不能落在行首的标点 */
const NO_START = '，。、；：？！）」』》”’,.;:?!)'
/** 不能留在行尾的标点 */
const NO_END = '（「『《“‘('

export type Measure = (text: string) => number

/**
 * 按宽度断行：切块 → 贪心放。中文每字一块，连续英文/数字/符号合成一块（4000、6:30、xjdao.xyz 不断开）。
 * 标点不落行首（悬挂），左括号不留在行尾（挪到下一行）；比整行还长的单块退回按字符切。
 */
export function wrapText(text: string, maxWidth: number, measure: Measure): string[] {
  const tokens = text.match(/[A-Za-z0-9@#._\-\/:%]+|\s+|./gu) ?? []
  const lines: string[] = []
  let line = ''
  for (const token of tokens) {
    if (measure(line + token) <= maxWidth || (line !== '' && NO_START.includes(token))) {
      line += token
      continue
    }
    if (line === '' && measure(token) > maxWidth) {
      for (const ch of Array.from(token)) {
        if (line !== '' && measure(line + ch) > maxWidth) { lines.push(line); line = '' }
        line += ch
      }
      continue
    }
    let carry = ''
    const last = Array.from(line).at(-1) ?? ''
    if (NO_END.includes(last)) { carry = last; line = line.slice(0, -last.length) }
    if (line !== '') lines.push(line)
    line = carry + token.replace(/^\s+/, '')
  }
  if (line.trim() !== '') lines.push(line)
  return lines
}

/** 只留前 max 行；被截时最后一行从末尾删字，直到「行 + …」放得下。 */
export function clampLines(lines: string[], max: number, maxWidth: number, measure: Measure): string[] {
  if (lines.length <= max) return lines
  const kept = lines.slice(0, max)
  let tail = kept[max - 1] ?? ''
  while (tail !== '' && measure(tail + '…') > maxWidth) tail = Array.from(tail).slice(0, -1).join('')
  kept[max - 1] = `${tail}…`
  return kept
}

// ---------- 画字小工具 ----------

function setFont(ctx: CanvasRenderingContext2D, weight: number, size: number, spacing = '0px') {
  ctx.font = `${weight} ${size}px ${FONT}`
  ctx.letterSpacing = spacing
}

function measureWith(ctx: CanvasRenderingContext2D): Measure {
  return (text) => ctx.measureText(text).width
}

/** roundRect 不可用时用 arcTo 手写四个角（Safari 16 以下）。 */
function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') { ctx.roundRect(x, y, w, h, r); return }
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** 要画的日报字段（3a 只用这些，3b 会再加 segments）。 */
type PosterDay = Pick<Daily, 'nodes' | 'date' | 'empty' | 'empty_text' | 'ledger' | 'overview'>

// ---------- ① 报头 ② 双线 ③ 日期 ④ 细线 ----------

function paintMasthead(ctx: CanvasRenderingContext2D, top: number, draw: boolean, day: PosterDay): number {
  let y = top
  setFont(ctx, 650, 40)
  if (draw) {
    ctx.fillStyle = COLORS.accent
    ctx.fillText(`乡建日报 · ${day.nodes} 个节点`, MARGIN, y)
  }
  y += 48 + 24

  if (draw) {
    ctx.fillStyle = COLORS.text
    ctx.fillRect(MARGIN, y, CONTENT, 5)
    ctx.fillRect(MARGIN, y + 12, CONTENT, 2)
  }
  y += 14 + 36

  // 日数 150/720，右侧上行「11月 · 星期五」、下行年份
  const parsed = parseDailyDate(day.date)
  const dateDay = parsed ? String(parsed.day) : day.date
  setFont(ctx, 720, 150, '-3px')
  const dayWidth = measureWith(ctx)(dateDay)
  if (draw) {
    ctx.fillStyle = COLORS.text
    ctx.fillText(dateDay, MARGIN, y)
  }
  const metaX = MARGIN + dayWidth + 36
  setFont(ctx, 600, 48)
  if (draw && parsed) {
    ctx.fillStyle = COLORS.text
    ctx.fillText(`${parsed.month}月 · ${parsed.weekday}`, metaX, y + 22)
  }
  setFont(ctx, 400, 40)
  if (draw && parsed) {
    ctx.fillStyle = COLORS.weak
    ctx.fillText(String(parsed.year), metaX, y + 80)
  }
  y += 150 + 36

  if (draw) {
    ctx.fillStyle = COLORS.line
    ctx.fillRect(MARGIN, y, CONTENT, 2)
  }
  return y + 2
}

/** 星期几用日报页同一个工具算，避免两边写两套。 */
// ---------- ⑤ 账目四栏 ----------

function paintLedger(ctx: CanvasRenderingContext2D, top: number, draw: boolean, day: PosterDay): number {
  if (day.empty) {
    setFont(ctx, 600, 46)
    if (draw) {
      ctx.fillStyle = COLORS.sub
      ctx.fillText(day.empty_text ?? '今天没有新动态', MARGIN, top + 36)
    }
    return top + 36 + 56
  }
  const cells = day.ledger ?? []
  if (!cells.length) return top
  const col = CONTENT / cells.length
  const laneTop = top
  cells.forEach((cell, index) => {
    const centerX = MARGIN + col * index + col / 2
    const valueText = String(cell.value)
    const ofText = cell.of ? `/${cell.of}` : ''
    setFont(ctx, 720, 64)
    const valueWidth = measureWith(ctx)(valueText)
    setFont(ctx, 400, 40)
    const ofWidth = ofText ? measureWith(ctx)(ofText) : 0
    if (!draw) return
    const startX = centerX - (valueWidth + ofWidth) / 2
    ctx.textAlign = 'left'
    setFont(ctx, 720, 64)
    ctx.fillStyle = COLORS.text
    ctx.fillText(valueText, startX, laneTop + 26)
    if (ofText) {
      setFont(ctx, 400, 40)
      ctx.fillStyle = COLORS.weak
      ctx.fillText(ofText, startX + valueWidth, laneTop + 55)
    }
    setFont(ctx, 400, 38)
    ctx.textAlign = 'center'
    ctx.fillStyle = COLORS.weak
    ctx.fillText(cell.label, centerX, laneTop + 112)
    ctx.textAlign = 'left'
    if (index > 0) {
      ctx.fillStyle = COLORS.line
      ctx.fillRect(MARGIN + col * index - 1, laneTop, 2, 168)
    }
  })
  return laneTop + 168
}

// ---------- ⑥ 总览（强调区） ----------

type BodyLine = { text: string; indent: number; bullet: boolean }

function paintOverview(ctx: CanvasRenderingContext2D, top: number, draw: boolean, day: PosterDay): number {
  const innerX = MARGIN + PAD
  const innerWidth = CONTENT - PAD * 2
  const lineHeight = 80
  const measure = measureWith(ctx)
  const lines: BodyLine[] = []

  setFont(ctx, 400, 46)
  for (const text of wrapText(day.overview.intro ?? '', innerWidth, measure)) lines.push({ text, indent: 0, bullet: false })
  for (const item of day.overview.list ?? []) {
    wrapText(item, innerWidth - 46, measure).forEach((text, index) => lines.push({ text, indent: 46, bullet: index === 0 }))
  }
  for (const text of wrapText(day.overview.outro ?? '', innerWidth, measure)) lines.push({ text, indent: 0, bullet: false })

  const cardHeight = PAD + 48 + 16 + lines.length * lineHeight + PAD
  if (draw) {
    ctx.fillStyle = COLORS.tint
    roundRectPath(ctx, MARGIN, top, CONTENT, cardHeight, RADIUS)
    ctx.fill()
    setFont(ctx, 650, 40)
    ctx.fillStyle = COLORS.accent
    ctx.fillText('总览', innerX, top + PAD)
    setFont(ctx, 400, 46)
    ctx.fillStyle = COLORS.text
    let y = top + PAD + 48 + 16
    for (const line of lines) {
      ctx.fillText(line.text, innerX + line.indent, y)
      if (line.bullet) {
        ctx.fillStyle = COLORS.accent
        ctx.fillRect(innerX + 10, y + 34, 12, 12)
        ctx.fillStyle = COLORS.text
      }
      y += lineHeight
    }
  }
  return top + cardHeight
}

// ---------- ⑧ 引流区：二维码 + 一句话 ----------

const FOOTER_LINES = ['扫码打开乡建 DAO，', '看各地节点今天的事']

function paintFooter(ctx: CanvasRenderingContext2D, top: number, draw: boolean, qr: HTMLImageElement | null): number {
  const box = 336
  const innerTop = top + 64 + 2 + 64
  const textX = MARGIN + box + 48
  const textWidth = CONTENT - box - 48

  setFont(ctx, 720, 50)
  const measure = measureWith(ctx)
  const lines = clampLines(FOOTER_LINES.flatMap((text) => wrapText(text, textWidth, measure)), 4, textWidth, measure)

  if (draw) {
    ctx.fillStyle = COLORS.tint
    ctx.fillRect(0, top + 64, POSTER_WIDTH, 2 + 64 + box + 64)
    ctx.fillStyle = COLORS.accent
    ctx.fillRect(0, top + 64, POSTER_WIDTH, 2)
    ctx.fillStyle = '#FFFFFF'
    roundRectPath(ctx, MARGIN, innerTop, box, box, 24)
    ctx.fill()
    if (qr) ctx.drawImage(qr, MARGIN + 24, innerTop + 24, 288, 288)
    setFont(ctx, 720, 50)
    ctx.fillStyle = COLORS.text
    let y = innerTop + 20
    for (const line of lines) {
      ctx.fillText(line, textX, y)
      y += 72
    }
  }
  return top + 64 + 2 + 64 + box + 64
}

// ---------- 整张图 ----------

/**
 * 画（或只量）整张长图，返回总高。同一个函数跑两遍：draw=false 只量字，draw=true 真画。
 * 目前只有报头 / 总览 / 引流区三段（3a）；3b 在总览和引流区之间插各节点段落卡。
 */
export function paintPoster(ctx: CanvasRenderingContext2D, day: PosterDay, qr: HTMLImageElement | null, draw: boolean): number {
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  let y = 88
  y = paintMasthead(ctx, y, draw, day)
  y = paintLedger(ctx, y, draw, day)
  y = paintOverview(ctx, y + 40, draw, day)
  y = paintFooter(ctx, y, draw, qr)
  return y
}

/** 生成 PNG（只用内存里的 canvas，不落 localStorage）。二维码由调用方从页面里取 <svg>。 */
export async function renderPosterPng(day: Daily, qrSvg: Element): Promise<Blob> {
  const qr = await loadImage(svgDataUrl(qrSvg), false)
  const draft = document.createElement('canvas')
  draft.width = POSTER_WIDTH
  draft.height = 1
  const measureCtx = draft.getContext('2d')
  if (!measureCtx) throw new Error('浏览器不支持画布')
  const height = Math.ceil(paintPoster(measureCtx, day, qr, false))

  const canvas = document.createElement('canvas')
  canvas.width = POSTER_WIDTH
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器不支持画布')
  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, POSTER_WIDTH, height)
  paintPoster(ctx, day, qr, true)
  return canvasToBlob(canvas)
}

/** 生成并下载（3a 不做预览层）。失败往上抛，由按钮弹 toast。 */
export async function savePoster(day: Daily, qrSvg: Element): Promise<void> {
  download(await renderPosterPng(day, qrSvg), posterFileName(day.date))
}
