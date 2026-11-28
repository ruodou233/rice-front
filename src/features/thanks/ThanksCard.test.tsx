import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import { loadThanks } from '~/features/content/api'

vi.mock('@tanstack/react-router', async (original) => ({
  ...await original<typeof import('@tanstack/react-router')>(),
  Link: ({ to, search, children, ...rest }: { to: string; search?: Record<string, string | undefined>; children?: unknown }) => {
    const query = new URLSearchParams(Object.entries(search ?? {}).filter((pair): pair is [string, string] => !!pair[1])).toString()
    return <a href={`${to}${query ? `?${query}` : ''}`} {...rest as Record<string, unknown>}>{children as React.ReactNode}</a>
  },
}))

import { cardMode, SAMPLE_SEND_TOAST, sendSearch, ThanksCard } from './ThanksCard'
import { mergeThanks, type ThanksView } from './store'

const cards = loadThanks()
const view = (id: string, overrides: Record<string, unknown> = {}): ThanksView => ({ ...mergeThanks(cards, {}).find((card) => card.id === id)!, ...overrides })
const render = (card: ThanksView, extra: Partial<Parameters<typeof ThanksCard>[0]> = {}) => renderToStaticMarkup(<ThanksCard card={card} onConfirm={() => undefined} onRemove={() => undefined} onWho={() => undefined} {...extra} />)
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

it('renders a real pending card: grey bar, 确认 + 改一句, evidence toggle with group and time, no sample pill', () => {
  const html = render(view('c-ffa8a6ef'))
  expect(html).toContain('data-state="pending"')
  expect(html).not.toContain('xj-sample-tag')
  expect(text(html)).toContain('Qijin 帮了 Angie')
  expect(text(html)).toContain('说明组队规则，一队只能交一个项目')
  expect(text(html)).toContain('原话 3 句')
  expect(text(html)).toContain('第二届乡建黑客松参赛者群')
  expect(text(html)).toContain('天前')
  expect(html).toContain('确认，记下来')
  expect(html).toContain('改一句')
  expect(html).not.toContain('去送稻米')
  expect(html).not.toContain('xj-seal')
  expect(html).toContain('aria-label="删除这张谢谢卡"')
})

it('shows the 示例 pill on sample cards only, in every state', () => {
  expect(render(view('sample-thanks-pending'))).toContain('xj-sample-tag')
  expect(render(view('sample-thanks-confirmed'))).toContain('xj-sample-tag')
  expect(render(view('c-af6e3c25'))).not.toContain('xj-sample-tag')
  // 真实卡只有 state / sent 不同，也不该长出胶囊
  expect(render(view('c-af6e3c25', { state: 'confirmed' }))).not.toContain('xj-sample-tag')
})

it('turns the bar green and shows 去送稻米 once confirmed with a handle; sample cards keep the link but it is the same element', () => {
  const card = view('c-ffa8a6ef', { state: 'confirmed' })
  expect(cardMode(card)).toBe('confirmed')
  const html = render(card, { justConfirmed: true })
  expect(html).toContain('data-state="confirmed"')
  expect(html).toContain('data-just-confirmed')
  expect(html).toContain('xj-seal')
  expect(html).toContain('去送稻米')
  expect(html).toContain('只说谢谢')
  expect(html).not.toContain('确认，记下来')
  expect(html).not.toContain('改一句')
  expect(html).toContain(`href="/me/grains/send?to=qijin.web5.xjdao.xyz&amp;card=c-ffa8a6ef"`)
  expect(sendSearch(card)).toEqual({ to: 'qijin.web5.xjdao.xyz', card: 'c-ffa8a6ef' })
  expect(SAMPLE_SEND_TOAST).toBe('这是示例，不会真的转出')
})

it('asks 这是谁？ when the helper has no account, and shows 已送稻米 after the receipt page', () => {
  const who = view('c-6ee38cc5', { state: 'confirmed' })
  expect(cardMode(who)).toBe('who')
  const html = render(who)
  expect(html).toContain('这是谁？')
  expect(html).toContain('对上官网账号后才能送稻米')
  expect(html).not.toContain('去送稻米')
  const sent = view('c-ffa8a6ef', { state: 'confirmed', sent: true })
  expect(cardMode(sent)).toBe('sent')
  const sentHtml = render(sent, { arrived: true })
  expect(sentHtml).toContain('data-state="sent"')
  expect(sentHtml).toContain('xj-arrive')
  expect(sentHtml).toContain('已送稻米')
  expect(sentHtml).toContain('再送一些')
  expect(sentHtml).toContain('只说谢谢')
  expect(sentHtml).not.toContain('xj-btn--grain"')
})
