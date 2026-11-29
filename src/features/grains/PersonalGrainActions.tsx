import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { TextArea } from '@astryxdesign/core/TextArea'
import { IconButton } from '@astryxdesign/core/IconButton'
import { useEffect, useRef, useState } from 'react'
import { Link, useMatch, useNavigate, useRouter } from '@tanstack/react-router'
import QRCode from 'react-qr-code'
import { Check, Copy, QrCode, ScanLine, Send, Wheat } from 'lucide-react'
import { DetailDialog } from '~/components/DetailDialog'
import { Avatar } from '~/components/Avatar'
import { UserIdentity } from '~/components/UserIdentity'
import { useToast } from '~/components/Toast'
import { COPY_FAILED } from '~/components/CopyButton'
import { GrainBurst, originOf, type BurstOrigin } from '~/components/GrainBurst'
import { integerInputError } from '~/lib/integer-input'
import type { RicePublicUser, RiceSession } from '~/lib/models'
import { publicAttachmentUrl } from '~/lib/attachments'
import { avatarUrl } from '~/lib/pds'
import { readStoredSession, useStoredSession } from '../session/session'
import { LoginLink } from '../session/LoginLink'
import { findTransferRecipients, getWallet, sendPersonalGrains, type PersonalTransfer, type TransferRecipients } from './api'
import { GrainScannerPage } from './GrainScannerPage'
import { exportQrPng, thanksText } from './qr-export'
import { receiptTime } from './receipt-poster'
import { ReceiptPosterButton } from './ReceiptPosterButton'
import { getUserBadges } from '../profile/api'
import type { Badge } from '../profile/BadgeWall'
import { ExclusiveBadge } from '~/features/badges/ExclusiveBadge'
import { BADGE_CATALOG, DEFAULT_BADGE_ID } from '~/features/badges/catalog'
import { errorMessage, requestIdFor, sendErrorMessage } from '~/lib/util'

const QR_SAVE_FAILED = '没能生成图片。长按二维码也可以保存。'

export function grainReceiveLink(origin: string, did: string) {
  return `${origin}/profile/${encodeURIComponent(did)}?send=1`
}

/** 稻米账户上那两个按钮。带 nodeId 时是节点账户(发放给伙伴 / 收稻米),不带就是自己的。 */
export function PersonalGrainActions({ to, nodeId }: { to?: string; nodeId?: string }) {
  const { session } = useStoredSession()
  if (!session) return null
  if (nodeId) {
    const node = `/nodes/${encodeURIComponent(nodeId)}/grains`
    return <div className="personal-grain-actions">
      <Button label="发放稻米" variant="ghost" href={`${node}/send`}>
        <span className="grain-action-content"><span className="grain-action-icon"><Send size={22} aria-hidden="true" /></span><span>发放稻米</span></span>
      </Button>
      <Button label="接收稻米" variant="ghost" href={`${node}/receive`}>
        <span className="grain-action-content"><span className="grain-action-icon"><QrCode size={22} aria-hidden="true" /></span><span>接收稻米</span></span>
      </Button>
    </div>
  }
  const own = !to || to === session.pds.did
  return <div className="personal-grain-actions">
      <Button label="送稻米" variant="ghost" href={`/me/grains/send${own ? '' : `?to=${encodeURIComponent(to)}`}`}>
        <span className="grain-action-content"><span className="grain-action-icon"><ScanLine size={22} aria-hidden="true" /></span><span>送稻米</span></span>
      </Button>
      {own && <Button label="接收稻米" variant="ghost" href="/me/grains/receive">
        <span className="grain-action-content"><span className="grain-action-icon"><QrCode size={22} aria-hidden="true" /></span><span>接收稻米</span></span>
      </Button>}
    </div>
}

