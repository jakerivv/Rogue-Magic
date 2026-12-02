import { useEffect, useMemo, useRef, useState } from 'react'
import { hash, resolveMystery, rollEncounter, rollMimic, treasureAmount, type EncounterPool } from './gameLogic'
import { createPlaneMap, iconFor, labelFor, type MapNode } from './mapGenerator'

const defaultSeed = '5839172046'
const radiusFor = (node: MapNode) => (node.row === 0 || node.row === 15 ? 18 : 10)
const nodeId = (node: MapNode) => `n${node.row}-${node.slot}`
const edgeId = (from: MapNode, to: MapNode) => `${nodeId(from)}>${nodeId(to)}`

type RewardKind = 'normal' | 'planeswalker'
type Modal =
  | { screen: 'simple'; title: string; result: string }
  | { screen: 'tavern' }
  | { screen: 'tavern-result'; result: string }
  | { screen: 'artifact'; title: string; treasure: number; mimic?: { encounter: string; key: string } }
  | { screen: 'shop'; title: string }
  | { screen: 'duel-intro'; title: string; encounter: string; reward: RewardKind; key: string }
  | { screen: 'duel-logic'; encounter: string; reward: RewardKind; key: string }
  | { screen: 'duel-outcome'; encounter: string; reward: RewardKind; key: string }
  | { screen: 'loot'; reward: RewardKind; treasure: number }
  | { screen: 'defeat' }

const shopOfferings = ['Creature', 'Creature', 'NP', 'NP', 'Enchant', 'Artifact Roll', 'Shop Artifact Roll', 'Secret Artifact', 'Banishment']

function randomSeed() {
  return Array.from({ length: 10 }, () => Math.floor(Math.random() * 10)).join('')
}

