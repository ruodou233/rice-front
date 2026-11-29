import { Link } from '@tanstack/react-router'
import { BookOpen, FileText, Mic, SearchX, Square } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { useToast } from '~/components/Toast'
import type { Tip, Toolbox as ToolboxData } from '~/features/content/api'

import { WAVE } from './demo'
import { useLocalTips } from './local'
import { matchTips } from './match'
import { TipCard } from './TipCard'
import { Toolbox } from './Toolbox'

export type BaishitongSearch = { q?: string; cat?: string; tab?: string; new?: string }

const HOT = ['怎么办研学', '摊位费', '稻米怎么用', '群里没人说话']
const CATS = ['全部', '种植', '研学', '市集', '社群', '稻米']

function wave(count: number, sm: boolean) {
  return <span className={`xj-wave${sm ? ' xj-wave--sm' : ''}`} aria-hidden="true">
    {WAVE.h.slice(0, count).map((height, index) => <i key={index} style={{ '--h': height, '--d': `${WAVE.d[index]}ms`, '--w': `${WAVE.w[index]}ms` } as CSSProperties} />)}
  </span>
}

/** 百事通首页（13 批 3 §4.2）：顶部「百事通 / 工具箱」分段，问答框、常问胶囊、分类、经验卡列表与搜索态。 */
export function BaishitongPage({ tips, toolbox, search, onSearch }: {
  tips: Tip[]
  toolbox: ToolboxData
  search: BaishitongSearch
  onSearch: (patch: Partial<BaishitongSearch>) => void
}) {
  const [input, setInput] = useState(search.q ?? '')
  const [listening, setListening] = useState(false)
  const [arriveId, setArriveId] = useState(search.new ?? null)
  const debounceRef = useRef<number | null>(null)
  const { toast, toastNode } = useToast()

  const localTips = useLocalTips()
  const allTips = useMemo(() => [...localTips, ...tips], [localTips, tips])
  const q = (search.q ?? '').trim()
  const cat = search.cat ?? '全部'
  const tab = search.tab === 'tools' ? 'tools' : 'tips'

  // ?new=<id> 到达：新卡播 arrive，然后把 new 从地址去掉（§4.5，与谢谢卡 ?sent= 同写法）
  useEffect(() => {
    if (search.new) onSearch({ new: undefined })
  }, [search.new, onSearch])
  useEffect(() => () => { if (debounceRef.current) window.clearTimeout(debounceRef.current) }, [])

  const commit = (value: string) => onSearch({ q: value.trim() || undefined })
  const onInput = (value: string) => {
    setInput(value)
    if (debounceRef.current) window.clearTimeout(debounceRef.current)
    debounceRef.current = window.setTimeout(() => commit(value), 300)
  }
  const stopMic = () => { setListening(false); setInput('怎么办研学'); commit('怎么办研学') }
  const copyQuestion = async () => {
    try { await navigator.clipboard.writeText(q); toast('已复制，去群里粘贴吧') }
    catch { toast('没复制成功，长按文字手动复制', 'error') }
  }

  const pool = allTips.filter((tip) => cat === '全部' || tip.category === cat)

  let listArea: ReactNode
  if (q) {
    const { list, hits } = matchTips(q, pool)
    if (list.length) {
      listArea = <div className="xj-rise-in" key={q}>
        <p className="xj-result-head">「{q}」找到 {list.length} 条</p>
        <p className="xj-result-why">按{hits.map((hit) => `「${hit}」`).join('')}找的</p>
        <div className="xj-card-stack">{list.map(({ t, hits: entryHits }) => <TipCard key={t.id} tip={t} hits={entryHits} />)}</div>
        <div className="xj-nofind">
          <p>没找到想要的？</p>
          <div className="xj-two-btn">
            <button type="button" className="xj-btn xj-btn--secondary xj-btn--sm" onClick={() => void copyQuestion()}>复制问题去群里问</button>
            <Link className="xj-btn xj-btn--secondary xj-btn--sm" to="/compose" search={{ kind: 'task' }}>发个求助</Link>
          </div>
        </div>
      </div>
    } else {
      listArea = <div className="xj-empty xj-rise-in">
        <span className="xj-empty__icon"><SearchX strokeWidth={1.75} aria-hidden="true" /></span>
        <p className="xj-empty__title">百事通里还没有这方面的经验。</p>
        <p className="xj-empty__desc">把问题发到群里问问，有人答了，记得请 TA 来这里说一说。</p>
        <div className="xj-two-btn" style={{ width: '100%', marginTop: 12 }}>
          <button type="button" className="xj-btn xj-btn--secondary xj-btn--sm" onClick={() => void copyQuestion()}>复制问题去群里问</button>
          <Link className="xj-btn xj-btn--secondary xj-btn--sm" to="/compose" search={{ kind: 'task' }}>发个求助</Link>
        </div>
      </div>
    }
  } else {
    const nodes = new Set(allTips.map((tip) => tip.node.name)).size
    const sorted = [...pool].sort((a, b) => (Number(b.id.startsWith('local-')) - Number(a.id.startsWith('local-'))) || (Number(a.sample) - Number(b.sample)) || (b.useful - a.useful))
    listArea = sorted.length
      ? <>
        <div className="xj-card xj-card--tint xj-share-cta">
          <p>你也有好办法？说给大家听</p>
          <div className="xj-two-btn">
            <Link className="xj-btn xj-btn--primary" to="/alliance/baishitong/share" search={{ mode: 'voice' }}><Mic strokeWidth={1.75} aria-hidden="true" />说一说</Link>
            <Link className="xj-btn xj-btn--secondary" to="/alliance/baishitong/share" search={{ mode: 'text' }}><FileText strokeWidth={1.75} aria-hidden="true" />贴文章</Link>
          </div>
        </div>
        <p className="xj-stat-line">收了 {allTips.length} 条经验 · 来自 {nodes} 个节点</p>
        <div className="xj-card-stack">{sorted.map((tip) => <TipCard key={tip.id} tip={tip} arrive={tip.id === arriveId} />)}</div>
      </>
      : <div className="xj-empty">
        <span className="xj-empty__icon"><BookOpen strokeWidth={1.75} aria-hidden="true" /></span>
        <p className="xj-empty__title">这一类还没有经验。</p>
        <Link className="xj-btn xj-btn--secondary" to="/alliance/baishitong/share" search={{ mode: 'voice' }}>我来分享</Link>
      </div>
  }

  return <div className="page">
    <div className="xj-chip-row xj-chip-row--fill xj-bst-tabs" role="tablist">
      <button type="button" className="xj-chip" aria-current={tab === 'tips' ? 'page' : undefined} onClick={() => onSearch({ tab: undefined })}>百事通</button>
      <button type="button" className="xj-chip" aria-current={tab === 'tools' ? 'page' : undefined} onClick={() => onSearch({ tab: 'tools' })}>工具箱</button>
    </div>

    {tab === 'tools'
      ? <Toolbox toolbox={toolbox} />
      : <>
        <h1 className="xj-bst-head">遇到什么难处？</h1>
        {listening
          ? <div className="xj-ask-row">
            <div className="xj-ask-listen" role="status">{wave(5, true)}正在听…再点一下结束</div>
            <button type="button" className="xj-ask-mic" aria-label="结束" onClick={stopMic}><Square fill="currentColor" strokeWidth={1.75} aria-hidden="true" /></button>
          </div>
          : <div className="xj-ask-row">
            <input className="xj-input" type="search" placeholder="比如：第一次接研学团要准备啥" value={input} aria-label="输入问题"
              onChange={(event) => onInput(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { if (debounceRef.current) window.clearTimeout(debounceRef.current); commit(event.currentTarget.value) } }} />
            <button type="button" className="xj-ask-mic" aria-label="说一句" onClick={() => setListening(true)}><Mic strokeWidth={1.75} aria-hidden="true" /></button>
          </div>}
        <p className="xj-bst-label">大家常问</p>
        <div className="xj-chip-row">
          {HOT.map((topic) => <button key={topic} type="button" className="xj-chip xj-chip--topic" onClick={() => { setInput(topic); commit(topic) }}>#{topic}</button>)}
        </div>
        <div className="xj-chip-row" style={{ marginTop: 10 }}>
          {CATS.map((value) => <button key={value} type="button" className="xj-chip" aria-pressed={cat === value} onClick={() => onSearch({ cat: value === '全部' ? undefined : value })}>{value}</button>)}
        </div>
        {listArea}
      </>}
    {toastNode}
  </div>
}
