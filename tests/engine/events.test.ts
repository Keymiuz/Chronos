import { describe, expect, it } from 'vitest'
import { applyActiveEvents, applyInjectedEvent, createWorldEvent } from '@/engine/events'
import { generateWorldMap } from '@/engine/map'
import { createCivilizationRoster, createInitialWorld, setRelation } from '@/engine/world'

describe('world events', () => {
  it('applies gold rush as a regional gold multiplier for controlled tiles', () => {
    const roster = createCivilizationRoster(4)
    const world = createInitialWorld(generateWorldMap(2026, roster), roster)
    const civilization = world.civilizations[roster[0].id]
    const goldTile = world.map.find(
      (tile) => tile.controlledBy === civilization.id && (tile.resourceBonus.gold ?? 0) > 0,
    )
    const targetTile = goldTile ?? world.map.find((tile) => tile.controlledBy === civilization.id)

    expect(targetTile).toBeDefined()

    const startingGold = civilization.resources.gold
    const event = createWorldEvent(
      {
        type: 'gold_rush',
        target: null,
        payload: { tileIds: [targetTile!.id], goldGain: 20 },
        description: 'Gold veins glitter beneath the hills.',
      },
      world.turn,
      1,
    )
    const nextWorld = applyInjectedEvent(world, event)

    expect(nextWorld.civilizations[civilization.id].resources.gold).toBeGreaterThan(startingGold)
  })

  it('keeps discovered trade routes active on future turns', () => {
    const roster = createCivilizationRoster(4)
    const world = createInitialWorld(generateWorldMap(2026, roster), roster)
    const first = roster[0].id
    const second = roster[1].id

    setRelation(world, first, second, 'trade')

    const event = createWorldEvent(
      {
        type: 'trade_route_discovered',
        target: null,
        payload: { civilizations: [first, second], goldGain: 20 },
        description: 'A profitable corridor opens between two capitals.',
      },
      world.turn,
      1,
    )
    const injectedWorld = applyInjectedEvent(world, event)
    const goldAfterInjection = injectedWorld.civilizations[first].resources.gold
    const nextWorld = applyActiveEvents(injectedWorld)

    expect(nextWorld.civilizations[first].resources.gold).toBe(goldAfterInjection + 20)
    expect(nextWorld.civilizations[second].resources.gold).toBe(goldAfterInjection + 20)
  })
})
