import { expect, it } from 'vitest'

import { loadCoop, loadCoopEvent, loadDaily, loadDailyDates, loadHelp, loadThanks, loadVendors } from './api'

const PHONE_RE = /(^|[^\d])1[3-9]\d{9}([^\d]|$)/
const everyString = (value: unknown, into: string[] = []): string[] => {
  if (typeof value === 'string') into.push(value)
  else if (Array.isArray(value)) value.forEach((item) => everyString(item, into))
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => everyString(item, into))
  return into
}

it('lists daily dates newest first and reads one day with refs and counts', () => {
  const dates = loadDailyDates()
  expect(dates).toContain('2026-11-27')
  expect(dates).toEqual([...dates].sort().reverse())
  const daily = loadDaily('2026-11-27')
  expect(daily).not.toBeNull()
  expect(daily!.overview.intro).toContain('2 个节点有动态')
  expect(daily!.segments.map((segment) => segment.node.name)).toEqual(['云南云丰耕乡', '广州国仁绿洲农场', '黑客松现场'])
  expect(daily!.counts).toEqual({ segments: 3, items: 9 })
  expect(daily!.refs.events.map((event) => event.id)).toEqual(['3mxxknqqt7ox3', '3n2ugixk4kvae', '3myfc7ugvozap'])
  expect(daily!.refs.tasks[0].id).toBe('3n37ajtiye2ae')
  const itemsWithRef = daily!.segments.flatMap((segment) => segment.items).filter((item) => item.ref)
  expect(daily!.refs.thanks[0].id).toBe('c-af6e3c25')
  expect(itemsWithRef.every((item) => [...daily!.refs.events, ...daily!.refs.tasks, ...daily!.refs.thanks].some((ref) => ref.id === item.ref!.id))).toBe(true)
})

it('returns an empty daily for 10-31 and null for a missing or malformed date', () => {
  const empty = loadDaily('2026-10-31')
  expect(empty?.empty).toBe(true)
  expect(empty?.segments).toEqual([])
  expect(empty?.counts).toEqual({ segments: 0, items: 0 })
  expect(empty?.ledger).toBeUndefined()
  expect(loadDaily('1999-01-01')).toBeNull()
  expect(loadDaily('not-a-date')).toBeNull()
})

it('returns 8 real and 4 sample thanks cards; samples use sample- handles', () => {
  const cards = loadThanks()
  expect(cards.filter((card) => !card.sample)).toHaveLength(8)
  const samples = cards.filter((card) => card.sample)
  expect(samples).toHaveLength(4)
  for (const card of samples) {
    if (card.helper_handle) expect(card.helper_handle.startsWith('sample-')).toBe(true)
  }
  expect(samples.map((card) => [card.state, card.helper_handle !== null, card.impact !== null])).toEqual([
    ['confirmed', true, false], ['confirmed', false, false], ['pending', true, false], ['confirmed', true, true],
  ])
  expect(cards.every((card) => typeof card.action === 'string' && card.evidence.length > 0)).toBe(true)
})

it('returns 2 real and 2 sample help items', () => {
  const items = loadHelp()
  expect(items.filter((item) => !item.sample)).toHaveLength(2)
  expect(items.filter((item) => item.sample)).toHaveLength(2)
  expect(items.filter((item) => item.sample).every((item) => item.handle.startsWith('sample-'))).toBe(true)
  expect(items.every((item) => item.draft.rewardAmount > 0 && item.ask.length > 0)).toBe(true)
})

it('returns two sample coop events, one in progress and one fully funded', () => {
  const events = loadCoop()
  expect(events).toHaveLength(2)
  expect(events.every((event) => event.sample)).toBe(true)
  const raised = (event: typeof events[number]) => event.pledges.filter((pledge) => pledge.state === 'confirmed').reduce((sum, pledge) => sum + pledge.amount, 0)
  expect(events.filter((event) => raised(event) >= event.target)).toHaveLength(1)
  expect(events.filter((event) => raised(event) < event.target)).toHaveLength(1)
  expect(loadCoopEvent('sample-coop-dongji')).toBe(events[0])
  expect(loadCoopEvent('nope')).toBeNull()
})

it('returns six sample vendors plus the heaosi partner', () => {
  const vendors = loadVendors()
  expect(vendors).toHaveLength(7)
  expect(vendors.filter((vendor) => vendor.sample)).toHaveLength(6)
})

it('carries no 11-digit mobile numbers in any content data', () => {
  const all = [...loadDailyDates().flatMap((date) => everyString(loadDaily(date))), ...everyString(loadThanks()), ...everyString(loadHelp()), ...everyString(loadCoop()), ...everyString(loadVendors())]
  expect(all.filter((value) => PHONE_RE.test(value))).toEqual([])
})
