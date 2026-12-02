export type NodeType = 'elder' | 'duel' | 'mystery' | 'shop' | 'planeswalker' | 'tavern' | 'artifact' | 'boss'

export type MapNode = {
  row: number
  slot: number
  x: number
  y: number
  type: NodeType
  empty: boolean
}

export type MapEdge = { from: MapNode; to: MapNode }

export type PlaneMap = {
  seed: string
  plane: 'Plane1' | 'Plane2'
  elderDragon: string
  boss: string
  rows: MapNode[][]
  edges: MapEdge[]
}

const widths = [1, 3, 4, 5, 5, 6, 6, 7, 6, 6, 5, 5, 4, 4, 3, 1]
const restricted = new Set<NodeType>(['shop', 'tavern', 'planeswalker'])
const earlyOptions: [NodeType, number][] = [['duel', 50], ['mystery', 40], ['shop', 10]]
const rowSixOptions: [NodeType, number][] = [['duel', 47], ['mystery', 37], ['shop', 10], ['planeswalker', 3], ['tavern', 3]]
const lateOptions: [NodeType, number][] = [['duel', 30], ['mystery', 30], ['shop', 10], ['planeswalker', 20], ['tavern', 10]]

function hash(text: string) {
  let value = 2166136261
  for (const character of text) {
    value ^= character.charCodeAt(0)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

function seededRandom(seed: string) {
  let state = hash(seed)
  return () => {
    state += 0x6d2b79f5
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function point(row: number, slot: number) {
  const top = 60
  const bottom = 1240
  const y = bottom - row * ((bottom - top) / 15)
  const count = widths[row]
  const x = count === 1 ? 350 : 55 + slot * (590 / (count - 1))
  return { x, y }
}

function weightedPick(random: () => number, options: readonly [NodeType, number][]) {
  let roll = random() * options.reduce((total, [, weight]) => total + weight, 0)
  for (const [type, weight] of options) {
    roll -= weight
    if (roll <= 0) return type
  }
  return options.at(-1)![0]
}

function activeNodes(row: MapNode[]) {
  return row.filter((node) => !node.empty)
}

function incomingTypes(rows: MapNode[][], rowIndex: number, slot: number) {
  if (rowIndex === 0) return [] as NodeType[]
  const previous = activeNodes(rows[rowIndex - 1])
  const current = activeNodes(rows[rowIndex])
  const currentIndex = current.findIndex((node) => node.slot === slot)
  if (currentIndex < 0) return [] as NodeType[]

  const baseParent = Math.min(previous.length - 1, Math.floor(currentIndex * previous.length / current.length))
  const coveredParents = new Set(Array.from({ length: current.length }, (_, index) => Math.min(previous.length - 1, Math.floor(index * previous.length / current.length))))
  const sources = [baseParent]

  previous.forEach((_, sourceIndex) => {
    const fallback = Math.min(current.length - 1, Math.floor(sourceIndex * current.length / previous.length))
    if (!coveredParents.has(sourceIndex) && fallback === currentIndex) sources.push(sourceIndex)
  })

  return [...new Set(sources)].map((source) => previous[source].type)
}

function nodeType(row: number, parents: NodeType[], random: () => number, avoidNext: NodeType[] = []): NodeType {
  if (row === 0) return 'elder'
  if (row === 1) return 'duel'
  if (row === 7) return 'artifact'
  if (row === 14) return 'tavern'
  if (row === 15) return 'boss'

  let type: NodeType
  do {
    type = weightedPick(random, row === 6 ? rowSixOptions : row <= 6 ? earlyOptions : lateOptions)
  } while (restricted.has(type) && (parents.includes(type) || avoidNext.includes(type)))
  return type
}

function connectRows(from: MapNode[], to: MapNode[]) {
  const edges: MapEdge[] = []
  const coveredSources = new Set<number>()
  to.forEach((target, targetIndex) => {
    const source = from[Math.min(from.length - 1, Math.floor(targetIndex * from.length / to.length))]
    coveredSources.add(source.slot)
    edges.push({ from: source, to: target })
  })
  from.forEach((source, sourceIndex) => {
    if (coveredSources.has(source.slot)) return
    const target = to[Math.min(to.length - 1, Math.floor(sourceIndex * to.length / from.length))]
    edges.push({ from: source, to: target })
  })
  return edges
}

function routeFromStart(rows: MapNode[][], edges: MapEdge[]) {
  const route: MapNode[] = [activeNodes(rows[0])[0]]
  while (route.at(-1)!.row < rows.length - 1) {
    const current = route.at(-1)!
    const next = edges.find((edge) => edge.from.row === current.row && edge.from.slot === current.slot)?.to
    if (!next) break
    route.push(next)
  }
  return route
}

function nodeKey(node: MapNode) {
  return `${node.row}-${node.slot}`
}

function routeAvoiding(rows: MapNode[][], edges: MapEdge[], excluded: Set<string>) {
  const visit = (node: MapNode): MapNode[] | null => {
    if (excluded.has(nodeKey(node))) return null
    if (node.row === rows.length - 1) return [node]
    for (const edge of edges) {
      if (edge.from.row !== node.row || edge.from.slot !== node.slot) continue
      const tail = visit(edge.to)
      if (tail) return [node, ...tail]
    }
    return null
  }
  return visit(activeNodes(rows[0])[0])
}

export function createPlaneMap(seed: string): PlaneMap {
  const normalizedSeed = seed.trim() || '5839172046'
  const random = seededRandom(normalizedSeed)
  const hasFourPlaneswalkerRoute = seededRandom(`${normalizedSeed}:planeswalker-route`)() < 0.5
  const hasFourTavernRoute = seededRandom(`${normalizedSeed}:tavern-route`)() < 0.5
  const plane = random() < 0.5 ? 'Plane1' : 'Plane2'
  const elderDragon = `ED${1 + Math.floor(random() * 5)}`
  const boss = `${plane === 'Plane1' ? 'Boss1' : 'Boss2'}${random() < 0.5 ? 'A' : 'B'}`

  const rows = widths.map((width, row) => Array.from({ length: width }, (_, slot) => ({ row, slot, type: 'duel' as NodeType, empty: false, ...point(row, slot) })))

  for (let row = 2; row <= 13; row++) {
    rows[row].forEach((node) => { node.empty = random() < 0.2 })
    while (activeNodes(rows[row]).length < 2) {
      const empty = rows[row].filter((node) => node.empty)
      empty[Math.floor(random() * empty.length)].empty = false
    }
  }

  let emptyCount = rows.slice(2, 14).flat().filter((node) => node.empty).length
  while (emptyCount < 8) {
    const eligible = rows.slice(2, 14).flat().filter((node) => !node.empty && activeNodes(rows[node.row]).length > 2)
    if (!eligible.length) break
    eligible[Math.floor(random() * eligible.length)].empty = true
    emptyCount++
  }

  rows.forEach((row, rowIndex) => {
    row.forEach((node) => {
      if (!node.empty) node.type = nodeType(rowIndex, incomingTypes(rows, rowIndex, node.slot), random, rowIndex === 13 ? ['tavern'] : [])
    })
  })

  const edges = rows.slice(0, -1).flatMap((row, index) => connectRows(activeNodes(row), activeNodes(rows[index + 1])))
  const guaranteedRoute = routeFromStart(rows, edges)
  const guaranteedPlaneswalkerRows = hasFourPlaneswalkerRoute ? [6, 8, 10, 12] : [8, 10, 12]

  guaranteedRoute.forEach((node) => {
    if (guaranteedPlaneswalkerRows.includes(node.row)) {
      node.type = 'planeswalker'
    } else if (node.type === 'planeswalker' && guaranteedPlaneswalkerRows.some((row) => Math.abs(row - node.row) === 1)) {
      node.type = 'duel'
    }
  })

  const protectedPlaneswalkers = new Set(guaranteedRoute.filter((node) => guaranteedPlaneswalkerRows.includes(node.row)).map(nodeKey))
  const guaranteedTavernRoute = routeAvoiding(rows, edges, protectedPlaneswalkers)
  const guaranteedTavernRows = hasFourTavernRoute ? [6, 8, 10, 12] : [8, 10, 12]

  if (guaranteedTavernRoute) {
    guaranteedTavernRoute.forEach((node) => {
      if (guaranteedTavernRows.includes(node.row)) {
        node.type = 'tavern'
      } else if (node.type === 'tavern' && guaranteedTavernRows.some((row) => Math.abs(row - node.row) === 1)) {
        node.type = 'duel'
      }
    })
  }

  return { seed: normalizedSeed, plane, elderDragon, boss, rows, edges }
}

export const iconFor: Record<NodeType, string> = { elder: 'ED', duel: 'D', mystery: '?', shop: '$', planeswalker: 'PW', tavern: 'T', artifact: 'AC', boss: 'B' }
export const labelFor: Record<NodeType, string> = { elder: 'Elder Dragon', duel: 'Duel', mystery: 'Mystery', shop: 'Shop', planeswalker: 'Planeswalker Duel', tavern: 'Tavern', artifact: 'Artifact Chest', boss: 'Boss' }
