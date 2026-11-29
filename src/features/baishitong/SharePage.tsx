import { Link } from '@tanstack/react-router'
import { FileText, Mic, Square } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'

import nodesProfile from '~/content/nodes-profile.json'
import type { Tip } from '~/features/content/api'

import { DEMO_ARTICLE, DEMO_TRANSCRIPT, DEMO_VOICE_TIP, WAVE } from './demo'
import { baishitongStore } from './local'
import { draftFromArticle, type TipDraft } from './match'
import { TipCard } from './TipCard'

const NODE_OPTIONS = [...(nodesProfile as { nodes: { name: string }[] }).nodes.map((node) => node.name), '示例节点']

function wave(count: number, sm: boolean) {
  return <span className={`xj-wave${sm ? ' xj-wave--sm' : ''}`} aria-hidden="true">
    {WAVE.h.slice(0, count).map((height, index) => <i key={index} style={{ '--h': height, '--d': `${WAVE.d[index]}ms`, '--w': `${WAVE.w[index]}ms` } as CSSProperties} />)}
  </span>
}

type VoiceState = 'idle' | 'listening' | 'done'

/** 分享经验（13 批 3 §4.5）：说一说（演示道具）/ 贴文章，两种方式都落到同一张经验卡草稿，改完装订进内存数组。没有「发到广场」（§2.1 删改）。 */
export function SharePage({ mode, onMode }: { mode: 'voice' | 'text'; onMode: (mode: 'voice' | 'text') => void }) {
  const [voice, setVoice] = useState<VoiceState>('idle')
  const [draft, setDraft] = useState<TipDraft | null>(null)
  const [bound, setBound] = useState(false)
  const [binding, setBinding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [newId, setNewId] = useState<string | null>(null)

  // 贴文章表单
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [link, setLink] = useState('')
  const [nodeName, setNodeName] = useState('示例节点')

  useEffect(() => {
    setVoice('idle'); setDraft(null); setBound(false); setBinding(false); setEditing(false); setNewId(null)
    setTitle(''); setBody(''); setLink(''); setNodeName('示例节点')
  }, [mode])

  const finishVoice = () => {
    setVoice('done'); setDraft({ ...DEMO_VOICE_TIP }); setBound(false); setBinding(false); setEditing(false); setNewId(null)
  }
  const digest = () => {
    setDraft(draftFromArticle({ title, body, link: link || undefined, node: nodeName }))
    setBound(false); setBinding(false); setEditing(false); setNewId(null)
  }
  const bind = () => {
    if (!draft || bound) return
    const id = `local-${Date.now()}`
    baishitongStore.addTip({ ...draft, id })
    setNewId(id); setBound(true); setBinding(true); setEditing(false)
  }

  return <div className="page">
    <div className="xj-chip-row xj-chip-row--fill xj-bst-tabs" role="tablist">
      <button type="button" className="xj-chip" aria-current={mode === 'voice' ? 'page' : undefined} onClick={() => onMode('voice')}><Mic strokeWidth={1.75} aria-hidden="true" />说一说</button>
      <button type="button" className="xj-chip" aria-current={mode === 'text' ? 'page' : undefined} onClick={() => onMode('text')}><FileText strokeWidth={1.75} aria-hidden="true" />贴文章</button>
    </div>

    {mode === 'voice'
      ? voice === 'idle'
        ? <>
          <h2 className="xj-share-head">说说你的办法，我们帮你整理成一张经验卡</h2>
          <div className="xj-card xj-card--tint xj-share-tips">
            <p>可以这样说：</p>
            <p>· 遇到了什么难处</p>
            <p>· 你们是怎么做的，一步一步说</p>
            <p>· 什么情况下管用，什么情况不管用</p>
          </div>
          <div className="xj-voice" data-state="idle">
            <button type="button" className="xj-voice__mic" aria-label="开始说" onClick={() => setVoice('listening')}><Mic strokeWidth={1.75} aria-hidden="true" /></button>
            <p className="xj-voice__hint">点一下，开始说</p>
          </div>
        </>
        : voice === 'listening'
          ? <>
            <div className="xj-voice xj-rise-in" data-state="listening" style={{ marginTop: 24 }}>
              <button type="button" className="xj-voice__mic" aria-label="说完了" onClick={finishVoice}><Square fill="currentColor" strokeWidth={1.75} aria-hidden="true" /></button>
              {wave(13, false)}
              <p className="xj-voice__hint" role="status"><span className="xj-voice__dot" />正在听，说完点下面的按钮</p>
            </div>
            <div style={{ marginTop: 28 }}>
              <button type="button" className="xj-btn xj-btn--primary xj-btn--lg xj-btn--block" onClick={finishVoice}>说完了</button>
              <div className="xj-center"><button type="button" className="xj-btn xj-btn--text" onClick={() => { setVoice('idle'); setDraft(null) }}>重新说</button></div>
            </div>
          </>
          : <>
            <div className="xj-section-title"><h2>听到的话</h2></div>
            <div className="xj-card xj-transcript">{DEMO_TRANSCRIPT.map((line, index) => <p key={index} style={{ '--delay': `${index * 600}ms` } as CSSProperties}>「{line}」</p>)}</div>
            <div className="xj-thinking" aria-hidden="true"><i /><i /><i />正在整理成经验卡</div>
            <div className="xj-staged" style={{ '--delay': '2800ms' } as CSSProperties}>
              <div className="xj-section-title" style={{ marginTop: 12 }}><h2>整理好了，看看对不对</h2></div>
              <DraftSection draft={draft} bound={bound} binding={binding} editing={editing} newId={newId} onEdit={() => setEditing((value) => !value)} onBind={bind} onUpdate={setDraft} />
            </div>
          </>
      : <>
        <div className="xj-form-row"><p className="xj-field-label">标题</p><input className="xj-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：我们怎么把研学课程卖给学校" /></div>
        <div className="xj-form-row"><p className="xj-field-label">正文</p><textarea className="xj-input" rows={8} value={body} onChange={(event) => setBody(event.target.value)} placeholder="把公众号文章、群里的长消息贴进来就行" /></div>
        <div className="xj-form-row"><p className="xj-field-label">原文链接（可不填）</p><input className="xj-input" type="url" value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://" /></div>
        <div className="xj-form-row"><p className="xj-field-label">属于哪个节点</p><select className="xj-input" value={nodeName} onChange={(event) => setNodeName(event.target.value)}>{NODE_OPTIONS.map((name) => <option key={name}>{name}</option>)}</select></div>
        <div className="xj-fill-row"><button type="button" className="xj-btn xj-btn--text" onClick={() => { setTitle(DEMO_ARTICLE.title); setBody(DEMO_ARTICLE.body); setLink(''); setNodeName('示例节点') }}>填入示例文章</button></div>
        <button type="button" className="xj-btn xj-btn--primary xj-btn--lg xj-btn--block" disabled={!title.trim() || !body.trim()} onClick={digest}>整理成经验卡</button>
        {(!title.trim() || !body.trim()) && <p className="xj-field-note xj-center">标题和正文都要填</p>}
        {draft && <div className="xj-rise-in">
          <div className="xj-section-title" style={{ marginTop: 24 }}><h2>整理好了，看看对不对</h2></div>
          <DraftSection draft={draft} bound={bound} binding={binding} editing={editing} newId={newId} onEdit={() => setEditing((value) => !value)} onBind={bind} onUpdate={setDraft} />
        </div>}
      </>}
  </div>
}

function DraftSection({ draft, bound, binding, editing, newId, onEdit, onBind, onUpdate }: {
  draft: TipDraft | null
  bound: boolean
  binding: boolean
  editing: boolean
  newId: string | null
  onEdit: () => void
  onBind: () => void
  onUpdate: (draft: TipDraft) => void
}) {
  if (!draft) return null
  const tip: Tip = { ...draft, id: '' }
  return <>
    <TipCard tip={tip} variant="draft" bound={bound} binding={binding} />
    {bound
      ? <div className="xj-rise-in" style={{ animationDelay: '450ms' }}>
        <p className="xj-bound-note">已收进百事通，别的节点搜{draft.tags.slice(0, 2).map((tag) => `「${tag}」`).join('')}就能看到</p>
        <div className="xj-btn-stack"><Link className="xj-btn xj-btn--primary xj-btn--block" to="/alliance/baishitong" search={{ new: newId ?? undefined }}>回百事通看看</Link></div>
      </div>
      : <>
        {editing && <div className="xj-edit-form xj-rise-in">
          <p className="xj-field-label">问题</p>
          <input className="xj-input" value={draft.question} onChange={(event) => onUpdate({ ...draft, question: event.target.value })} />
          <p className="xj-field-label" style={{ marginTop: 14 }}>做法（一行一步）</p>
          <textarea className="xj-input" rows={5} value={draft.steps.join('\n')} onChange={(event) => onUpdate({ ...draft, steps: event.target.value.split('\n').filter((line) => line.trim()) })} />
          <p className="xj-field-label" style={{ marginTop: 14 }}>适用条件</p>
          <input className="xj-input" value={draft.fit} onChange={(event) => onUpdate({ ...draft, fit: event.target.value })} />
          <p className="xj-field-label" style={{ marginTop: 14 }}>所属节点</p>
          <select className="xj-input" value={draft.node.name} onChange={(event) => onUpdate({ ...draft, node: { id: null, name: event.target.value } })}>{NODE_OPTIONS.map((name) => <option key={name}>{name}</option>)}</select>
          <p className="xj-field-label" style={{ marginTop: 14 }}>标签（空格分开）</p>
          <input className="xj-input" value={draft.tags.join(' ')} onChange={(event) => onUpdate({ ...draft, tags: event.target.value.split(/\s+/).filter(Boolean) })} />
          <p className="xj-field-label" style={{ marginTop: 14 }}>分享人</p>
          <input className="xj-input" value={draft.author.name} onChange={(event) => onUpdate({ ...draft, author: { ...draft.author, name: event.target.value } })} />
        </div>}
        <div className="xj-two-btn" style={{ marginTop: 14 }}>
          <button type="button" className="xj-btn xj-btn--secondary" onClick={onEdit}>{editing ? '改好了' : '改一改'}</button>
          <button type="button" className="xj-btn xj-btn--primary" onClick={onBind}>收进百事通</button>
        </div>
      </>}
  </>
}
