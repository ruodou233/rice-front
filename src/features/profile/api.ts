import { createServerFn } from '@tanstack/react-start'

import { publicAttachmentUrl } from '~/lib/attachments'
import { backendData } from '~/lib/http'
import { id, object } from '~/lib/validation'
import type { RiceWallet } from '../grains/api'
import type { Badge } from './BadgeWall'
import type { Thanks } from './ThanksList'

type RawBadge = { id?: unknown; name?: unknown; image?: { url?: unknown } | null; awarded_at?: unknown }

/**
 * 勋章墙要连没获得的也列出来（06 §4），所以拿接口里的全集，`awarded_at` 为 null 就是没获得。
 * 字段缺一个就丢掉这枚，不让半条数据渲染成空圆点。
 */
export function normalizeBadges(raw: unknown): Badge[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item) => {
    const badge = (item ?? {}) as RawBadge
    if (typeof badge.id !== 'string' || typeof badge.name !== 'string') return []
    const url = typeof badge.image?.url === 'string' ? badge.image.url : ''
    return [{
      id: badge.id,
      name: badge.name,
      ...(url ? { imageUrl: publicAttachmentUrl(url) } : {}),
      awardedAt: typeof badge.awarded_at === 'string' ? badge.awarded_at : null,
    }]
  })
}

/** 勋章全集 + 本人已获得的集合，公开接口（00 §2）。 */
export const getUserBadges = createServerFn({ method: 'POST' })
  .validator(object({ identifier: id }))
  .handler(async ({ data }) => normalizeBadges(
    await backendData<unknown>(`/api/users/${encodeURIComponent(data.identifier)}/badges`),
  ))

const partyName = (user: { nickname?: string | null; handle?: string } | null | undefined) =>
  user?.nickname || user?.handle || '一位伙伴'

/**
 * 没有公开的「收到的感谢」接口（06 §6），只有本人登录能看自己的稻米流水。
 * 这里把 wallet 里的 gift 记录拆成「收到的」和「我送出的」，只留有留言的那些。
 */
export function thanksFromWallet(wallet: RiceWallet, userId: string): { received: Thanks[]; sent: Thanks[] } {
  const received: Thanks[] = []
  const sent: Thanks[] = []
  for (const entry of wallet.entries) {
    const memo = entry.memo?.trim()
    if (entry.kind !== 'gift' || !memo) continue
    if (entry.to_user?.id === userId) {
      received.push({ fromName: partyName(entry.from_user), memo, amount: entry.amount, at: entry.inserted_at })
    } else if (entry.from_user?.id === userId) {
      sent.push({ fromName: partyName(entry.to_user), memo, amount: entry.amount, at: entry.inserted_at })
    }
  }
  return { received, sent }
}
