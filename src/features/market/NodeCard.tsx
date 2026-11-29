import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import type { CSSProperties } from 'react'

import { PlaceStamp } from './PlaceStamp'
import { needByNode, type NodeProfile } from './profile'

/** 节点名片（§4.1 线框）：整卡点进节点详情；地名戳 + 名字 + 类型 + 两行简介 + offers + 底部。
 *  不显示「N 件可换」（13 总方案 §2.1 已砍）；有缺人需求时底部加「在找人」徽章。 */
export function NodeCard({ profile, style }: { profile: NodeProfile; style?: CSSProperties }) {
  const need = needByNode(profile.id)
  const offers = profile.offers.slice(0, 4)
  const extra = profile.offers.length - offers.length
  return <Link
    to="/nodes/$nodeId"
    params={{ nodeId: profile.id }}
    className="xj-card xj-card--press xj-node-card"
    style={style}
  >
    <div className="xj-node-card__head">
      <PlaceStamp profile={profile} />
      <div>
        <h3 className="xj-node-card__name">{profile.name}</h3>
        {profile.type ? <span className="xj-badge xj-badge--neutral">{profile.type}</span> : null}
      </div>
    </div>
    {profile.summary ? <p className="xj-node-card__sum">{profile.summary}</p> : null}
    {offers.length > 0 && <div className="xj-node-card__offers">
      {offers.map((offer) => <span key={offer} className="xj-badge xj-badge--tint">{offer}</span>)}
      {extra > 0 ? <span className="xj-node-card__extra">+{extra}</span> : null}
    </div>}
    <div className="xj-node-card__foot">
      {need ? <span className="xj-badge xj-badge--grain">在找人</span> : null}
      <span className="xj-node-card__more">详情<ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" /></span>
    </div>
  </Link>
}
