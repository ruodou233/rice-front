import { Link } from '@tanstack/react-router'
import { ChevronRight, Home, MessageCircle, Phone, ThumbsUp, Wheat } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Avatar } from '~/components/Avatar'
import { CopyButton } from '~/components/CopyButton'
import { useToast } from '~/components/Toast'
import type { Tip } from '~/features/content/api'
import { getNode, type CommunityNode } from '~/features/nodes/api'
import { formatPhone, splitNodeDescription } from '~/features/nodes/NodeContact'
import { SAMPLE_SEND_TOAST } from '~/features/thanks/ThanksCard'

import { baishitongStore, tipTime, useLocalUseful } from './local'
import { TipCard } from './TipCard'

/** 经验卡详情（13 批 3 §4.4）：完整做法 + 谁分享的 + 联系方式 + 这条有用 + 送稻米。没有「发到广场」（§2.1 删改）。 */
export function TipDetail({ tip }: { tip: Tip }) {
  const usefulSet = useLocalUseful()
  const mine = usefulSet.has(tip.id)
  const useful = tip.useful + (mine ? 1 : 0)
  const { toast, toastNode } = useToast()
  const [node, setNode] = useState<CommunityNode | null>(null)
  useEffect(() => {
    if (!tip.node.id) return
    let active = true
    void getNode({ data: { id: tip.node.id } }).then((value) => { if (active) setNode(value) }).catch(() => undefined)
    return () => { active = false }
  }, [tip.node.id])

  const contact = node ? splitNodeDescription(node.description).contact : []
  const phone = contact.find((row) => row.kind === 'phone')
  const wechat = contact.find((row) => row.kind === 'wechat')
  const memo = `谢谢你在百事通分享「${tip.question}」`

  return <div className="page">
    <TipCard tip={tip} variant="detail" />
    <div className="xj-section-title"><h2>谁分享的</h2></div>
    <div className="xj-card">
      <div className="xj-recipient" style={{ background: 'transparent', padding: '0 0 14px' }}>
        <span className="xj-recipient__avatar"><Avatar name={tip.author.name} /></span>
        <span className="xj-recipient__body">
          <span className="xj-recipient__name">{tip.author.name}</span>
          <span className="xj-recipient__handle">{tip.node.name} · {tipTime(tip.created_at)}</span>
        </span>
      </div>
      {tip.node.id && phone && <div className="xj-contact-row" style={{ borderTop: '1px solid var(--xj-line)' }}>
        <Phone strokeWidth={1.75} aria-hidden="true" /><span>{formatPhone(phone.value)}</span><a className="xj-btn xj-btn--text" href={`tel:${phone.value}`}>拨打</a>
      </div>}
      {tip.node.id && wechat && <div className="xj-contact-row" style={{ borderTop: '1px solid var(--xj-line)' }}>
        <MessageCircle strokeWidth={1.75} aria-hidden="true" /><span>微信 {wechat.value}</span><CopyButton text={wechat.value} />
      </div>}
      {tip.node.id && <Link className="xj-menu-row" to="/nodes/$nodeId" params={{ nodeId: tip.node.id }} style={{ padding: '10px 0', borderTop: '1px solid var(--xj-line)' }}>
        <span className="xj-menu-row__icon"><Home strokeWidth={1.75} aria-hidden="true" /></span>
        <span className="xj-menu-row__title">去节点页看看</span>
        <ChevronRight strokeWidth={1.75} aria-hidden="true" />
      </Link>}
    </div>

    <div className="xj-detail-actions">
      <button type="button" className="xj-btn xj-btn--secondary xj-btn--block xj-useful-btn" aria-pressed={mine} onClick={() => baishitongStore.toggleUseful(tip.id)}>
        <ThumbsUp strokeWidth={1.75} aria-hidden="true" />{mine ? `已觉得有用（${useful}）` : `这条有用（${useful}）`}
      </button>
      {tip.sample
        ? <button type="button" className="xj-btn xj-btn--grain xj-btn--block" onClick={() => toast(SAMPLE_SEND_TOAST)}><Wheat strokeWidth={1.75} aria-hidden="true" />这条有用，送稻米</button>
        : <Link className="xj-btn xj-btn--grain xj-btn--block" to="/me/grains/send" search={{ to: tip.author.handle, memo }}><Wheat strokeWidth={1.75} aria-hidden="true" />这条有用，送稻米</Link>}
    </div>
    {toastNode}
  </div>
}
