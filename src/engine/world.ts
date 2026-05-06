import { PERSONALITIES } from '@/agents/personalities'

export interface WorldState {
  turn: number
  civilizations: Record<string, CivilizationState>
  map: HexTile[]
  globalEvents: WorldEvent[]
}

export interface CivilizationState {
  id: string
  name: string
  color: string
  territories: string[]
  resources: Resources
  military: MilitaryState
  relations: Record<string, RelationStatus>
  isAlive: boolean
  personalityKey?: string
  personalityLabel?: string
}

export interface Resources {
  food: number
  gold: number
  military: number
  population: number
  stability: number
}

export interface MilitaryState {
  strength: number
  atWarWith: string[]
}

export type RelationStatus = 'neutral' | 'allied' | 'war' | 'trade' | 'hostile'

export interface HexTile {
  id: string
  q: number
  r: number
  terrain: 'plains' | 'forest' | 'mountain' | 'coast' | 'desert'
  resourceBonus: Partial<Resources>
  controlledBy: string | null
}

export type EventType =
  | 'drought'
  | 'plague'
  | 'gold_rush'
  | 'earthquake'
  | 'technological_advance'
  | 'cultural_renaissance'
  | 'barbarian_invasion'
  | 'trade_route_discovered'
  | 'assassination'

export interface WorldEvent {
  id: number
  turn: number
  type: EventType
  target: string | null
  payload: Record<string, unknown>
  description: string
  createdAt: number
}

export interface CivilizationSeedConfig {
  id: string
  name: string
  color: string
  personalityKey: string
  personalityLabel: string
}

export const MAP_WIDTH = 20
export const MAP_HEIGHT = 20

export const STARTING_RESOURCES: Resources = {
  food: 50,
  gold: 30,
  military: 100,
  population: 100,
  stability: 80,
}

const BASE_CIVILIZATION_CONFIGS: Array<Omit<CivilizationSeedConfig, 'personalityLabel'>> = [
  { id: 'aurelian', name: 'Aurelian Reach', color: '#f16a2d', personalityKey: 'conqueror' },
  { id: 'thalassa', name: 'Thalassa Exchange', color: '#4fb0ff', personalityKey: 'merchant' },
  { id: 'ivory-keep', name: 'Ivory Keep', color: '#b4d1c2', personalityKey: 'isolationist' },
  { id: 'sol-garden', name: 'Sol Garden Accord', color: '#ffd166', personalityKey: 'diplomat' },
  { id: 'emberspire', name: 'Emberspire Synod', color: '#ff6b6b', personalityKey: 'zealot' },
  { id: 'obsidian', name: 'Obsidian March', color: '#9b8cff', personalityKey: 'conqueror' },
  { id: 'verdancy', name: 'Verdancy League', color: '#5ad7a5', personalityKey: 'merchant' },
  { id: 'northwatch', name: 'Northwatch Bastion', color: '#d7dce2', personalityKey: 'isolationist' },
]

export function createCivilizationRoster(count: number) {
  return BASE_CIVILIZATION_CONFIGS.slice(0, count).map((entry) => ({
    ...entry,
    personalityLabel: PERSONALITIES[entry.personalityKey]?.name ?? entry.personalityKey,
  }))
}

export function createInitialWorld(
  map: HexTile[],
  roster: CivilizationSeedConfig[],
): WorldState {
  const relations = createNeutralRelations(roster.map((civilization) => civilization.id))

  const civilizations = Object.fromEntries(
    roster.map((civilization) => [
      civilization.id,
      {
        id: civilization.id,
        name: civilization.name,
        color: civilization.color,
        territories: map
          .filter((tile) => tile.controlledBy === civilization.id)
          .map((tile) => tile.id),
        resources: { ...STARTING_RESOURCES },
        military: {
          strength: STARTING_RESOURCES.military,
          atWarWith: [],
        },
        relations: { ...relations[civilization.id] },
        isAlive: true,
        personalityKey: civilization.personalityKey,
        personalityLabel: civilization.personalityLabel,
      } satisfies CivilizationState,
    ]),
  )

  return {
    turn: 0,
    civilizations,
    map,
    globalEvents: [],
  }
}

