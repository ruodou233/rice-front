import { createFileRoute } from '@tanstack/react-router'

import { SharePage } from '~/features/baishitong/SharePage'

// 分享经验（13 批 3 §3.2）：mode 记住当前分段（voice / text）。
export const Route = createFileRoute('/alliance/baishitong/share')({
  validateSearch: (search: Record<string, unknown>): { mode?: 'voice' | 'text' } => ({
    mode: search.mode === 'voice' || search.mode === 'text' ? search.mode : undefined,
  }),
  component: ShareRoute,
})

function ShareRoute() {
  const { mode } = Route.useSearch()
  const navigate = Route.useNavigate()
  return <SharePage mode={mode ?? 'voice'} onMode={(next) => void navigate({ search: { mode: next }, replace: true })} />
}
