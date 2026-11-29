import { createFileRoute } from '@tanstack/react-router'
import { SendGrainPage } from '~/features/grains/PersonalGrainActions'

// to：收件人账号；card：谢谢卡 id（12-A §4.0），有值时回执上多一个「回到谢谢卡」；memo：预填留言（13 批 3，百事通「这条有用，送稻米」）。空串、非字符串一律当作没有。
export const Route = createFileRoute('/me/grains_/send')({
  validateSearch: (search: Record<string, unknown>): { to?: string; card?: string; memo?: string } => {
    const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : undefined
    return { to: text(search.to), card: text(search.card), memo: text(search.memo) }
  },
  component: () => { const { to, card, memo } = Route.useSearch(); return <SendGrainPage to={to} card={card} memo={memo} /> },
})
