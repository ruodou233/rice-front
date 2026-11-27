import { expect, it } from 'vitest'
import { corsImageUrl, qrFileName, thanksText } from './qr-export'

it('收款码文件名叫「稻米收款码-<handle>.png」', () => {
  expect(qrFileName('ruodou')).toBe('稻米收款码-ruodou.png')
  expect(qrFileName(' ruodou.bsky.social ')).toBe('稻米收款码-ruodou.bsky.social.png')
  // 文件名里不能出现路径分隔符
  expect(qrFileName('a/b')).toBe('稻米收款码-a-b.png')
  expect(qrFileName('')).toBe('稻米收款码-me.png')
})

it('没填留言时，感谢文案带对方昵称、稻米数量和我的主页', () => {
  expect(thanksText({ recipientName: '阿星', amount: 20, senderName: '辛凯歌', senderHandle: 'ruodou' }))
    .toBe('谢谢阿星，给你送了 20 稻米 —— 辛凯歌\nxjdao.xyz/profile/ruodou')
  expect(thanksText({ recipientName: '阿星', amount: 20, memo: '   ', senderName: '辛凯歌', senderHandle: 'ruodou' }))
    .toBe('谢谢阿星，给你送了 20 稻米 —— 辛凯歌\nxjdao.xyz/profile/ruodou')
})

it('填了留言时，文案以留言开头', () => {
  expect(thanksText({ recipientName: '阿星', amount: 5, memo: '摊位辛苦啦', senderName: '辛凯歌', senderHandle: 'ruodou' }))
    .toBe('摊位辛苦啦\n—— 辛凯歌 送了 5 稻米\nxjdao.xyz/profile/ruodou')
})

it('头像 URL 补全域名并加 cors 参数，blob/data 不动', () => {
  expect(corsImageUrl('/img/avatar/did:plc:x/bafkreiabc', 'https://xjdao.xyz')).toBe('https://xjdao.xyz/img/avatar/did:plc:x/bafkreiabc?cors=1')
  expect(corsImageUrl('img/a.png', 'https://xjdao.xyz')).toBe('https://xjdao.xyz/img/a.png?cors=1')
  expect(corsImageUrl('https://bsky.xjdao.xyz/img/avatar/a.jpg?x=1')).toBe('https://bsky.xjdao.xyz/img/avatar/a.jpg?x=1&cors=1')
  expect(corsImageUrl('data:image/png;base64,abc')).toBe('data:image/png;base64,abc')
  expect(corsImageUrl('blob:https://xjdao.xyz/1')).toBe('blob:https://xjdao.xyz/1')
})
