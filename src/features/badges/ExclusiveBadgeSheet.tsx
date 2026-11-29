import { useEffect, useState } from 'react'

import { getUserBadges } from '../profile/api'
import type { Badge } from '../profile/BadgeWall'
import { useStoredSession } from '../session/session'
import { Sheet } from '../thanks/ThanksSheets'
import './badges.css'

/** 一行最多放 6 枚，多的往右滑。 */
const OFFICIAL_MAX = 6

export const BADGE_SHEET_LEAD = '以后每个人都会有一枚自己的专属徽章，送稻米时可以附上。'
export const BADGE_SHEET_NOTE = '示例：作者辛凯歌的黑猫形象。专属徽章目前只在前端展示，还没有接到后端勋章。'

type SheetProps = { onClose: () => void }

/** 弹层里的「官方勋章」行：拉本人勋章，取已获得的前 6 枚；失败或为空就整行不显示。 */
function OfficialBadges() {
  const { session } = useStoredSession()
  const identifier = session?.user.handle || session?.pds.did || ''
  const [badges, setBadges] = useState<Badge[] | null>(null)
  const [failed, setFailed] = useState<string[]>([])
  useEffect(() => {
    if (!identifier) { setBadges([]); return }
    let active = true
    void getUserBadges({ data: { identifier } })
      .then((list) => { if (active) setBadges(list) })
      .catch(() => { if (active) setBadges([]) })
    return () => { active = false }
  }, [identifier])

  const owned = (badges ?? []).filter((badge) => badge.awardedAt).slice(0, OFFICIAL_MAX)
  if (!owned.length) return null
  return <div className="xj-badge-sheet-official">
    <h3>官方勋章</h3>
    <div className="xj-badge-sheet-dots">
      {owned.map((badge) => {
        const initial = Array.from(badge.name.trim())[0] ?? '勋'
        const imageUrl = badge.imageUrl && !failed.includes(badge.id) ? badge.imageUrl : ''
        return <span className="badge-dot" key={badge.id} role="img" aria-label={badge.name} title={badge.name}>
          <span>
            {imageUrl
              ? <img src={imageUrl} alt="" onError={() => setFailed((ids) => [...ids, badge.id])} />
              : initial}
          </span>
        </span>
      })}
    </div>
  </div>
}

/** 底部弹层「专属徽章」：三格展示 + 官方勋章一行 + 底部小字。开合由页面用 useState 管。 */
export function ExclusiveBadgeSheet({ onClose }: SheetProps) {
  return <Sheet title="专属徽章" onClose={onClose}>
    <p className="xj-badge-sheet-lead">{BADGE_SHEET_LEAD}</p>
    <div className="xj-badge-sheet-grid">
      <figure className="xj-badge-sheet-cell">
        <div className="xj-badge-sheet-media">
          <img src="/badges/blackcat.webp" alt="最终版：黑猫在忙，四秒循环" />
        </div>
        <figcaption className="xj-badge-sheet-caption">最终版</figcaption>
      </figure>
      <figure className="xj-badge-sheet-cell">
        <div className="xj-badge-sheet-media">
          <video src="/badges/wukong-pluck.mp4" poster="/badges/wukong.jpg" autoPlay muted loop playsInline
            onLoadedMetadata={(e) => { e.currentTarget.muted = true }} />
        </div>
        <figcaption className="xj-badge-sheet-caption">孙悟空版</figcaption>
      </figure>
      <figure className="xj-badge-sheet-cell">
        <div className="xj-badge-sheet-media">
          <video src="/badges/wukong-clones.mp4" autoPlay muted loop playsInline
            onLoadedMetadata={(e) => { e.currentTarget.muted = true }} />
        </div>
        <figcaption className="xj-badge-sheet-caption">孙悟空分身</figcaption>
      </figure>
    </div>
    <OfficialBadges />
    <p className="xj-badge-sheet-note">{BADGE_SHEET_NOTE}</p>
  </Sheet>
}
