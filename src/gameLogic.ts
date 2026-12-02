export type EncounterPool = 'easy' | 'hard' | 'pw'
export type MysteryKind = 'ambush' | 'loot' | 'shop' | 'event'
export type MysteryResolution = { kind: 'ambush' | 'loot' | 'shop' } | { kind: 'event'; event: string }

export function hash(text: string) {
  let value = 2166136261
  for (const character of text) {
    value ^= character.charCodeAt(0)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

export function pickNumber(seed: string, key: string, count: number, attempt = 0) {
  return (hash(`${seed}:${key}:${attempt}`) % count) + 1
}

export function rollEncounter(seed: string, plane: 'Plane1' | 'Plane2', pool: EncounterPool, rollIndex: number, recent: string[]) {
  const prefix = plane === 'Plane1' ? 'p1' : 'p2'
  const size = pool === 'easy' ? 4 : pool === 'hard' ? 10 : 3
  for (let attempt = 0; attempt < size; attempt++) {
    const candidate = `${prefix}${pool}${pickNumber(seed, `${prefix}:${pool}:${rollIndex}`, size, attempt)}`
    if (!recent.includes(candidate)) return candidate
  }
  return `${prefix}${pool}1`
}

export function rollMimic(seed: string, nodeKey: string) {
  return `mimic${pickNumber(seed, `${nodeKey}:mimic`, 3)}`
}

export function treasureAmount(seed: string, key: string, minimum: number, maximum: number) {
  return minimum + (hash(`${seed}:${key}:treasure`) % (maximum - minimum + 1))
}

function mysteryKind(seed: string, nodeKey: string, attempt: number): MysteryKind {
  const roll = hash(`${seed}:${nodeKey}:mystery:${attempt}`) % 100
  if (roll < 30) return 'ambush'
  if (roll < 45) return 'loot'
  if (roll < 60) return 'shop'
  return 'event'
}

export function resolveMystery(seed: string, plane: 'Plane1' | 'Plane2', nodeKey: string, usedEvents: string[]): MysteryResolution {
  for (let attempt = 0; attempt < 32; attempt++) {
    const kind = mysteryKind(seed, nodeKey, attempt)
    if (kind !== 'event') return { kind } as const
    if (usedEvents.length < 5) {
      const prefix = plane === 'Plane1' ? 'p1' : 'p2'
      for (let eventAttempt = 0; eventAttempt < 5; eventAttempt++) {
        const event = `${prefix}event${pickNumber(seed, `${nodeKey}:event`, 5, eventAttempt)}`
        if (!usedEvents.includes(event)) return { kind, event } as const
      }
    }
  }
  return { kind: 'ambush' } as const
}
