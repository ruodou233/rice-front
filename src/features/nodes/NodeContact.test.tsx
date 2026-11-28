import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', async (original) => ({ ...await original<typeof import('@tanstack/react-router')>() }))
vi.mock('~/components/CopyButton', () => ({ CopyButton: ({ text }: { text: string }) => <button data-copy={text}>复制</button> }))

import { NodeIntro, formatPhone, splitNodeDescription } from './NodeContact'

// 线上节点的介绍都是这个写法（测试站 29/30 个）
const description = '北京共仁公益基金会成立于2018年4月12日，是在民政部门登记注册的非公募基金会。\n地址：gongrenfoundation.web5.xjdao.xyz\n管理：白亚丽  13552875774\n客服微信：baiyali2014'

it('把带标签的地址 / 电话 / 微信行抽成联系方式，其余留作介绍', () => {
  expect(splitNodeDescription(description)).toEqual({
    intro: '北京共仁公益基金会成立于2018年4月12日，是在民政部门登记注册的非公募基金会。',
    contact: [
      { kind: 'address', label: '地址', value: 'gongrenfoundation.web5.xjdao.xyz' },
      { kind: 'phone', label: '管理 白亚丽', value: '13552875774' },
      { kind: 'wechat', label: '微信', value: 'baiyali2014' },
    ],
  })
  // 没按格式写的节点整段当介绍，一个字不丢
  expect(splitNodeDescription('荣誉节点')).toEqual({ intro: '荣誉节点', contact: [] })
  expect(splitNodeDescription(null)).toEqual({ intro: '', contact: [] })
  expect(formatPhone('13552875774')).toBe('135 5287 5774')
  expect(formatPhone('400800')).toBe('400800')
})

it('电话是 tel: 链接（3-4-4 显示），微信号旁有复制按钮，介绍只留正文', () => {
  const html = renderToStaticMarkup(<NodeIntro description={description} />)
  expect(html).toContain('href="tel:13552875774"')
  expect(html).toContain('135 5287 5774')
  expect(html).toContain('<span>微信 baiyali2014</span><button data-copy="baiyali2014">复制</button>')
  expect(html).toContain('class="business-description xj-clamp"')
  expect(html).toContain('成立于2018年4月12日')
  expect(html).not.toContain('客服微信')
  expect(html).not.toContain('管理：')
  // 「展开」要等浏览器量过高度才出现，服务端渲染里没有
  expect(html).not.toContain('展开')
})

it('没有联系方式的节点只显示介绍卡', () => {
  const html = renderToStaticMarkup(<NodeIntro description="荣誉节点" />)
  expect(html).not.toContain('联系方式')
  expect(html).toContain('介绍')
  expect(html).toContain('荣誉节点')
})
