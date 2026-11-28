import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'

import { EXCHANGE_TAB_ORDER, ExchangePage, ExchangeSkeleton, firstExchangeTabWithItems, getExchangeData, type ExchangeTab } from '~/features/alliance/ExchangePage'

// 稻米能换什么（12 §4.2⑤、D §3）：活动 / 商品 / 任务取线上真实数据，摊位读 vendors.json，在 loader 里一次取齐。
// tab：地址参数记住当前栏（D §3.1），取值 events / goods / tasks / stalls；不带参数默认「活动」，
// 但活动栏为空时落到第一个有内容的栏（活动 → 商品 → 任务 → 摊位），并把 tab 补进地址，刷新不回空栏。
export const Route = createFileRoute('/alliance/exchange')({
  validateSearch: (search: Record<string, unknown>): { tab?: ExchangeTab } => ({
    tab: typeof search.tab === 'string' && (EXCHANGE_TAB_ORDER as readonly string[]).includes(search.tab)
      ? search.tab as ExchangeTab
      : undefined,
  }),
  loader: () => getExchangeData(),
  // 默认 defaultPendingMs 是 Infinity（router.tsx），会把旧页面留到数据回来；这里立即画骨架（D §6.1）。
  pendingMs: 0,
  pendingComponent: ExchangeSkeleton,
  component: ExchangeRoute,
})

function ExchangeRoute() {
  const data = Route.useLoaderData()
  const { tab } = Route.useSearch()
  const navigate = Route.useNavigate()
  const router = useRouter()
  // 地址没带 tab：先按第一个有内容的栏显示；只要不是四栏全空，就把 tab 补进地址（replace，
  // 不产生历史；补完后 tab 有值，effect 不再触发，不会循环）。
  const fallback = tab ? null : firstExchangeTabWithItems(data)
  useEffect(() => {
    if (fallback) void navigate({ search: { tab: fallback }, replace: true })
  }, [fallback, navigate])
  return <ExchangePage
    data={data}
    tab={tab ?? fallback ?? 'events'}
    onTabChange={(next) => void navigate({ search: { tab: next }, replace: true })}
    onRetry={() => void router.invalidate()}
  />
}