export function ReceiveGrainPage() {
  const { session } = useStoredSession()
  const [copyError, setCopyError] = useState('')
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const qrRef = useRef<HTMLDivElement>(null)
  if (!session) return <LoginLink className="primary-link">登录后接收稻米</LoginLink>
  const link = grainReceiveLink(typeof window === 'undefined' ? '' : window.location.origin, session.pds.did)
  const nickname = session.user.nickname || session.user.handle
  const avatarSrc = session.user.avatar?.url
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setCopyError('') }
    catch { setCopyError('未能复制，请手动复制下方链接。') }
  }
  const saveImage = async () => {
    const svg = qrRef.current?.querySelector('svg')
    if (!svg) { setSaveError(QR_SAVE_FAILED); return }
    setSaving(true); setSaveError('')
    try {
      await exportQrPng(svg, { handle: session.user.handle, nickname, avatarUrl: avatarSrc ? publicAttachmentUrl(avatarUrl(avatarSrc)) : null })
    } catch { setSaveError(QR_SAVE_FAILED) }
    finally { setSaving(false) }
  }
  return <>
        <div className="page business-panel form-stack grain-receive-page">
          <h1>收稻米</h1>
          <div className="grain-receive-card">
            <div className="grain-receive-qr" ref={qrRef}><QRCode value={link} size={180} title="收稻米码" /></div>
            <Avatar name={nickname} src={avatarSrc} />
            <strong>{nickname}</strong>
            <span className="muted">@{session.user.handle}</span>
          </div>
          <p>请对方扫码，核对账号后送稻米。</p>
          <div className="grain-receive-actions">
            <Button label={saving ? '正在生成…' : '保存图片'} variant="primary" isDisabled={saving} clickAction={saveImage} />
            <Button label="打印" variant="secondary" onClick={() => window.print()} />
          </div>
          {saveError && <p className="inline-error" role="alert">{saveError}</p>}
          <div className="form-actions"><Button label={copied ? '已复制' : '复制接收链接'} variant="ghost" clickAction={copy} /></div>
          <a href={link} style={{ overflowWrap: 'anywhere' }}>{link}</a>
          {copyError && <p className="inline-error" role="alert">{copyError}</p>}
        </div>
        <PrintSheet link={link} nickname={nickname} handle={session.user.handle} avatarSrc={avatarSrc} />
      </>
}

/** A4 一页四张 6cm × 9cm 收款卡，只在打印时显示（样式在 app.css 的 @media print 里）。 */
export function PrintSheet({ link, nickname, handle, avatarSrc }: { link: string; nickname: string; handle: string; avatarSrc?: string | null }) {
  return <div className="print-sheet" aria-hidden="true">
    {[0, 1, 2, 3].map((index) => <article className="print-card" key={index}>
      <strong className="print-card-title">扫码送我稻米</strong>
      <div className="print-card-qr"><QRCode value={link} size={180} /></div>
      <div className="print-card-person"><Avatar name={nickname} src={avatarSrc} /><span>{nickname}</span></div>
      <span className="print-card-handle">@{handle}</span>
      <span className="print-card-footer">乡建 DAO · xjdao.xyz</span>
    </article>)}
  </div>
}

/** 不带 nodeId 是个人送稻米;带上就是节点管理员从节点账户发放。card 是谢谢卡 id,有值时回执上多一个「回到谢谢卡」(12-A §4.0)；memo 是预填留言（13 批 3 百事通）。 */
export function SendGrainPage({ to, nodeId, card, memo }: { to?: string; nodeId?: string; card?: string; memo?: string }) {
  const { session } = useStoredSession()
  if (!session) return <LoginLink className="primary-link">登录后送稻米</LoginLink>
  return <SendGrainForm key={session.token} session={session} to={to} nodeId={nodeId} card={card} memo={memo} />
}

const QUICK_AMOUNTS = [10, 20, 50, 100]
/** 后端转账记录带 inserted_at（接口类型里没写，回执小字用它） */
type GrainReceipt = PersonalTransfer & { inserted_at?: string }

/** 16 批 4：留言框上方的信任留言胶囊，点了填进留言框，还能再改。 */
const MEMO_PRESETS = ['TA 很靠谱，值得信任', '谢谢你帮了我', '推荐给大家认识']

