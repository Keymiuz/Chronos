import { clamp, cloneWorldState, HexTile, WorldState } from '@/engine/world'

export const POPULATION_PER_FOOD_CONSUMED = 20
export const GOLD_PER_TRADE_RELATION = 5

export function getPopulationConsumption(population: number) {
  return Math.max(1, Math.round(population / POPULATION_PER_FOOD_CONSUMED))
}

export function getTradeIncome(tradeRelationCount: number) {
  return tradeRelationCount * GOLD_PER_TRADE_RELATION
}

export function sumTileBonuses(map: HexTile[], territories: string[]) {
  const territoryIds = new Set(territories)

  return map.reduce(
    (accumulator, tile) => {
      if (!territoryIds.has(tile.id)) {
        return accumulator
      }

      accumulator.food += tile.resourceBonus.food ?? 0
      accumulator.gold += tile.resourceBonus.gold ?? 0
      accumulator.military += tile.resourceBonus.military ?? 0
      return accumulator
    },
    { food: 0, gold: 0, military: 0 },
  )
}

export function applyResourceTick(world: WorldState) {
  const nextWorld = cloneWorldState(world)

  for (const civilization of Object.values(nextWorld.civilizations)) {
    if (!civilization.isAlive) {
      continue
    }

    const tileBonuses = sumTileBonuses(nextWorld.map, civilization.territories)
    const tradeIncome = getTradeIncome(
      Object.values(civilization.relations).filter((relation) => relation === 'trade').length,
    )
    const consumption = getPopulationConsumption(civilization.resources.population)
    const foodDelta = tileBonuses.food - consumption
    const projectedFood = civilization.resources.food + foodDelta
    const shortage = Math.max(0, -projectedFood)

    civilization.resources.food = Math.max(0, projectedFood)
    civilization.resources.gold += 10 + tileBonuses.gold + tradeIncome

    if (shortage === 0 && civilization.resources.food > 0) {
      civilization.resources.population = Math.max(
        1,
        Math.round(civilization.resources.population * 1.01),
      )
    } else if (shortage > 0) {
      const starvationRatio = shortage / Math.max(1, consumption)
      const populationLossRate = clamp(0.02 + starvationRatio * 0.03, 0.02, 0.08)
      civilization.resources.population = Math.max(
        0,
        Math.round(civilization.resources.population * (1 - populationLossRate)),
      )
      civilization.resources.stability = clamp(
        civilization.resources.stability - Math.max(3, Math.round(shortage * 1.5)),
        0,
        100,
      )
    }

    if (civilization.military.atWarWith.length > 0) {
      civilization.resources.stability = clamp(
        civilization.resources.stability - civilization.military.atWarWith.length * 5,
        0,
        100,
      )
    } else if (civilization.resources.food > 0) {
      civilization.resources.stability = clamp(civilization.resources.stability + 2, 0, 100)
    }

    civilization.military.strength = civilization.resources.military
  }

  return nextWorld
}
