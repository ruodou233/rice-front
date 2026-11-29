import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { EXCLUSIVE_BADGE, ExclusiveBadge } from './ExclusiveBadge'

describe('ExclusiveBadge', () => {
  it('渲染黑猫头像，alt 说清这是什么', () => {
    const html = renderToStaticMarkup(<ExclusiveBadge />)
    expect(html).toContain('src="/badges/blackcat.webp"')
    expect(html).toContain(`alt="专属徽章：${EXCLUSIVE_BADGE.name}（${EXCLUSIVE_BADGE.owner}画的黑猫）"`)
    // 默认不显示文字，谢谢卡页入口只用图
    expect(html).not.toContain('专属徽章</span>')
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
})
