import { createFileRoute, redirect } from '@tanstack/react-router'

import { loadDaily, loadDailyDates } from '~/features/content/api'
import { latestDailyDate } from '~/features/daily/format'

// /daily 不带日期：直接跳到最新一期（B §3.5）。一份日报都没有就回广场。
export const Route = createFileRoute('/daily/')({
  beforeLoad: () => {
    const days = loadDailyDates().flatMap((date) => { const day = loadDaily(date); return day ? [day] : [] })
    const latest = latestDailyDate(days)
    throw redirect(latest ? { to: '/daily/$date', params: { date: latest } } : { to: '/' })
  },
})
