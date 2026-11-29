import { expect, it } from 'vitest'
import { clampLines, posterFileName, posterQrUrl, wrapText } from './poster'

// 单测不跑真 canvas：measure 用「每个字符 1 宽」的假函数（§4.3 的示例就是这么写的）。
const measure = (text: string) => Array.from(text).length

it('按宽度断行，中文逐字、数字和英文不拆开', () => {
  expect(wrapText('云南今天开大会', 3, measure)).toEqual(['云南今', '天开大', '会'])
  expect(wrapText('报名到 11-29 16:30', 6, measure)).toEqual(['报名到 ', '11-29 ', '16:30'])
  expect(wrapText('', 6, measure)).toEqual([])
})

it('标点不落行首（悬挂），左括号不留在行尾', () => {
  // 逗号超宽也接在行末，不单独起一行
  expect(wrapText('一二三四五，六', 5, measure)).toEqual(['一二三四五，', '六'])
  // 左括号留在行尾就挪到下一行开头
  expect(wrapText('一二三四（五六', 5, measure)).toEqual(['一二三四', '（五六'])
})

it('比整行还长的单块退回按字符切', () => {
  expect(wrapText('abcdefgh', 3, measure)).toEqual(['abc', 'def', 'gh'])
})

it('clampLines 只留前 N 行，末尾补省略号并删字到放得下', () => {
  const lines = ['一二三四五', '六七八九十', '多']
  expect(clampLines(lines, 4, 5, measure)).toEqual(lines)
  expect(clampLines(lines, 2, 5, measure)).toEqual(['一二三四五', '六七八九…'])
})

it('长图文件名和二维码地址', () => {
  expect(posterFileName('2026-11-27')).toBe('乡建日报-2026-11-27.png')
  expect(posterFileName(' 2026/11/27 ')).toBe('乡建日报-2026-11-27.png')
  // 3a 先指正式站首页：/daily/<日期> 在正式站还没部署
  expect(posterQrUrl()).toBe('https://xjdao.xyz/')
})
