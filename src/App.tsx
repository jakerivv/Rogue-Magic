import { useMemo, useState } from 'react'
import { createPlaneMap, iconFor, labelFor, type MapNode } from './mapGenerator'

const radiusFor = (node: MapNode) => (node.row === 0 || node.row === 15 ? 18 : 10)

function randomSeed() {
  return Array.from({ length: 10 }, () => Math.floor(Math.random() * 10)).join('')
}

const nodeId = (node: MapNode) => `n${node.row}-${node.slot}`
const edgeId = (from: MapNode, to: MapNode) => `${nodeId(from)}>${nodeId(to)}`

function hash(text: string) {
  let value = 2166136261
  for (const character of text) {
    value ^= character.charCodeAt(0)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

function rollEncounter(seed: string, plane: 'Plane1' | 'Plane2', pool: 'easy' | 'hard' | 'pw', rollIndex: number, recent: string[]) {
  const prefix = plane === 'Plane1' ? 'p1' : 'p2'
  const size = pool === 'easy' ? 4 : pool === 'hard' ? 10 : 3
  let candidate = ''
  for (let attempt = 0; attempt < size * 2; attempt++) {
    const number = (hash(`${seed}:${prefix}:${pool}:${rollIndex}:${attempt}`) % size) + 1
    candidate = `${prefix}${pool}${number}`
    if (!recent.includes(candidate)) return candidate
  }
  return candidate
}

type Popup = { title: string; result: string }

export default function App() {
  const [seed, setSeed] = useState('5839172046')
  const [activeSeed, setActiveSeed] = useState('5839172046')
  const [visited, setVisited] = useState<MapNode[]>([])
  const [takenEdges, setTakenEdges] = useState<string[]>([])
  const [normalEncounters, setNormalEncounters] = useState<string[]>([])
  const [planeswalkerEncounters, setPlaneswalkerEncounters] = useState<string[]>([])
  const [popup, setPopup] = useState<Popup | null>(null)
  const map = useMemo(() => createPlaneMap(activeSeed), [activeSeed])

  const resetCurrentMap = () => {
    setVisited([])
    setTakenEdges([])
    setNormalEncounters([])
    setPlaneswalkerEncounters([])
    setPopup(null)
  }
  const generate = () => {
    setActiveSeed(seed || '5839172046')
    resetCurrentMap()
  }
  const randomize = () => {
    const next = randomSeed()
    setSeed(next)
    setActiveSeed(next)
    resetCurrentMap()
  }

  const isValidNext = (node: MapNode) => {
    if (node.empty) return false
    if (visited.length === 0) return node.row === 0
    const current = visited.at(-1)!
    return node.row === current.row + 1 && map.edges.some((edge) => edge.from.row === current.row && edge.from.slot === current.slot && edge.to.row === node.row && edge.to.slot === node.slot)
  }

  const popupFor = (node: MapNode): Popup => {
    if (node.type === 'duel') {
      const pool = normalEncounters.length < 3 ? 'easy' : 'hard'
      const result = rollEncounter(map.seed, map.plane, pool, normalEncounters.length + 1, normalEncounters.slice(-2))
      setNormalEncounters((current) => [...current, result])
      return { title: pool === 'easy' ? 'Easy pool encounter' : 'Hard pool encounter', result }
    }
    if (node.type === 'planeswalker') {
      const result = rollEncounter(map.seed, map.plane, 'pw', planeswalkerEncounters.length + 1, planeswalkerEncounters.slice(-2))
      setPlaneswalkerEncounters((current) => [...current, result])
      return { title: 'Planeswalker encounter', result }
    }
    if (node.type === 'elder') return { title: 'Elder Dragon', result: map.elderDragon }
    if (node.type === 'boss') return { title: 'Boss', result: map.boss }
    return { title: labelFor[node.type], result: labelFor[node.type] }
  }

  const selectNode = (node: MapNode) => {
    if (!isValidNext(node)) return
    const current = visited.at(-1)
    if (current) setTakenEdges((edges) => [...edges, edgeId(current, node)])
    setVisited((current) => [...current, node])
    setPopup(popupFor(node))
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Rogue Magic</p>
          <h1>{map.plane}</h1>
        </div>
        <p className="run-meta">{map.elderDragon} · {map.boss}</p>
      </header>

      <section className="controls" aria-label="Map generation controls">
        <label>
          <span>Seed</span>
          <input value={seed} maxLength={10} inputMode="numeric" onChange={(event) => setSeed(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && generate()} />
        </label>
        <button type="button" className="primary" onClick={generate}>Generate map</button>
        <button type="button" onClick={randomize}>Randomize seed</button>
        <button type="button" onClick={resetCurrentMap}>Reset current map</button>
      </section>

      <p className="guide">Select N0 to begin. Only linked nodes one row higher can be selected; Reset keeps this seed and clears your route.</p>

      <section className="map-frame" aria-label={`${map.plane} map generated from seed ${map.seed}`}>
        <svg viewBox="0 0 700 1300" role="img" aria-label="A branching Rogue Magic plane map">
          <g className="routes">
            {map.edges.map((edge, index) => (
              <line className={takenEdges.includes(edgeId(edge.from, edge.to)) ? 'taken-route' : ''} key={`${edge.from.row}-${edge.from.slot}-${edge.to.row}-${edge.to.slot}-${index}`} x1={edge.from.x} y1={edge.from.y - radiusFor(edge.from)} x2={edge.to.x} y2={edge.to.y + radiusFor(edge.to)} />
            ))}
          </g>
          <g className="nodes">
            {map.rows.flat().filter((node) => !node.empty).map((node) => {
              const text = node.row === 0 ? map.elderDragon : node.row === 15 ? map.boss : iconFor[node.type]
              const detail = node.row === 0 ? map.elderDragon : node.row === 15 ? map.boss : labelFor[node.type]
              const isVisited = visited.some((visitedNode) => nodeId(visitedNode) === nodeId(node))
              const isAvailable = isValidNext(node)
              return (
                <g key={`${node.row}-${node.slot}`} className={`map-node ${isVisited ? 'visited' : ''} ${isAvailable ? 'available' : ''}`} role="button" tabIndex={0} aria-label={`N${node.row}: ${detail}${isAvailable ? ', available to select' : ''}`} onClick={() => selectNode(node)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectNode(node) } }}>
                  <title>{detail}</title>
                  <circle className={`node ${node.type}`} cx={node.x} cy={node.y} r={radiusFor(node)} />
                  <text x={node.x} y={node.y + 5}>{text}</text>
                </g>
              )
            })}
          </g>
        </svg>
      </section>

      {popup && (
        <div className="modal-backdrop" role="presentation">
          <section className="encounter-modal" role="dialog" aria-modal="true" aria-labelledby="encounter-title">
            <button className="close-button" type="button" aria-label="Close encounter popup" onClick={() => setPopup(null)}>×</button>
            <p className="eyebrow">Node selected</p>
            <h2 id="encounter-title">{popup.title}</h2>
            <p className="encounter-result">{popup.result}</p>
          </section>
        </div>
      )}
    </main>
  )
}
