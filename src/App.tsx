import { useMemo, useState } from 'react'
import { createPlaneMap, iconFor, labelFor, type MapNode } from './mapGenerator'

const radiusFor = (node: MapNode) => (node.row === 0 || node.row === 15 ? 18 : 10)

function randomSeed() {
  return Array.from({ length: 10 }, () => Math.floor(Math.random() * 10)).join('')
}

export default function App() {
  const [seed, setSeed] = useState('5839172046')
  const [activeSeed, setActiveSeed] = useState('5839172046')
  const map = useMemo(() => createPlaneMap(activeSeed), [activeSeed])

  const generate = () => setActiveSeed(seed || '5839172046')
  const randomize = () => {
    const next = randomSeed()
    setSeed(next)
    setActiveSeed(next)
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
      </section>

      <p className="guide">Start at the bottom. Every path rises one row at a time toward the boss.</p>

      <section className="map-frame" aria-label={`${map.plane} map generated from seed ${map.seed}`}>
        <svg viewBox="0 0 700 1300" role="img" aria-label="A branching Rogue Magic plane map">
          <g className="routes">
            {map.edges.map((edge, index) => (
              <line key={`${edge.from.row}-${edge.from.slot}-${edge.to.row}-${edge.to.slot}-${index}`} x1={edge.from.x} y1={edge.from.y - radiusFor(edge.from)} x2={edge.to.x} y2={edge.to.y + radiusFor(edge.to)} />
            ))}
          </g>
          <g className="nodes">
            {map.rows.flat().filter((node) => !node.empty).map((node) => {
              const text = node.row === 0 ? map.elderDragon : node.row === 15 ? map.boss : iconFor[node.type]
              const detail = node.row === 0 ? map.elderDragon : node.row === 15 ? map.boss : labelFor[node.type]
              return (
                <g key={`${node.row}-${node.slot}`}>
                  <title>{detail}</title>
                  <circle className={`node ${node.type}`} cx={node.x} cy={node.y} r={radiusFor(node)} />
                  <text x={node.x} y={node.y + 5}>{text}</text>
                </g>
              )
            })}
          </g>
        </svg>
      </section>
    </main>
  )
}
