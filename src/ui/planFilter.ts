import type { PlanFacts } from '../drawing/planFacts'

/** '' leaves that one open. */
export interface PlanFilter {
  text: string
  style: string
  bedrooms: string
  people: string
}

export const NO_FILTER: PlanFilter = { text: '', style: '', bedrooms: '', people: '' }

const squash = (text: string) => text.toLowerCase().replace(/\s+/g, '')

/**
 * Every word typed has to be somewhere in `words`. A number keeps the word
 * after it, so "2 ห้องนอน" does not match a house that is 12 m long.
 */
export function matchesPlan(
  filter: PlanFilter,
  plan: { style: string; facts: PlanFacts; words: string },
): boolean {
  if (filter.style && filter.style !== plan.style) return false
  if (filter.bedrooms && Number(filter.bedrooms) !== plan.facts.bedrooms) return false
  if (filter.people && Number(filter.people) !== plan.facts.people) return false
  const hay = squash(plan.words)
  return filter.text
    .trim()
    .replace(/(\d)\s+(?=\D)/g, '$1')
    .split(/\s+/)
    .every((word) => hay.includes(squash(word)))
}
