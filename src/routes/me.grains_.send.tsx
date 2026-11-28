import { createFileRoute } from '@tanstack/react-router'
import { SendGrainPage } from '~/features/grains/PersonalGrainActions'

// to：收件人账号；card：谢谢卡 id（12-A §4.0），有值时回执上多一个「回到谢谢卡」。空串、非字符串一律当作没有。
export const Route = createFileRoute('/me/grains_/send')({
  validateSearch: (search: Record<string, unknown>): { to?: string; card?: string } => {
    const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : undefined
    return { to: text(search.to), card: text(search.card) }
  },
  component: () => { const { to, card } = Route.useSearch(); return <SendGrainPage to={to} card={card} /> },
})
