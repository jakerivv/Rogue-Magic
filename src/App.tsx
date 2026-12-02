import { useEffect, useMemo, useRef, useState } from 'react'
import { createPlaneMap, iconFor, labelFor, type MapNode } from './mapGenerator'

const radiusFor = (node: MapNode) => (node.row === 0 || node.row === 15 ? 18 : 10)
const nodeId = (node: MapNode) => `n${node.row}-${node.slot}`
const edgeId = (from: MapNode, to: MapNode) => `${nodeId(from)}>${nodeId(to)}`
const defaultSeed = '5839172046'

type EncounterPool = 'easy' | 'hard' | 'pw'
type Popup = { title: string; result: string; detail: string }

function randomSeed() {
  return Array.from({ length: 10 }, () => Math.floor(Math.random() * 10)).join('')
}

function hash(text: string) {
  let value = 2166136261
  for (const character of text) {
    value ^= character.charCodeAt(0)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

function rollEncounter(seed: string, plane: 'Plane1' | 'Plane2', pool: EncounterPool, rollIndex: number, recent: string[]) {
  const prefix = plane === 'Plane1' ? 'p1' : 'p2'
  const size = pool === 'easy' ? 4 : pool === 'hard' ? 10 : 3
  for (let attempt = 0; attempt < size; attempt++) {
    const number = (hash(`${seed}:${prefix}:${pool}:${rollIndex}:${attempt}`) % size) + 1
    const candidate = `${prefix}${pool}${number}`
    if (!recent.includes(candidate)) return candidate
  }
  return `${prefix}${pool}1`
}

export default function App() {
  const [seed, setSeed] = useState(defaultSeed)
  const [activeSeed, setActiveSeed] = useState(defaultSeed)
  const [visited, setVisited] = useState<MapNode[]>([])
  const [takenEdges, setTakenEdges] = useState<string[]>([])
  const [normalEncounters, setNormalEncounters] = useState<string[]>([])
  const [planeswalkerEncounters, setPlaneswalkerEncounters] = useState<string[]>([])
  const [popup, setPopup] = useState<Popup | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const map = useMemo(() => createPlaneMap(activeSeed), [activeSeed])
  const visitedIds = useMemo(() => new Set(visited.map(nodeId)), [visited])
  const takenEdgeIds = useMemo(() => new Set(takenEdges), [takenEdges])
  const currentNode = visited.at(-1)
  const routeComplete = currentNode?.type === 'boss'
  const availableNodeIds = useMemo(() => {
    if (popup || routeComplete) return new Set<string>()
    if (!currentNode) return new Set([nodeId(map.rows[0][0])])
    return new Set(map.edges.filter((edge) => edge.from.row === currentNode.row && edge.from.slot === currentNode.slot).map((edge) => nodeId(edge.to)))
  }, [currentNode, map, popup, routeComplete])

  useEffect(() => {
    if (!popup) return
    closeButtonRef.current?.focus()
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPopup(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [popup])

  const resetCurrentMap = () => {
    setVisited([])
    setTakenEdges([])
    setNormalEncounters([])
    setPlaneswalkerEncounters([])
    setPopup(null)
  }

  const generate = () => {
    setActiveSeed(seed.trim() || defaultSeed)
    resetCurrentMap()
  }

  const randomize = () => {
    const next = randomSeed()
    setSeed(next)
    setActiveSeed(next)
    resetCurrentMap()
  }

  const isValidNext = (node: MapNode) => {
    return !node.empty && availableNodeIds.has(nodeId(node))
  }

  const visitNode = (node: MapNode) => {
    if (!isValidNext(node)) return
    if (currentNode) setTakenEdges((edges) => [...edges, edgeId(currentNode, node)])
    setVisited((nodes) => [...nodes, node])

    if (node.type === 'duel') {
      const pool: EncounterPool = normalEncounters.length < 3 ? 'easy' : 'hard'
      const result = rollEncounter(map.seed, map.plane, pool, normalEncounters.length + 1, normalEncounters.slice(-2))
      setNormalEncounters((encounters) => [...encounters, result])
      setPopup({ title: pool === 'easy' ? 'Easy pool encounter' : 'Hard pool encounter', result, detail: pool === 'easy' ? 'One of your first three normal encounters.' : 'A later normal encounter for this plane.' })
      return
    }

    if (node.type === 'planeswalker') {
      const result = rollEncounter(map.seed, map.plane, 'pw', planeswalkerEncounters.length + 1, planeswalkerEncounters.slice(-2))
      setPlaneswalkerEncounters((encounters) => [...encounters, result])
      setPopup({ title: 'Planeswalker encounter', result, detail: 'A planeswalker has stepped into your path.' })
      return
    }

    if (node.type === 'elder') {
      setPopup({ title: 'Elder Dragon', result: map.elderDragon, detail: 'The first choice is yours.' })
      return
    }

    if (node.type === 'boss') {
      setPopup({ title: 'Boss', result: map.boss, detail: 'You have reached the end of this plane.' })
      return
    }

    setPopup({ title: labelFor[node.type], result: labelFor[node.type], detail: 'Your route continues when you are ready.' })
  }

  const runMessage = routeComplete
    ? 'Plane complete. Reset to walk this seed again.'
    : !currentNode
      ? 'Your route is waiting. Select N0 to begin.'
      : `At N${currentNode.row}. Choose one of the glowing connected nodes.`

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
          <span>Run seed</span>
          <input value={seed} maxLength={10} inputMode="numeric" aria-label="Run seed" onChange={(event) => setSeed(event.target.value.replace(/\D/g, ''))} onKeyDown={(event) => event.key === 'Enter' && generate()} />
        </label>
        <button type="button" className="primary" onClick={generate}>Generate plane</button>
        <button type="button" onClick={randomize}>Randomize seed</button>
        <button type="button" onClick={resetCurrentMap} disabled={visited.length === 0}>Reset current map</button>
      </section>

      <section className="run-status" aria-live="polite" aria-label="Run status">
        <p>{runMessage}</p>
        <p className="run-counts">Normal encounters: {normalEncounters.length} · Planeswalkers: {planeswalkerEncounters.length}</p>
      </section>

      <section className="map-frame" aria-label={`${map.plane} map generated from seed ${map.seed}`}>
        <svg viewBox="0 0 700 1300" aria-labelledby="map-title map-description">
          <title id="map-title">{map.plane} route map</title>
          <desc id="map-description">A branching route from N0 at the bottom to the boss at the top. Glowing nodes are selectable.</desc>
          <g className="routes">
            {map.edges.map((edge, index) => (
              <line className={takenEdgeIds.has(edgeId(edge.from, edge.to)) ? 'taken-route' : ''} key={`${edge.from.row}-${edge.from.slot}-${edge.to.row}-${edge.to.slot}-${index}`} x1={edge.from.x} y1={edge.from.y - radiusFor(edge.from)} x2={edge.to.x} y2={edge.to.y + radiusFor(edge.to)} />
            ))}
          </g>
          <g className="nodes">
            {map.rows.flat().filter((node) => !node.empty).map((node) => {
              const text = node.row === 0 ? map.elderDragon : node.row === 15 ? map.boss : iconFor[node.type]
              const detail = node.row === 0 ? map.elderDragon : node.row === 15 ? map.boss : labelFor[node.type]
              const isVisited = visitedIds.has(nodeId(node))
              const isAvailable = isValidNext(node)
              return (
                <g key={nodeId(node)} className={`map-node ${isVisited ? 'visited' : ''} ${isAvailable ? 'available' : ''}`} role="button" tabIndex={0} aria-label={`N${node.row}: ${detail}${isAvailable ? ', available to select' : ''}`} onClick={() => visitNode(node)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); visitNode(node) } }}>
                  <title>N{node.row}: {detail}</title>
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
          <section className="encounter-modal" role="dialog" aria-modal="true" aria-labelledby="encounter-title" aria-describedby="encounter-detail">
            <button ref={closeButtonRef} className="close-button" type="button" aria-label="Close encounter popup" onClick={() => setPopup(null)}>×</button>
            <p className="eyebrow">Node resolved</p>
            <h2 id="encounter-title">{popup.title}</h2>
            <p className="encounter-result">{popup.result}</p>
            <p id="encounter-detail" className="modal-detail">{popup.detail}</p>
          </section>
        </div>
      )}
    </main>
  )
}
