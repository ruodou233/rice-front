import './badges.css'

/** 黑猫八爪鱼：作者辛凯歌画的形象，现在只在前端展示（还没接到后端勋章）。 */
export const EXCLUSIVE_BADGE = { name: '黑猫八爪鱼', owner: '辛凯歌', src: '/badges/blackcat.webp' }

export type ExclusiveBadgeSize = 40 | 64 | 96

/** 圆形头像框 + 可选「专属徽章」文字。谢谢卡页入口只用图（默认不显示文字）。 */
export function ExclusiveBadge({ size = 40, showLabel = false }: { size?: ExclusiveBadgeSize; showLabel?: boolean }) {
  return <span className="xj-exclusive-badge">
    <span className="xj-exclusive-badge__frame" style={{ width: size, height: size }}>
      <img src={EXCLUSIVE_BADGE.src} width={size} height={size} alt={`专属徽章：${EXCLUSIVE_BADGE.name}（${EXCLUSIVE_BADGE.owner}画的黑猫）`} />
    </span>
    {showLabel ? <span className="xj-exclusive-badge__label">专属徽章</span> : null}
  </span>
}
