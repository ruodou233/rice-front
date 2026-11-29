import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

// 真实 Sheet 用 createPortal（服务端渲染不支持），这里换成一个平铺的容器，只看内容。
vi.mock('../thanks/ThanksSheets', () => ({
  Sheet: ({ title, children }: { title: string; children: React.ReactNode }) => <div data-sheet={title}>{children}</div>,
}))
vi.mock('../session/session', () => ({ useStoredSession: () => ({ session: null }) }))
vi.mock('../profile/api', () => ({ getUserBadges: vi.fn() }))

import { BADGE_SHEET_LEAD, BADGE_SHEET_NOTE, ExclusiveBadgeSheet } from './ExclusiveBadgeSheet'

const html = () => renderToStaticMarkup(<ExclusiveBadgeSheet onClose={() => undefined} />)
const videos = (markup: string) => markup.match(/<video[^>]*>/g) ?? []

describe('ExclusiveBadgeSheet', () => {
  it('三格都在：最终版动图 + 两段视频，标题和说明各一句', () => {
    const markup = html()
    expect(markup).toContain('data-sheet="专属徽章"')
    expect(markup).toContain('src="/badges/blackcat.webp"')
    expect(markup).toContain('最终版')
    expect(markup).toContain('孙悟空版')
    expect(markup).toContain('孙悟空分身')
    expect(markup).toContain('src="/badges/wukong-pluck.mp4"')
    expect(markup).toContain('poster="/badges/wukong.jpg"')
    expect(markup).toContain('src="/badges/wukong-clones.mp4"')
    expect(markup).toContain(BADGE_SHEET_LEAD)
    expect(markup).toContain(BADGE_SHEET_NOTE)
  })

  it('两段视频都带 muted / autoplay / loop / playsinline，否则不会自动播', () => {
    const tags = videos(html())
    expect(tags).toHaveLength(2)
    for (const tag of tags) {
      // React 19 服务端渲染保留驼峰属性名，浏览器解析后不区分大小写
      expect(tag).toMatch(/\bmuted=/)
      expect(tag).toMatch(/\bautoplay=/i)
      expect(tag).toMatch(/\bloop=/)
      expect(tag).toMatch(/\bplaysinline=/i)
    }
  })
})
