import { ImageDown, LoaderCircle } from 'lucide-react'
import { useRef, useState } from 'react'
import QRCode from 'react-qr-code'

import { useToast } from '~/components/Toast'
import type { Daily } from '~/features/content/api'

import { POSTER_FAIL, posterQrUrl, savePoster } from './poster'
import './poster.css'

/**
 * 14 批 3a：日报底部「保存图片」。点一下生成 1080 宽竖版长图直接下载，不做预览层（那是 3b）。
 * 二维码渲染在页面里一个不占位的 hidden div 里，生成时把它的 <svg> 交给 poster.ts 合成。
 */
export function PosterButton({ day }: { day: Daily }) {
  const [busy, setBusy] = useState(false)
  const { toast, toastNode } = useToast()
  const qrRef = useRef<HTMLDivElement>(null)

  const save = async () => {
    const svg = qrRef.current?.querySelector('svg')
    if (!svg) { toast(POSTER_FAIL, 'error'); return }
    setBusy(true)
    try { await savePoster(day, svg) } catch { toast(POSTER_FAIL, 'error') } finally { setBusy(false) }
  }

  return <>
    <button
      type="button"
      className="xj-btn xj-btn--primary xj-btn--lg xj-poster-btn"
      disabled={busy}
      aria-busy={busy ? 'true' : undefined}
      onClick={() => void save()}
    >
      {busy
        ? <LoaderCircle className="xj-poster-spin" strokeWidth={1.75} aria-hidden="true" />
        : <ImageDown strokeWidth={1.75} aria-hidden="true" />}
      {busy ? '正在生成…' : '保存图片'}
    </button>
    <div className="xj-sr-only" aria-hidden="true" ref={qrRef}>
      <QRCode value={posterQrUrl()} level="M" size={288} fgColor="#173D2F" bgColor="#FFFFFF" />
    </div>
    {toastNode}
  </>
}
