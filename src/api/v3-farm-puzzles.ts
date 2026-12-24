import { count, flag, gameData, invalid, label, list, option, row } from './town-game'
import { quantities, starterIds, type SeedCounts } from './v3-farm-mix'
import type { Crop } from './v3-farm'

export const goals = ['cost', 'time', 'land'] as const
export type PuzzleGoal = typeof goals[number]
export type PuzzleSeed = typeof starterIds[number]

// 预览和读回校验都只用本次目录里的标价和基础时长，不考虑库存、浇水或季节。
export function measure(crops: Crop[], counts: SeedCounts) {
  let cost = 0, time = 0, land = 0, value = 0, kinds = 0
  for (const crop of crops) {
    const n = counts[crop.id]
    if (!n) continue
    cost += n * crop.buy
    value += n * crop.sell
    time = Math.max(time, crop.minutes)
    land += n
    kinds++
  }
  return { cost, time, land, value, kinds }
}

export function changes(start: SeedCounts, counts: SeedCounts) {
  return starterIds.reduce((sum, id) => sum + Math.max(0, (start[id] ?? 0) - (counts[id] ?? 0)), 0)
}

function question(data: Record<string, unknown>, crops: Crop[]) {
  const goal = option(data.goal, goals)
  const start = quantities(data.start, starterIds, 6, true)
  const original = measure(crops, start)
  const min = goal === 'land' ? 4 : 1
  const target = count(data.target, min, original[goal] - 1)
  if (data.answer === null) {
    if (data.best !== undefined) return invalid()
    return { start, goal, target, answer: null, best: null }
  }
  const answer = quantities(data.answer, starterIds, 6, goal !== 'land')
  const score = measure(crops, answer)
  if (changes(start, answer) > 2 || score.kinds < Math.min(3, original.kinds)
    || score.value * 5 < original.value * 4 || score[goal] > target) return invalid()
  return { start, goal, target, answer, best: count(data.best, min, score[goal]) }
}
export type Puzzle = ReturnType<typeof question>

function practice(value: unknown, crops: Crop[]) {
  const data = row(value)
  const task = question(data, crops)
  const hint = option(data.hint, starterIds)
  const total = count(data.total, 1)
  if (!task.start[hint]) return invalid()
  return { ...task, hint, total, number: count(data.number, 1, total), completed: flag(data.completed) }
}
function post(value: unknown, crops: Crop[]) {
  if (value === null) return null
  const data = row(value)
  const task = question(data, crops)
  if (!task.answer || measure(crops, task.answer)[task.goal] !== task.target) return invalid()
  return { ...task, shared: flag(data.shared) }
}

export function decodeFarmPuzzles(value: unknown, crops: Crop[], plots: number) {
  const data = row(value)
  const exercises = list(data.practice, goals.length, goals.length).map(item => practice(item, crops))
  const pending = list(data.pending, plots).map(n => count(n, 1, 6))
  if (new Set(exercises.map(e => e.goal)).size !== goals.length || pending.reduce((a, b) => a + b, 0) > plots
    || starterIds.some(id => !crops.some(c => c.id === id && c.plots === 6))) return invalid()
  const sources = list(data.sources, 11).map(value => {
    const item = row(value)
    const choices = list(item.goals, goals.length, 1).map(g => option(g, goals))
    if (new Set(choices).size !== choices.length) return invalid()
    return { counts: quantities(item.counts, starterIds, 6, true), goals: choices }
  })
  return { sources, practice: exercises, pending, post: post(data.post, crops) }
}
export type FarmPuzzles = ReturnType<typeof decodeFarmPuzzles>

export async function getFarmChallenges(page: number, crops: Crop[]) {
  count(page, 1, 100000)
  const state = await gameData('farm', '/challenges?p=' + page)
  if (state.page !== page) return invalid()
  const items = list(state.items, 12).map(value => {
    const data = row(value)
    const ownerId = label(data.ownerId, 19), issue = label(data.issue, 36)
    if (!/^[1-9][0-9]{0,18}$/.test(ownerId) ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(issue)) return invalid()
    return { ownerId, issue, name: label(data.name, 256), ...question(data, crops) }
  })
  const more = flag(state.more)
  if (new Set(items.map(i => i.ownerId)).size !== items.length || new Set(items.map(i => i.issue)).size !== items.length
    || (more && (items.length !== 12 || page === 100000))) return invalid()
  return { page, more, items }
}
export type ChallengePage = Awaited<ReturnType<typeof getFarmChallenges>>
