import { createFileRoute } from '@tanstack/react-router'

import { listCoop } from '~/features/content/api'
import { CoopList } from '~/features/events/CoopPage'

// 共创列表（12 §4.2⑥、D §4.2）：数据是打包进来的 content/coop.json，loader 里取一次；
// 静态 JSON，不写加载和出错态，只有空状态（D §6.2）。
export const Route = createFileRoute('/events_/coop/')({
  loader: () => listCoop(),
  component: CoopListRoute,
})

function CoopListRoute() {
  return <CoopList events={Route.useLoaderData()} />
}
