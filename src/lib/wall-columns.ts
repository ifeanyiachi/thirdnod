/**
 * Shares wall nods out over `count` columns, each to the shortest so far, so the newest sit along the
 * top. Earlier nods never move when more are added to the end of the list.
 * `offset` is the height already taken in the first two columns by the lead nod.
 */
export function wallColumns<T>(items: T[], count: number, heightOf: (item: T) => number, offset = 0): T[][] {
  const columns: T[][] = Array.from({ length: count }, () => [])
  const heights = columns.map((_, i) => (i < 2 ? offset : 0))
  for (const item of items) {
    const shortest = heights.indexOf(Math.min(...heights))
    columns[shortest]!.push(item)
    heights[shortest]! += heightOf(item)
  }
  return columns
}
