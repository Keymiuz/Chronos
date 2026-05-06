import { describe, expect, it } from 'vitest'
import { generateWorldMap } from '@/engine/map'
import { createCivilizationRoster } from '@/engine/world'

describe('generateWorldMap', () => {
  it('creates a 20x20 map and seeds starting territories for each civilization', () => {
    const roster = createCivilizationRoster(6)
    const map = generateWorldMap(12345, roster)

    expect(map).toHaveLength(400)

    for (const civilization of roster) {
      const territories = map.filter((tile) => tile.controlledBy === civilization.id)
      expect(territories.length).toBeGreaterThanOrEqual(3)
    }
  })
})
