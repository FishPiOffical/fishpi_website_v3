// 单岸两列三行。直道有两个方向，弯道从北东开始，依次顺时针转动。
export interface PostBank { entry: number; exit: number; tiles: string }
export const sides = ['NS', 'EW', 'NE', 'ES', 'SW', 'WN'] as const
export function turnPart(part: string) {
  return part === '0' ? '1' : part === '1' ? '0' : part === '5' ? '2' : String(Number(part) + 1)
}

const reverse = { W: 'E', E: 'W', N: 'S', S: 'N' } as const
type Side = keyof typeof reverse
function through(cell: number, part: string, enter: Side, exit: number) {
  const ends = sides[Number(part)]!
  const from = ends.indexOf(enter)
  if (from < 0) return null
  const out = ends[1 - from] as Side
  // 只有右边界上的指定出口才算接通，不能从行尾绕回下一行。
  if (out === 'E' && cell % 2 === 1) return cell === exit * 2 - 1 ? 'end' : null
  if (out === 'W' && cell % 2 === 0) return null
  const next = cell + { N: -2, S: 2, E: 1, W: -1 }[out]
  return next < 0 || next >= 6 ? null : { cell: next, enter: reverse[out] }
}

export function followRoad(board: PostBank, tiles = board.tiles) {
  const path: number[] = []
  let cursor: { cell: number; enter: Side } = { cell: (board.entry - 1) * 2, enter: 'W' }
  while (!path.includes(cursor.cell)) {
    const next = through(cursor.cell, tiles[cursor.cell]!, cursor.enter, board.exit)
    if (!next) break
    path.push(cursor.cell)
    if (next === 'end') return { path, connected: true }
    cursor = next
  }
  return { path, connected: false }
}

// 找到转动次数最少的可行走法。只提示下一格，不代替玩家转动或盖戳。
export function roadHint(board: PostBank, tiles = board.tiles) {
  type Hint = { cell: number; turns: number; part: string }
  let hint: Hint | undefined
  let best = Infinity
  function visit(cell: number, enter: Side, used: number, total: number, first?: Hint) {
    if ((used & (1 << cell)) || total >= best) return
    let part = tiles[cell]!
    const options = part < '2' ? 2 : 4
    for (let turns = 0; turns < options && total + turns < best; turns++, part = turnPart(part)) {
      const next = through(cell, part, enter, board.exit)
      if (!next) continue
      const move = first ?? (turns ? { cell, turns, part } : undefined)
      if (next === 'end') {
        best = total + turns
        hint = move
      } else visit(next.cell, next.enter, used | (1 << cell), total + turns, move)
    }
  }
  visit((board.entry - 1) * 2, 'W', 0, 0)
  return hint
}
