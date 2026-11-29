import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { BADGE_CATALOG, getBadge } from './catalog'
import { EXCLUSIVE_BADGE, ExclusiveBadge } from './ExclusiveBadge'

describe('ExclusiveBadge', () => {
  it('默认渲染黑猫头像，alt 就是徽章名字', () => {
    const html = renderToStaticMarkup(<ExclusiveBadge />)
    expect(html).toContain('src="/badges/blackcat.webp"')
    expect(html).toContain('alt="黑猫八爪鱼"')
    // 默认不显示文字，谢谢卡页入口只用图
    expect(html).not.toContain('专属徽章</span>')
  })

  it('传 badgeId 换成清单里的那枚', () => {
    const html = renderToStaticMarkup(<ExclusiveBadge badgeId="wukong" />)
    expect(html).toContain(`src="${getBadge('wukong').anim}"`)
    expect(html).toContain('alt="孙悟空版"')
  })

  it('直接传 badge 时以 badge 为准', () => {
    const html = renderToStaticMarkup(<ExclusiveBadge badge={BADGE_CATALOG[2]} badgeId="wukong" />)
    expect(html).toContain(`src="${BADGE_CATALOG[2].anim}"`)
    expect(html).toContain('alt="在忙"')
  })

  it('size 落到头像框和 img 上，三种尺寸都能用', () => {
    for (const size of [40, 64, 96] as const) {
      const html = renderToStaticMarkup(<ExclusiveBadge size={size} />)
      expect(html).toContain(`width:${size}px;height:${size}px`)
      expect(html).toContain(`width="${size}" height="${size}"`)
    }
  })

  it('showLabel 才显示「专属徽章」', () => {
    expect(renderToStaticMarkup(<ExclusiveBadge showLabel />)).toContain('专属徽章</span>')
  })

  it('旧路径还能拿到示例徽章常量', () => {
    expect(EXCLUSIVE_BADGE.src).toBe('/badges/blackcat.webp')
  })
})
