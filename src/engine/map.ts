import {
  HexTile,
  MAP_HEIGHT,
  MAP_WIDTH,
  Resources,
  type CivilizationSeedConfig,
} from '@/engine/world'

const TERRAIN_THRESHOLDS: Array<{
  terrain: HexTile['terrain']
  threshold: number
  bonus: Partial<Resources>
}> = [
  { terrain: 'plains', threshold: 0.4, bonus: { food: 3 } },
  { terrain: 'forest', threshold: 0.6, bonus: { food: 1, military: 2 } },
  { terrain: 'mountain', threshold: 0.75, bonus: { gold: 2, military: 3 } },
  { terrain: 'coast', threshold: 0.9, bonus: { food: 2, gold: 3 } },
  { terrain: 'desert', threshold: 1, bonus: { gold: 1 } },
]

function mulberry32(seed: number) {
  let value = seed >>> 0

  return () => {
    value += 0x6d2b79f5
    let next = Math.imul(value ^ (value >>> 15), value | 1)
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61)
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296
  }
}

function fade(value: number) {
  return value * value * value * (value * (value * 6 - 15) + 10)
}

function lerp(start: number, end: number, amount: number) {
  return start + amount * (end - start)
}

function hash2D(x: number, y: number, seed: number) {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123
  return value - Math.floor(value)
}

function gradient(x: number, y: number, seed: number) {
  const angle = hash2D(x, y, seed) * Math.PI * 2
  return { x: Math.cos(angle), y: Math.sin(angle) }
}

function perlin2D(x: number, y: number, seed: number) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const x1 = x0 + 1
  const y1 = y0 + 1
  const sx = fade(x - x0)
  const sy = fade(y - y0)

  const g00 = gradient(x0, y0, seed)
  const g10 = gradient(x1, y0, seed)
  const g01 = gradient(x0, y1, seed)
  const g11 = gradient(x1, y1, seed)

  const n00 = g00.x * (x - x0) + g00.y * (y - y0)
  const n10 = g10.x * (x - x1) + g10.y * (y - y0)
  const n01 = g01.x * (x - x0) + g01.y * (y - y1)
  const n11 = g11.x * (x - x1) + g11.y * (y - y1)

  const ix0 = lerp(n00, n10, sx)
  const ix1 = lerp(n01, n11, sx)

  return lerp(ix0, ix1, sy)
}

function pickTerrain(noise: number) {
  return TERRAIN_THRESHOLDS.find((entry) => noise <= entry.threshold) ?? TERRAIN_THRESHOLDS[0]
}

function makeTileId(q: number, r: number) {
  return `${q}:${r}`
}

export function parseTileId(tileId: string) {
  const [q, r] = tileId.split(':').map(Number)
  return { q, r }
}

export function axialDistance(
  a: Pick<HexTile, 'q' | 'r'>,
  b: Pick<HexTile, 'q' | 'r'>,
) {
  const sA = -a.q - a.r
  const sB = -b.q - b.r
  return Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(sA - sB))
}

export function getNeighborCoordinates(q: number, r: number) {
  return [
    { q: q + 1, r },
    { q: q - 1, r },
    { q, r: r + 1 },
    { q, r: r - 1 },
    { q: q + 1, r: r - 1 },
    { q: q - 1, r: r + 1 },
  ]
}

export function getNeighborIds(tileId: string) {
  const { q, r } = parseTileId(tileId)
  return getNeighborCoordinates(q, r)
    .filter((coordinate) => coordinate.q >= 0 && coordinate.q < MAP_WIDTH && coordinate.r >= 0 && coordinate.r < MAP_HEIGHT)
    .map((coordinate) => makeTileId(coordinate.q, coordinate.r))
}

export function getNeighbors(map: HexTile[], tileId: string) {
  const neighborIds = new Set(getNeighborIds(tileId))
  return map.filter((tile) => neighborIds.has(tile.id))
}

function chooseStartingTiles(map: HexTile[], civilizationCount: number, seed: number) {
  const random = mulberry32(seed)
  const eligibleTiles = map.filter((tile) => tile.terrain !== 'coast')
  const chosen: HexTile[] = []

  const firstTile = eligibleTiles[Math.floor(random() * eligibleTiles.length)]
  chosen.push(firstTile)

  while (chosen.length < civilizationCount) {
    let bestTile = eligibleTiles[0]
    let bestDistance = -1

    for (const tile of eligibleTiles) {
      if (chosen.some((selected) => selected.id === tile.id)) {
        continue
      }

      const nearestDistance = Math.min(...chosen.map((selected) => axialDistance(tile, selected)))
      const terrainWeight = tile.terrain === 'plains' ? 0.4 : tile.terrain === 'forest' ? 0.25 : 0
      const score = nearestDistance + terrainWeight

      if (score > bestDistance) {
        bestDistance = score
        bestTile = tile
      }
    }

    chosen.push(bestTile)
  }

  return chosen
}

function assignInitialTerritories(map: HexTile[], roster: CivilizationSeedConfig[], seed: number) {
  const tileIndex = new Map(map.map((tile) => [tile.id, tile]))
  const centers = chooseStartingTiles(map, roster.length, seed)

  centers.forEach((center, index) => {
    const civilization = roster[index]
    if (!civilization) {
      return
    }

    const claimed = [center]
    center.controlledBy = civilization.id

    const queue = [center.id]
    const visited = new Set<string>([center.id])

    while (queue.length > 0 && claimed.length < 3) {
      const current = queue.shift()

      if (!current) {
        continue
      }

      const neighbors = getNeighborIds(current)
        .map((neighborId) => tileIndex.get(neighborId))
        .filter((tile): tile is HexTile => Boolean(tile))
        .sort((left, right) => axialDistance(left, center) - axialDistance(right, center))

      for (const neighbor of neighbors) {
        if (visited.has(neighbor.id)) {
          continue
        }

        visited.add(neighbor.id)
        queue.push(neighbor.id)

        if (!neighbor.controlledBy) {
          neighbor.controlledBy = civilization.id
          claimed.push(neighbor)
        }

        if (claimed.length >= 3) {
          break
        }
      }
    }
  })
}

export function generateWorldMap(seedValue: number, roster: CivilizationSeedConfig[]) {
  const tiles: HexTile[] = []

  for (let q = 0; q < MAP_WIDTH; q += 1) {
    for (let r = 0; r < MAP_HEIGHT; r += 1) {
      const largeScale = perlin2D(q / 5.6, r / 5.6, seedValue)
      const localScale = perlin2D((q + 11.5) / 2.8, (r - 7.2) / 2.8, seedValue + 99)
      const combinedNoise = Math.min(1, Math.max(0, (largeScale * 0.68 + localScale * 0.32 + 1) / 2))
      const terrain = pickTerrain(combinedNoise)

      tiles.push({
        id: makeTileId(q, r),
        q,
        r,
        terrain: terrain.terrain,
        resourceBonus: terrain.bonus,
        controlledBy: null,
      })
    }
  }

  assignInitialTerritories(tiles, roster, seedValue)

  return tiles
}
