import { ChevronDown, MapPin, MessageCircle, Phone } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { CopyButton } from '~/components/CopyButton'

export type ContactRow = { kind: 'address' | 'phone' | 'wechat' | 'text'; label: string; value: string }

const MOBILE = /1\d{10}/g
const LABELLED = /^(地址|管理|管理员|联系人|联系电话|电话|客服微信|联系微信|微信)\s*[：:]\s*(.*)$/

/** 节点介绍是节点自己填的自由文本，线上 29/30 个节点都按「介绍 / 地址：… / 管理：姓名 电话 / 客服微信：id」写。
 *  带标签的行抽成联系方式（电话可拨、微信可复制），其余行留作介绍。没按这个写的节点就整段当介绍显示，不丢字。 */
export function splitNodeDescription(description: string | null | undefined): { intro: string; contact: ContactRow[] } {
  const intro: string[] = []
  const contact: ContactRow[] = []
  for (const raw of (description ?? '').split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const match = LABELLED.exec(line)
    if (!match) { intro.push(line); continue }
    const [, label, value] = match
    if (/微信/.test(label)) { if (value) contact.push({ kind: 'wechat', label: '微信', value }); continue }
    if (label === '地址') { contact.push({ kind: 'address', label: '地址', value }); continue }
    const phones = value.match(MOBILE) ?? []
    const name = value.replace(MOBILE, '').replace(/\s{2,}/g, ' ').trim()
    if (!phones.length) { contact.push({ kind: 'text', label, value }); continue }
    for (const phone of new Set(phones)) contact.push({ kind: 'phone', label: name ? `${label} ${name}` : '电话', value: phone })
  }
  return { intro: intro.join('\n'), contact }
}

/** 「138 0000 0000」按 3-4-4 显示；href 另用纯数字 */
export const formatPhone = (phone: string) => phone.length === 11 ? `${phone.slice(0, 3)} ${phone.slice(3, 7)} ${phone.slice(7)}` : phone

const icons = { phone: Phone, wechat: MessageCircle, address: MapPin, text: MapPin }

/** 节点详情里的联系方式卡（12 §4.2 ⑩、12-A §7.3）。电话可拨、微信可复制。 */
export function NodeContactCard({ description }: { description: string | null }) {
  const { contact } = splitNodeDescription(description)
  if (!contact.length) return null
  return <section className="xj-card node-contact-card">
    <h2 className="xj-field-label">联系方式</h2>
    {contact.map((row, index) => {
      const Icon = icons[row.kind]
      return <div className="xj-contact-row" key={`${row.kind}:${row.value}:${index}`}>
        <Icon strokeWidth={1.75} aria-hidden="true" />
        <span>{row.kind === 'phone'
          ? <>{row.label} <a className="xj-link" href={`tel:${row.value}`}>{formatPhone(row.value)}</a></>
          : row.kind === 'wechat' ? <>微信 {row.value}</> : <>{row.label} {row.value}</>}</span>
        {row.kind === 'wechat' && <CopyButton text={row.value} />}
      </div>
    })}
  </section>
}

/** 节点详情里的介绍卡（12 §4.2 ⑩）。介绍超过 4 行折叠，「展开」后不收高。 */
export function NodeIntroCard({ description }: { description: string | null }) {
  const { intro, contact } = splitNodeDescription(description)
  const [open, setOpen] = useState(false)
  const [overflow, setOverflow] = useState(false)
  const text = useRef<HTMLParagraphElement>(null)
  // 折叠态量一下才知道有没有超 4 行；没超就不显示「展开」
  useLayoutEffect(() => {
    if (open) return
    const element = text.current
    if (!element) return
    setOverflow(element.scrollHeight > element.clientHeight + 1)
  }, [intro, open])
  if (!intro) return null
  return <section className="xj-card node-intro-card">
    <h2 className="xj-field-label">{contact.length ? '节点介绍' : '介绍'}</h2>
    <p ref={text} className={`business-description xj-clamp${open ? ' xj-rise-in' : ''}`} data-open={open || undefined}>{intro}</p>
    {(overflow || open) && <button type="button" className="xj-btn xj-btn--text xj-expand-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? '收起' : '展开'}<ChevronDown strokeWidth={1.75} aria-hidden="true" />
    </button>}
  </section>
}

/** 联系方式卡 + 介绍卡（保留给旧调用与测试：等于 NodeContactCard + NodeIntroCard）。 */
export function NodeIntro({ description }: { description: string | null }) {
  return <><NodeContactCard description={description} /><NodeIntroCard description={description} /></>
}