export function createNeutralRelations(civilizationIds: string[]) {
  return Object.fromEntries(
    civilizationIds.map((civilizationId) => [
      civilizationId,
      Object.fromEntries(
        civilizationIds
          .filter((otherId) => otherId !== civilizationId)
          .map((otherId) => [otherId, 'neutral' satisfies RelationStatus]),
      ),
    ]),
  ) as Record<string, Record<string, RelationStatus>>
}

export function cloneWorldState(world: WorldState): WorldState {
  return JSON.parse(JSON.stringify(world)) as WorldState
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function getTileById(map: HexTile[], tileId: string) {
  return map.find((tile) => tile.id === tileId)
}

export function getTileIndex(map: HexTile[]) {
  return new Map(map.map((tile) => [tile.id, tile]))
}

export function setRelation(
  world: WorldState,
  civA: string,
  civB: string,
  relation: RelationStatus,
) {
  const civilizationA = world.civilizations[civA]
  const civilizationB = world.civilizations[civB]

  if (!civilizationA || !civilizationB) {
    return
  }

  civilizationA.relations[civB] = relation
  civilizationB.relations[civA] = relation
}

export function markWarState(world: WorldState, civA: string, civB: string, atWar: boolean) {
  const civilizationA = world.civilizations[civA]
  const civilizationB = world.civilizations[civB]

  if (!civilizationA || !civilizationB) {
    return
  }

  civilizationA.military.atWarWith = uniqueList(
    atWar
      ? [...civilizationA.military.atWarWith, civB]
      : civilizationA.military.atWarWith.filter((id) => id !== civB),
  )

  civilizationB.military.atWarWith = uniqueList(
    atWar
      ? [...civilizationB.military.atWarWith, civA]
      : civilizationB.military.atWarWith.filter((id) => id !== civA),
  )
}

export function uniqueList(items: string[]) {
  return [...new Set(items)]
}

export function transferTile(world: WorldState, tileId: string, nextOwner: string | null) {
  const tile = getTileById(world.map, tileId)

  if (!tile) {
    return
  }

  const previousOwner = tile.controlledBy

  if (previousOwner && world.civilizations[previousOwner]) {
    world.civilizations[previousOwner].territories = world.civilizations[previousOwner].territories.filter(
      (territoryId) => territoryId !== tileId,
    )
  }

  tile.controlledBy = nextOwner

  if (nextOwner && world.civilizations[nextOwner]) {
    world.civilizations[nextOwner].territories = uniqueList([
      ...world.civilizations[nextOwner].territories,
      tileId,
    ])
  }
}

export function checkSurvival(world: WorldState) {
  for (const civilization of Object.values(world.civilizations)) {
    const hasCollapsed =
      civilization.resources.population <= 0 || civilization.resources.stability <= 0

    if (!hasCollapsed) {
      civilization.isAlive = true
      continue
    }

    civilization.isAlive = false
    civilization.resources.population = Math.max(0, civilization.resources.population)
    civilization.resources.stability = Math.max(0, civilization.resources.stability)
    civilization.military.atWarWith = []

    for (const territoryId of [...civilization.territories]) {
      transferTile(world, territoryId, null)
    }

    for (const otherCivilization of Object.values(world.civilizations)) {
      if (otherCivilization.id === civilization.id) {
        continue
      }

      otherCivilization.military.atWarWith = otherCivilization.military.atWarWith.filter(
        (id) => id !== civilization.id,
      )

      if (otherCivilization.relations[civilization.id]) {
        otherCivilization.relations[civilization.id] = 'neutral'
      }

      civilization.relations[otherCivilization.id] = 'neutral'
    }
  }

  return world
}