/** 胶囊点击：留言为空（含只有空白）就直接填，非空就接在末尾用空格隔开，不覆盖已经写的内容。 */
export function appendMemo(current: string, text: string): string {
  const existing = current.trimEnd()
  if (!existing.trim()) return text
  return `${existing} ${text}`
}

const RECEIPT_BADGES_MAX = 3

/** 官方勋章最多附 3 枚（和回执上能显示的枚数一致）。 */
const OFFICIAL_BADGES_MAX = 3

/**
 * 回执「随稻米附上」：送出时选的那枚专属徽章 + 勾选的官方勋章（最多 3 枚，小圆点样式同勋章墙）。
 * 没勾选、接口失败或一枚都没获得时只剩专属徽章，不报错、不留空白行。
 */
function ReceiptBadges({ badgeId, badges }: { badgeId: string; badges: Badge[] }) {
  const [failed, setFailed] = useState<string[]>([])
  const picked = badges.slice(0, RECEIPT_BADGES_MAX)
  return <div className="xj-receipt-badges">
    <span className="xj-receipt-badges__label">随稻米附上</span>
    <span className="xj-receipt-badges__list">
      <ExclusiveBadge size={40} badgeId={badgeId} />
      {picked.map((badge) => {
        const imageUrl = badge.imageUrl && !failed.includes(badge.id) ? badge.imageUrl : ''
        return <span className="badge-dot" key={badge.id} role="img" aria-label={badge.name} title={badge.name}>
          <span>{imageUrl
            ? <img src={imageUrl} alt="" onError={() => setFailed([...failed, badge.id])} />
            : Array.from(badge.name.trim())[0] ?? '勋'}</span>
        </span>
      })}
    </span>
  </div>
}

type BadgePickerProps = {
  badgeId: string
  onBadgeId: (id: string) => void
  /** 已获得的官方勋章（awardedAt 非空） */
  owned: Badge[]
  /** 已勾选的官方勋章 id（≤ 3） */
  picked: string[]
  onToggleOfficial: (id: string) => void
  disabled: boolean
}

/**
 * 送稻米页的「附上徽章」：专属徽章单选（默认黑猫），官方勋章多选（默认前 3 枚、最多 3 枚）。
 * 官方勋章一枚都没获得时整行不显示；一行放不下就横向滚动，不挤压变形。
 */
function BadgePicker({ badgeId, onBadgeId, owned, picked, onToggleOfficial, disabled }: BadgePickerProps) {
  const [failed, setFailed] = useState<string[]>([])
  const full = picked.length >= OFFICIAL_BADGES_MAX
  return <div className="xj-badge-picker">
    <p className="xj-field-label" id="xj-badge-pick-label">附上徽章</p>
    <div className="xj-badge-picker__scroll">
      <div className="xj-badge-picker__row" role="radiogroup" aria-labelledby="xj-badge-pick-label">
        {BADGE_CATALOG.map((badge) => {
          const selected = badge.id === badgeId
          return <button
            type="button"
            key={badge.id}
            role="radio"
            aria-checked={selected}
            aria-label={badge.name}
            className="xj-badge-pick"
            data-selected={selected || undefined}
            disabled={disabled}
            onClick={() => onBadgeId(badge.id)}
          >
            <span className="xj-badge-pick__face"><img src={badge.anim} alt="" /></span>
            <span className="xj-badge-pick__name">{badge.name}</span>
          </button>
        })}
      </div>
    </div>
    {owned.length ? <div className="xj-badge-picker__official">
      <p className="xj-field-label">随行勋章<span className="xj-badge-picker__hint">最多 {OFFICIAL_BADGES_MAX} 枚</span></p>
      <div className="xj-badge-picker__scroll">
        <div className="xj-badge-picker__row" role="group" aria-label="随行勋章">
          {owned.map((badge) => {
            const selected = picked.includes(badge.id)
            const capped = full && !selected
            const imageUrl = badge.imageUrl && !failed.includes(badge.id) ? badge.imageUrl : ''
            return <button
              type="button"
              key={badge.id}
              aria-pressed={selected}
              aria-label={`${badge.name}${selected ? '，已附上' : capped ? `，最多 ${OFFICIAL_BADGES_MAX} 枚` : ''}`}
              title={badge.name}
              className="xj-badge-pick xj-badge-pick--official"
              data-selected={selected || undefined}
              disabled={disabled || capped}
              onClick={() => onToggleOfficial(badge.id)}
            >
              <span className="xj-badge-pick__face">
                {imageUrl
                  ? <img src={imageUrl} alt="" onError={() => setFailed([...failed, badge.id])} />
                  : Array.from(badge.name.trim())[0] ?? '勋'}
              </span>
            </button>
          })}
        </div>
      </div>
    </div> : null}
  </div>
}

