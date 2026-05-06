import {
  clamp,
  cloneWorldState,
  getTileById,
  setRelation,
  transferTile,
  type EventType,
  type WorldEvent,
  type WorldState,
} from '@/engine/world'

function getNumericPayload(payload: Record<string, unknown>, key: string, fallback: number) {
  const value = payload[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function getStringArrayPayload(payload: Record<string, unknown>, key: string) {
  const value = payload[key]
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : []
}

function getEventDuration(type: EventType) {
  switch (type) {
    case 'drought':
      return 3
    case 'gold_rush':
      return 5
    default:
      return 0
  }
}

function isPermanentRecurringEvent(event: WorldEvent) {
  return event.type === 'trade_route_discovered'
}

function getActiveRemainingTurns(event: WorldEvent) {
  const value = event.payload.remainingTurns
  return typeof value === 'number' ? value : 0
}

function applyTargetedResourceChange(
  world: WorldState,
  targetId: string | null,
  mutate: (civilizationId: string) => void,
) {
  if (!targetId || !world.civilizations[targetId]) {
    return
  }

  mutate(targetId)
}

function removeRandomTerritories(world: WorldState, civilizationId: string, count: number) {
  const civilization = world.civilizations[civilizationId]
  if (!civilization) {
    return
  }

  const removable = [...civilization.territories].sort(() => Math.random() - 0.5).slice(0, count)

  for (const territoryId of removable) {
    transferTile(world, territoryId, null)
  }
}

function getGoldRushTileIds(world: WorldState, event: WorldEvent) {
  const explicitTileIds = getStringArrayPayload(event.payload, 'tileIds')

  if (explicitTileIds.length > 0) {
    return explicitTileIds
  }

  if (event.target && world.civilizations[event.target]) {
    return world.civilizations[event.target].territories
  }

  const regionTile = event.target ? getTileById(world.map, event.target) : null
  return regionTile ? [regionTile.id] : []
}

function applySingleEventEffect(world: WorldState, event: WorldEvent) {
  switch (event.type) {
    case 'drought': {
      applyTargetedResourceChange(world, event.target, (targetId) => {
        world.civilizations[targetId].resources.food -= getNumericPayload(event.payload, 'foodLoss', 30)
      })
      break
    }
    case 'plague': {
      applyTargetedResourceChange(world, event.target, (targetId) => {
        const civilization = world.civilizations[targetId]
        civilization.resources.population = Math.max(
          0,
          Math.round(civilization.resources.population * 0.8),
        )
      })
      break
    }
    case 'gold_rush': {
      const tileIds = getGoldRushTileIds(world, event)
      const fallbackGain = getNumericPayload(event.payload, 'goldGain', 20)

      if (tileIds.length === 0) {
        applyTargetedResourceChange(world, event.target, (targetId) => {
          world.civilizations[targetId].resources.gold += fallbackGain
        })
        break
      }

      const gainsByCivilization = new Map<string, number>()

      for (const tileId of tileIds) {
        const tile = getTileById(world.map, tileId)

        if (!tile?.controlledBy) {
          continue
        }

        const currentGain = gainsByCivilization.get(tile.controlledBy) ?? 0
        gainsByCivilization.set(
          tile.controlledBy,
          currentGain + Math.max(1, tile.resourceBonus.gold ?? fallbackGain),
        )
      }

      for (const [civilizationId, gain] of gainsByCivilization.entries()) {
        world.civilizations[civilizationId].resources.gold += gain
      }
      break
    }
    case 'earthquake': {
      if (event.target) {
        removeRandomTerritories(world, event.target, 2)
      }
      break
    }
    case 'technological_advance': {
      applyTargetedResourceChange(world, event.target, (targetId) => {
        const civilization = world.civilizations[targetId]
        civilization.resources.military += 50
        civilization.military.strength += 50
      })
      break
    }
    case 'cultural_renaissance': {
      applyTargetedResourceChange(world, event.target, (targetId) => {
        world.civilizations[targetId].resources.stability = clamp(
          world.civilizations[targetId].resources.stability + 30,
          0,
          100,
        )
      })
      break
    }
    case 'barbarian_invasion': {
      const randomVictim = Object.values(world.civilizations)
        .filter((civilization) => civilization.isAlive && civilization.territories.length > 0)
        .sort(() => Math.random() - 0.5)[0]

      if (randomVictim) {
        removeRandomTerritories(world, randomVictim.id, 1)
      }
      break
    }
    case 'trade_route_discovered': {
      const civilizationIds = getStringArrayPayload(event.payload, 'civilizations')
      const bonus = getNumericPayload(event.payload, 'goldGain', 20)

      for (const civilizationId of civilizationIds) {
        const civilization = world.civilizations[civilizationId]
        const partnered = civilizationIds.find((candidate) => candidate !== civilizationId)

        if (
          civilization &&
          partnered &&
          civilization.relations[partnered] === 'trade'
        ) {
          civilization.resources.gold += bonus
        }
      }
      break
    }
    case 'assassination': {
      applyTargetedResourceChange(world, event.target, (targetId) => {
        const civilization = world.civilizations[targetId]
        civilization.resources.stability = clamp(civilization.resources.stability - 20, 0, 100)
        const volatileNeighbor = Object.keys(civilization.relations)
          .filter((relationId) => civilization.relations[relationId] !== 'war')
          .sort(() => Math.random() - 0.5)[0]

        if (volatileNeighbor) {
          setRelation(world, targetId, volatileNeighbor, 'hostile')
        }
      })
      break
    }
  }
}

export interface InjectEventInput {
  type: EventType
  target?: string | null
  payload: Record<string, unknown>
  description: string
}

export function createWorldEvent(input: InjectEventInput, turn: number, id: number): WorldEvent {
  const duration = getEventDuration(input.type)

  return {
    id,
    turn,
    type: input.type,
    target: input.target ?? null,
    payload: duration > 0 ? { ...input.payload, remainingTurns: duration - 1 } : { ...input.payload },
    description: input.description,
    createdAt: Date.now(),
  }
}

export function applyInjectedEvent(world: WorldState, event: WorldEvent) {
  const nextWorld = cloneWorldState(world)
  nextWorld.globalEvents.push(event)
  applySingleEventEffect(nextWorld, event)
  return nextWorld
}

export function applyActiveEvents(world: WorldState) {
  const nextWorld = cloneWorldState(world)

  for (const event of nextWorld.globalEvents) {
    const remainingTurns = getActiveRemainingTurns(event)

    if (remainingTurns <= 0 && !isPermanentRecurringEvent(event)) {
      continue
    }

    applySingleEventEffect(nextWorld, event)

    if (remainingTurns > 0) {
      event.payload.remainingTurns = remainingTurns - 1
    }
  }

  return nextWorld
}