export default function App() {
  const [seed, setSeed] = useState(defaultSeed)
  const [activeSeed, setActiveSeed] = useState(defaultSeed)
  const [visited, setVisited] = useState<MapNode[]>([])
  const [takenEdges, setTakenEdges] = useState<string[]>([])
  const [normalEncounters, setNormalEncounters] = useState<string[]>([])
  const [planeswalkerEncounters, setPlaneswalkerEncounters] = useState<string[]>([])
  const [events, setEvents] = useState<string[]>([])
  const [modal, setModal] = useState<Modal | null>(null)
  const actionRef = useRef<HTMLButtonElement>(null)
  const map = useMemo(() => createPlaneMap(activeSeed), [activeSeed])
  const visitedIds = useMemo(() => new Set(visited.map(nodeId)), [visited])
  const takenEdgeIds = useMemo(() => new Set(takenEdges), [takenEdges])
  const currentNode = visited.at(-1)
  const routeComplete = currentNode?.type === 'boss'
  const availableNodeIds = useMemo(() => {
    if (modal || routeComplete) return new Set<string>()
    if (!currentNode) return new Set([nodeId(map.rows[0][0])])
    return new Set(map.edges.filter((edge) => edge.from.row === currentNode.row && edge.from.slot === currentNode.slot).map((edge) => nodeId(edge.to)))
  }, [currentNode, map, modal, routeComplete])

  useEffect(() => {
    actionRef.current?.focus()
  }, [modal])

  const resetCurrentMap = () => {
    setVisited([])
    setTakenEdges([])
    setNormalEncounters([])
    setPlaneswalkerEncounters([])
    setEvents([])
    setModal(null)
  }

  const generate = () => {
    setActiveSeed(seed.trim() || defaultSeed)
    resetCurrentMap()
  }

  const startNewRun = () => {
    const next = randomSeed()
    setSeed(next)
    setActiveSeed(next)
    resetCurrentMap()
  }

  const isValidNext = (node: MapNode) => !node.empty && availableNodeIds.has(nodeId(node))

  const openArtifact = (title: string, key: string) => {
    const treasure = treasureAmount(map.seed, key, 1, 3)
    const isMimic = hash(`${map.seed}:${key}:mimic-chance`) % 100 < 10
    setModal({ screen: 'artifact', title, treasure, mimic: isMimic ? { encounter: rollMimic(map.seed, key), key } : undefined })
  }

  const openNormalDuel = (key: string, title = 'Duel') => {
    const pool: EncounterPool = normalEncounters.length < 3 ? 'easy' : 'hard'
    const encounter = rollEncounter(map.seed, map.plane, pool, normalEncounters.length + 1, normalEncounters.slice(-2))
    setNormalEncounters((encounters) => [...encounters, encounter])
    setModal({ screen: 'duel-intro', title, encounter, reward: 'normal', key })
  }

  const openPlaneswalkerDuel = (key: string, title = 'Planeswalker Duel', encounter?: string) => {
    const result = encounter ?? rollEncounter(map.seed, map.plane, 'pw', planeswalkerEncounters.length + 1, planeswalkerEncounters.slice(-2))
    if (!encounter) setPlaneswalkerEncounters((encounters) => [...encounters, result])
    setModal({ screen: 'duel-intro', title, encounter: result, reward: 'planeswalker', key })
  }

  const visitNode = (node: MapNode) => {
    if (!isValidNext(node)) return
    if (currentNode) setTakenEdges((edges) => [...edges, edgeId(currentNode, node)])
    setVisited((nodes) => [...nodes, node])
    const key = nodeId(node)

    if (node.type === 'duel') return openNormalDuel(key)
    if (node.type === 'planeswalker') return openPlaneswalkerDuel(key)
    if (node.type === 'tavern') return setModal({ screen: 'tavern' })
    if (node.type === 'artifact') return openArtifact('Loot!', key)
    if (node.type === 'shop') return setModal({ screen: 'shop', title: 'Shop' })
    if (node.type === 'elder') return setModal({ screen: 'simple', title: map.elderDragon, result: 'Elder Dragon' })
    if (node.type === 'boss') return setModal({ screen: 'simple', title: map.boss, result: 'Boss' })

    const mystery = resolveMystery(map.seed, map.plane, key, events)
    if (mystery.kind === 'event') {
      setEvents((used) => [...used, mystery.event])
      setModal({ screen: 'simple', title: 'Mysterious Event!', result: mystery.event })
      return
    }
    if (mystery.kind === 'ambush') return openNormalDuel(key, 'Ambushed!')
    if (mystery.kind === 'loot') return openArtifact('Free Loot!', key)
    return setModal({ screen: 'shop', title: 'Black Market!' })
  }

  const resolveTriumph = (encounter: string, reward: RewardKind, key: string) => {
    const treasure = reward === 'normal'
      ? treasureAmount(map.seed, `${key}:${encounter}`, 1, 3)
      : treasureAmount(map.seed, `${key}:${encounter}`, 3, 5)
    setModal({ screen: 'loot', reward, treasure })
  }

  const runMessage = routeComplete
    ? 'Plane complete. Reset this map or begin a new run.'
    : !currentNode
      ? 'Select N0 to begin your route.'
      : 'Choose one of the glowing connected nodes.'

  const renderModal = () => {
    if (!modal) return null
    const continueButton = <button ref={actionRef} className="modal-action" type="button" onClick={() => setModal(null)}>Continue</button>

    switch (modal.screen) {
      case 'simple':
        return <><h2>{modal.title}</h2><p className="modal-result">{modal.result}</p><div className="modal-actions">{continueButton}</div></>
      case 'tavern':
        return <><h2>Tavern</h2><p className="modal-copy">How will you spend your respite?</p><div className="modal-actions split-actions"><button ref={actionRef} className="modal-action" type="button" onClick={() => setModal({ screen: 'tavern-result', result: 'Rest Successful!' })}>Rest</button><button className="modal-action" type="button" onClick={() => setModal({ screen: 'tavern-result', result: 'Upgrade Successful!' })}>Upgrade</button></div></>
      case 'tavern-result':
        return <><h2>Tavern</h2><p className="modal-result">{modal.result}</p><div className="modal-actions">{continueButton}</div></>
      case 'artifact':
        return <><h2>{modal.title}</h2><p className="modal-result">Random Artifact</p><p className="modal-copy">+{modal.treasure} Treasure!</p>{modal.mimic && <p className="mimic-warning">Mimic Encounter!</p>}<div className="modal-actions">{modal.mimic ? <button ref={actionRef} className="modal-action" type="button" onClick={() => openPlaneswalkerDuel(modal.mimic!.key, 'Mimic Encounter!', modal.mimic!.encounter)}>Start Duel</button> : continueButton}</div></>
      case 'shop':
        return <><h2>{modal.title}</h2><ul className="shop-list">{shopOfferings.map((offering, index) => <li key={`${offering}-${index}`}>{offering}</li>)}</ul><div className="modal-actions">{continueButton}</div></>
      case 'duel-intro':
        return <><h2>{modal.title}</h2><p className="modal-result">{modal.encounter}</p><div className="modal-actions"><button ref={actionRef} className="modal-action" type="button" onClick={() => setModal({ screen: 'duel-logic', encounter: modal.encounter, reward: modal.reward, key: modal.key })}>Start Duel</button></div></>
      case 'duel-logic':
        return <><h2>{modal.encounter} logic</h2><div className="modal-actions"><button ref={actionRef} className="modal-action" type="button" onClick={() => setModal({ screen: 'duel-outcome', encounter: modal.encounter, reward: modal.reward, key: modal.key })}>End Duel</button></div></>
      case 'duel-outcome':
        return <><h2>{modal.encounter}</h2><p className="modal-copy">Choose the outcome of this duel.</p><div className="modal-actions split-actions"><button ref={actionRef} className="modal-action defeat" type="button" onClick={() => setModal({ screen: 'defeat' })}>Defeat</button><button className="modal-action triumph" type="button" onClick={() => resolveTriumph(modal.encounter, modal.reward, modal.key)}>Triumph!</button></div></>
      case 'loot':
        return <><h2>Loot!</h2><ul className="loot-list"><li>+{modal.treasure} Treasure!</li><li>{modal.reward === 'normal' ? 'Normal Card Reward' : 'Planeswalker Card Reward'}</li>{modal.reward === 'planeswalker' && <li>Random Artifact</li>}</ul><div className="modal-actions">{continueButton}</div></>
      case 'defeat':
        return <><h2>You died</h2><p className="modal-copy">The plane will wait for another attempt.</p><div className="modal-actions"><button ref={actionRef} className="modal-action" type="button" onClick={startNewRun}>New Run</button></div></>
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div><p className="eyebrow">Rogue Magic</p><h1>{map.plane}</h1></div>
        <p className="run-meta">{map.elderDragon} · {map.boss}</p>
      </header>

      <section className="controls" aria-label="Map generation controls">
        <label><span>Run seed</span><input value={seed} maxLength={10} inputMode="numeric" aria-label="Run seed" onChange={(event) => setSeed(event.target.value.replace(/\D/g, ''))} onKeyDown={(event) => event.key === 'Enter' && generate()} /></label>
        <button type="button" className="primary" onClick={generate}>Generate plane</button>
        <button type="button" onClick={startNewRun}>Randomize seed</button>
        <button type="button" onClick={resetCurrentMap} disabled={visited.length === 0}>Reset current map</button>
      </section>

      <p className="guide" aria-live="polite">{runMessage}</p>

      <section className="map-frame" aria-label={`${map.plane} map generated from seed ${map.seed}`}>
        <svg viewBox="0 0 700 1300" aria-labelledby="map-title map-description">
          <title id="map-title">{map.plane} route map</title>
          <desc id="map-description">A branching route from N0 at the bottom to the boss at the top. Glowing nodes are selectable.</desc>
          <g className="routes">{map.edges.map((edge, index) => <line className={takenEdgeIds.has(edgeId(edge.from, edge.to)) ? 'taken-route' : ''} key={`${edgeId(edge.from, edge.to)}-${index}`} x1={edge.from.x} y1={edge.from.y - radiusFor(edge.from)} x2={edge.to.x} y2={edge.to.y + radiusFor(edge.to)} />)}</g>
          <g className="nodes">{map.rows.flat().filter((node) => !node.empty).map((node) => {
            const text = node.row === 0 ? map.elderDragon : node.row === 15 ? map.boss : iconFor[node.type]
            const detail = node.row === 0 ? map.elderDragon : node.row === 15 ? map.boss : labelFor[node.type]
            const isVisited = visitedIds.has(nodeId(node))
            const isAvailable = isValidNext(node)
            return <g key={nodeId(node)} className={`map-node ${isVisited ? 'visited' : ''} ${isAvailable ? 'available' : ''}`} role="button" tabIndex={0} aria-label={`N${node.row}: ${detail}${isAvailable ? ', available to select' : ''}`} onClick={() => visitNode(node)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); visitNode(node) } }}><title>N{node.row}: {detail}</title><circle className={`node ${node.type}`} cx={node.x} cy={node.y} r={radiusFor(node)} /><text x={node.x} y={node.y + 5}>{text}</text></g>
          })}</g>
        </svg>
      </section>

      {modal && <div className="modal-backdrop" role="presentation"><section className="encounter-modal" role="dialog" aria-modal="true" aria-label="Node result">{renderModal()}</section></div>}
    </main>
  )
}