// 送之前看一眼还剩多少；读不到就只显示「—」，不挡送稻米
function GrainBalance({ token, nodeId }: { token: string; nodeId?: string }) {
  const [balance, setBalance] = useState<number | null>(null)
  useEffect(() => {
    let active = true
    void getWallet({ data: { token, nodeId } }).then((wallet) => { if (active) setBalance(wallet.balance) }).catch(() => undefined)
    return () => { active = false }
  }, [token, nodeId])
  return <p className="muted xj-send-balance">{nodeId ? '节点' : '个人'}稻米 · 可用
    <span className="xj-grain-amount" role="img" aria-label={balance === null ? '暂未读到' : `${balance} 稻米`}>
      <span className="xj-grain-amount__num">{balance === null ? '—' : balance.toLocaleString('zh-CN')}</span>
      {balance !== null && <Wheat className="xj-wheat" strokeWidth={1.75} aria-hidden="true" />}
    </span>
  </p>
}

function SendGrainForm({ session, to, nodeId, card, memo: initialMemo }: { session: RiceSession; to?: string; nodeId?: string; card?: string; memo?: string }) {
  const navigate = useNavigate()
  const router = useRouter()
  // 个人和节点共用这一页。扫码是子路由，组件不换，填过的数量和留言还在。
  const personalScan = Boolean(useMatch({ from: '/me/grains_/send/scan', shouldThrow: false }))
  const nodeScan = Boolean(useMatch({ from: '/nodes_/$nodeId/grains_/send/scan', shouldThrow: false }))
  const scanning = nodeId ? nodeScan : personalScan
  const [identifier, setIdentifier] = useState(to ?? '')
  const [amount, setAmount] = useState('')
  const [memo, setMemo] = useState(initialMemo ?? '')
  const [recipient, setRecipient] = useState<RicePublicUser | null>(null)
  const [candidates, setCandidates] = useState<RicePublicUser[]>([])
  // 带 ?to= 进来时先显示「正在找这位伙伴…」，查完换成收件人卡片或退回输入框
  const [looking, setLooking] = useState(Boolean(to))
  const [confirming, setConfirming] = useState(false)
  const [receipt, setReceipt] = useState<GrainReceipt | null>(null)
  const [burstOrigin, setBurstOrigin] = useState<BurstOrigin | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // 18 批 A：送稻米时选徽章。专属徽章单选（默认黑猫），官方勋章多选（默认前 3 枚、最多 3 枚）
  const [selectedBadgeId, setSelectedBadgeId] = useState(DEFAULT_BADGE_ID)
  const [pickedOfficialIds, setPickedOfficialIds] = useState<string[] | null>(null)
  const [ownedBadges, setOwnedBadges] = useState<Badge[]>([])
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<number | null>(null)
  const recipientInput = useRef<HTMLInputElement>(null)
  const { toast, toastNode } = useToast()
  const pending = useRef(false)
  // 重试标识跟着送出的内容走:内容不变就复用,超时后再点确认也只会扣一次
  const requestIds = useRef(new Map<string, string>())
  const lookupVersion = useRef(0)
  const autoChecked = useRef('')
  const pendingLookup = useRef<{ identifier: string; request: Promise<TransferRecipients> } | null>(null)
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  // 回执出现时滚到顶，数额和入账动效才在视口里（12-A §4.2）
  useEffect(() => { if (receipt) window.scrollTo({ top: 0 }) }, [receipt])
  // 官方勋章只拉一次：送出人已获得的那些，失败就当没有，整行不显示、不影响送稻米
  const badgeIdentifier = session.user.handle || session.pds.did
  useEffect(() => {
    if (!badgeIdentifier) return
    let active = true
    void getUserBadges({ data: { identifier: badgeIdentifier } })
      .then((list) => { if (active) setOwnedBadges(list.filter((badge) => badge.awardedAt)) })
      .catch(() => { if (active) setOwnedBadges([]) })
    return () => { active = false }
  }, [badgeIdentifier])
  const current = () => mounted.current && readStoredSession()?.token === session.token
  const amountError = amount ? integerInputError(amount, '稻米数量', 1) : null
  // 填了且合法才是有效数额：按钮文案、胶囊选中都看它
  const amountValue = amount && !amountError ? Number(amount) : null
  const sendLabel = amountValue ? `送出 ${amountValue.toLocaleString('zh-CN')} 稻米` : '送出'
  // 18 批 A：默认附前 3 枚已获得的官方勋章；用户点过之后按用户选的走，最多 3 枚
  const pickedOfficial = pickedOfficialIds ?? ownedBadges.slice(0, OFFICIAL_BADGES_MAX).map((badge) => badge.id)
  const pickedBadges = ownedBadges.filter((badge) => pickedOfficial.includes(badge.id)).slice(0, OFFICIAL_BADGES_MAX)
  const toggleOfficial = (badgeId: string) => {
    if (pickedOfficial.includes(badgeId)) { setPickedOfficialIds(pickedOfficial.filter((id) => id !== badgeId)); return }
    if (pickedOfficial.length < OFFICIAL_BADGES_MAX) setPickedOfficialIds([...pickedOfficial, badgeId])
  }
  // 个人转账的回执可以复制一句感谢发回微信群；节点发放不涉及「我送的」，不提供
  const thanks = receipt && !nodeId ? thanksText({
    recipientName: receipt.to.nickname || receipt.to.handle,
    amount: receipt.amount,
    memo,
    senderName: session.user.nickname || session.user.handle,
    senderHandle: session.user.handle,
    recipientHandle: receipt.to.handle,
  }) : ''
  // 复制反馈在按钮上（12-A §6）：成功换字换图标，失败弹 toast
  const copyThanks = async () => {
    try {
      await navigator.clipboard.writeText(thanks)
      setCopied(true)
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000)
    } catch { setCopied(false); toast(COPY_FAILED, 'error') }
  }
  const changeIdentifier = (value: string) => {
    lookupVersion.current++
    autoChecked.current = ''
    setIdentifier(value); setRecipient(null); setCandidates([]); setError('')
  }
  // 「换一个」：收件人卡片退回输入框并聚焦，输入框里还是刚才的账号，改了再查
  const changeRecipient = () => {
    lookupVersion.current++
    autoChecked.current = identifier.trim()
    setRecipient(null); setCandidates([]); setError('')
    window.setTimeout(() => recipientInput.current?.focus(), 0)
  }
  // 点选候选人:输入框换成他的 handle,失焦时不再重查
  const pick = (user: RicePublicUser) => {
    lookupVersion.current++
    autoChecked.current = user.handle
    setIdentifier(user.handle); setRecipient(user); setCandidates([]); setError('')
  }
  const lookup = async (value: string): Promise<RicePublicUser | null> => {
    const query = value.trim()
    if (!query || !current()) return null
    if (recipient && query === identifier.trim()) return recipient
    const version = lookupVersion.current
    const request = pendingLookup.current?.identifier === query
      ? pendingLookup.current.request
      : findTransferRecipients({ data: { token: session.token, identifier: query } })
    pendingLookup.current = { identifier: query, request }
    setError('')
    try {
      const { exact, users } = await request
      if (!current() || version !== lookupVersion.current) return null
      if (!users.length) throw new Error('没找到这位伙伴，再核对一下账号。')
      if (!exact) { setRecipient(null); setCandidates(users); return null }
      const [user] = users
      if (!nodeId && user.did === session.pds.did) throw new Error('不能送给自己。')
      setRecipient(user)
      return user
    } catch (reason) {
      if (current() && version === lookupVersion.current) {
        setRecipient(null); setCandidates([])
        setError(errorMessage(reason, '没找到这位伙伴，再核对一下账号。'))
      }
      return null
    } finally {
      if (pendingLookup.current?.request === request) pendingLookup.current = null
      if (current()) setLooking(false)
    }
  }
  const autoCheck = (value: string) => {
    const query = value.trim()
    if (!query || autoChecked.current === query) return
    autoChecked.current = query
    void lookup(query)
  }
  useEffect(() => { if (to) { setLooking(true); autoCheck(to) } }, [to])
  const openScan = () => {
    if (nodeId) void navigate({ to: '/nodes/$nodeId/grains/send/scan', params: { nodeId } })
    else void navigate({ to: '/me/grains/send/scan', search: {} })
  }
  const receiveCode = (value: string) => {
    changeIdentifier(value); autoCheck(value)
    if (nodeId) void navigate({ to: '/nodes/$nodeId/grains/send', params: { nodeId } })
    else void navigate({ to: '/me/grains/send', search: {} })
  }
  const cancelConfirmation = () => {
    if (pending.current) return
    setConfirming(false); setError('')
  }
  const run = async () => {
    if (!current() || pending.current || !identifier.trim() || !amount || amountError) return
    pending.current = true; setBusy(true); setError('')
    try {
      if (!confirming) {
        const user = recipient ?? await lookup(identifier)
        if (user && current()) setConfirming(true)
      } else {
        const clientRequestId = requestIdFor(requestIds.current, `${recipient!.id}:${amount}:${memo.trim()}`)
        const result = await sendPersonalGrains({ data: { token: session.token, to: recipient!.id, amount: Number(amount), memo, clientRequestId, nodeId } })
        if (current()) { window.dispatchEvent(new Event('rice-changed')); setReceipt(result) }
      }
    } catch (reason) {
      if (current()) setError(confirming ? sendErrorMessage(reason, '送稻米失败。') : errorMessage(reason, '送稻米失败。'))
    } finally { pending.current = false; if (current()) setBusy(false) }
  }
  const done = () => void (nodeId ? navigate({ to: '/nodes/$nodeId/grains', params: { nodeId } }) : navigate({ to: '/me/grains' }))
  // 页头「‹ 送稻米」的返回：有上一页就回上一页；直接打开本页时回稻米记录（12-A §4.1）
  if (scanning) return <GrainScannerPage onRead={receiveCode} />
  const recipientName = recipient?.nickname || recipient?.handle || ''
  const showLooking = looking && !recipient && !confirming
  return <div className="page business-panel form-stack grain-send-page">
      {toastNode}
      {receipt ? <>
        <section className="xj-receipt xj-rise-in" role="status">
          <div className="xj-receipt__to"><Avatar name={recipientName || receipt.to.handle} src={recipient?.avatar?.url} />{nodeId ? '已发放给 ' : '已送给 '}{receipt.to.nickname || receipt.to.handle}</div>
          <ReceiptBadges badgeId={selectedBadgeId} badges={pickedBadges} />
          <GrainBurst amount={receipt.amount} origin={burstOrigin} />
          <p className="xj-receipt__meta xj-rise-in">{nodeId ? '已从节点账户支出' : '已记在 TA 的账上'}{receiptTime(receipt.inserted_at) ? ` · ${receiptTime(receipt.inserted_at)}` : ''}</p>
        </section>
        {thanks && <div className="xj-receipt__share">
          <p className="xj-field-label">发到群里，让 TA 知道：</p>
          <pre className="xj-copy-preview" data-copied={copied || undefined}>{thanks}</pre>
          <div className="xj-receipt-share-actions">
            <button type="button" className="xj-btn xj-btn--lg xj-btn--primary xj-btn--block xj-copy-btn" data-copied={copied || undefined} onClick={() => void copyThanks()}>
              {copied ? <Check key="ok" className="xj-copy-btn__check" strokeWidth={1.75} aria-hidden="true" /> : <Copy key="copy" strokeWidth={1.75} aria-hidden="true" />}
              {copied ? '已复制，去微信粘贴' : '复制给 TA'}
            </button>
            <ReceiptPosterButton data={{
              senderName: session.user.nickname || session.user.handle,
              senderAvatarUrl: session.user.avatar?.url ? publicAttachmentUrl(avatarUrl(session.user.avatar.url)) : null,
              recipientName: receipt.to.nickname || receipt.to.handle,
              recipientHandle: receipt.to.handle,
              recipientDid: receipt.to.did,
              amount: receipt.amount,
              memo,
              time: receipt.inserted_at,
              badgeId: selectedBadgeId,
            }} />
          </div>
          <span className="xj-sr-only" aria-live="polite">{copied ? '已复制' : ''}</span>
        </div>}
        {card && !nodeId
          // 回执「回到谢谢卡」走站内跳转，不整页刷新（A §5.6）
          ? <Link className="xj-btn xj-btn--secondary xj-btn--block" to="/thanks" search={{ sent: card }}>回到谢谢卡</Link>
          : <div className="xj-receipt__foot">
              {nodeId ? <Link className="xj-link" to="/nodes/$nodeId/grains" params={{ nodeId }}>查看节点稻米记录 ›</Link> : <Link className="xj-link" to="/me/grains">查看稻米记录 ›</Link>}
              <button type="button" className="xj-btn xj-btn--text" onClick={done}>完成</button>
            </div>}
      </> : <>
        <div className="xj-page-head">
          <h1>{nodeId ? '发放稻米' : '送稻米'}</h1>
        </div>
        <GrainBalance token={session.token} nodeId={nodeId} />
        <div className="xj-send-field">
          {showLooking
            ? <><p className="xj-field-label">送给谁</p><div className="xj-recipient xj-recipient--looking" role="status">正在找这位伙伴…</div></>
            : recipient
              ? <><p className="xj-field-label">送给谁</p><div className="xj-recipient xj-rise-in" role="status">
                  <span className="xj-recipient__avatar"><Avatar name={recipientName} src={recipient.avatar?.url} /></span>
                  <span className="xj-recipient__body"><span className="xj-recipient__name">{recipientName}</span><span className="xj-recipient__handle">@{recipient.handle}</span></span>
                  <button type="button" className="xj-btn xj-btn--text" disabled={busy} onClick={changeRecipient}>换一个</button>
                </div></>
              : <div className="grain-recipient-field">
                  <TextInput ref={recipientInput} label="送给谁" value={identifier} onChange={changeIdentifier} onBlur={() => autoCheck(identifier)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) autoCheck(identifier) }} description="填写手机号、邮箱、用户名、昵称或 DID。" isDisabled={busy || confirming} width="100%" />
                  <IconButton label="扫一扫" icon={<ScanLine size={22} />} variant="ghost" isDisabled={busy || confirming} onClick={openScan} />
                </div>}
        </div>
        {candidates.length > 0 && !confirming && <p className="muted">找到 {candidates.length} 位伙伴，点选要送的人：</p>}
        {candidates.length > 0 && !confirming && <div className="people-list grain-recipient-candidates" role="listbox" aria-label="选择送给谁">{candidates.map((user) => <button type="button" role="option" aria-selected={false} className="person-row search-person-row" key={user.id} disabled={busy} onClick={() => pick(user)}>
          <UserIdentity user={user} detail={<small>{user.did}</small>} />
        </button>)}</div>}
        {!confirming && error && <p className="inline-error" role="alert">{error}</p>}
        <div className="xj-send-field">
          <p className="xj-field-label" id="grain-amount-label">送多少稻米</p>
          <div className="xj-chip-row xj-chip-row--fill" role="group" aria-labelledby="grain-amount-label">
            {QUICK_AMOUNTS.map((value) => <button type="button" className="xj-chip xj-chip--amount" key={value} aria-pressed={value === amountValue} disabled={busy || confirming} onClick={() => setAmount(String(value))}>
              <span className="xj-grain-amount" role="img" aria-label={`${value} 稻米`}><span className="xj-grain-amount__num">{value}</span><Wheat className="xj-wheat" strokeWidth={1.75} aria-hidden="true" /></span>
            </button>)}
          </div>
          <input className="xj-amount-input" inputMode="numeric" placeholder="或者自己填" aria-labelledby="grain-amount-label" aria-invalid={amountError ? true : undefined} value={amount} onChange={(event) => setAmount(event.target.value)} disabled={busy || confirming} />
          {amountError && <p className="inline-error" role="alert">{amountError}</p>}
        </div>
        <div className="xj-send-field">
          {/* 16 批 4：信任留言胶囊，点了填进下面的留言框；空则直接填，非空追加在末尾 */}
          <div className="xj-memo-presets" role="group" aria-label="常用留言">
            {MEMO_PRESETS.map((preset) => <button type="button" className="xj-chip xj-chip--topic" key={preset} disabled={busy || confirming} onClick={() => setMemo(appendMemo(memo, preset))}>{preset}</button>)}
          </div>
          <TextArea label="留言" rows={3} value={memo} onChange={setMemo} isDisabled={busy || confirming} width="100%" isOptional />
          <p className="xj-field-note">这句话会显示在 TA 的主页。</p>
        </div>
        <BadgePicker
          badgeId={selectedBadgeId}
          onBadgeId={setSelectedBadgeId}
          owned={ownedBadges}
          picked={pickedOfficial}
          onToggleOfficial={toggleOfficial}
          disabled={busy || confirming}
        />
        {!confirming && <button type="button" className="xj-btn xj-btn--lg xj-btn--primary xj-btn--block" disabled={busy || !identifier.trim() || !amountValue} onClick={() => run()}>{sendLabel}</button>}
      </>}
    {confirming && recipient && !receipt && <DetailDialog title="确认送稻米" className="post-dialog business-dialog compose-close-dialog" onClose={cancelConfirmation}>
      <div className="business-panel form-stack">
        <div className="xj-confirm-to"><Avatar name={recipientName} src={recipient.avatar?.url} /><span className="xj-recipient__body"><span className="xj-recipient__name">{recipientName}</span><span className="xj-recipient__handle">@{recipient.handle}</span></span></div>
        <section className="xj-card xj-card--grain xj-confirm-amount">
          <div className="xj-confirm-amount__row"><span className="xj-confirm-amount__label">{nodeId ? '发放' : '送出'}</span><span className="xj-grain-amount xj-grain-amount--display" role="img" aria-label={`${amountValue} 稻米`}><span className="xj-grain-amount__num">{amountValue?.toLocaleString('zh-CN')}</span><Wheat className="xj-wheat" strokeWidth={1.75} aria-hidden="true" /></span></div>
          {memo.trim() && <p className="xj-confirm-amount__memo">留言：{memo.trim()}</p>}
        </section>
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="form-actions xj-confirm-actions">
          <button type="button" className="xj-btn xj-btn--lg xj-btn--secondary" disabled={busy} onClick={cancelConfirmation}>返回修改</button>
          {/* 记下按钮位置，关掉弹层后米粒仍从这里起飞（12-A §5.3） */}
          <button type="button" className="xj-btn xj-btn--lg xj-btn--primary" disabled={busy} onClick={(event) => { setBurstOrigin(originOf(event.currentTarget)); return run() }}>{busy ? '送出中…' : '确认送出'}</button>
        </div>
      </div>
    </DetailDialog>}
  </div>
}
