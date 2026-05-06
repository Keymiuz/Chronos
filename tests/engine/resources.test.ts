import { describe, expect, it } from 'vitest'
import { applyResourceTick, getPopulationConsumption, getTradeIncome } from '@/engine/resources'
import { createCivilizationRoster, createInitialWorld } from '@/engine/world'
import { generateWorldMap } from '@/engine/map'

describe('resource rules', () => {
  it('uses stable food consumption and trade income constants', () => {
    expect(getPopulationConsumption(100)).toBe(5)
    expect(getTradeIncome(2)).toBe(10)
  })

  it('does not compound terrain military bonuses every turn', () => {
    const roster = createCivilizationRoster(4)
    let world = createInitialWorld(generateWorldMap(2026, roster), roster)
    const civilizationId = roster[0].id

    world.civilizations[civilizationId].resources.military = 100
    world.civilizations[civilizationId].military.strength = 100

    world = applyResourceTick(world)
    world = applyResourceTick(world)

    expect(world.civilizations[civilizationId].resources.military).toBe(100)
    expect(world.civilizations[civilizationId].military.strength).toBe(100)
  })
})
