import Database from 'better-sqlite3'
import { beforeEach, describe, expect, it } from 'vitest'
import { schemaStatements } from '@/db/schema'
import { saveWorldSnapshot, seedCivilizations } from '@/db/queries'
import { generateWorldMap } from '@/engine/map'
import { advanceTurn } from '@/engine/tick'
import { createCivilizationRoster, createInitialWorld } from '@/engine/world'

describe('advanceTurn smoke test', () => {
  let db: Database.Database

  beforeEach(() => {
    db = new Database(':memory:')

    for (const statement of schemaStatements) {
      db.prepare(statement).run()
    }

    const roster = createCivilizationRoster(4)
    const world = createInitialWorld(generateWorldMap(2026, roster), roster)
    seedCivilizations(db, roster)
    saveWorldSnapshot(db, world)
    delete process.env.DEEPSEEK_API_KEY
  })

  it('advances ten turns and persists decisions', async () => {
    let currentTurn = 0

    for (let index = 0; index < 10; index += 1) {
      const result = await advanceTurn(db)
      currentTurn = result.newState.turn
    }

    const decisionCount = (
      db.prepare('SELECT COUNT(*) as total FROM agent_decisions').get() as { total: number }
    ).total
    const latestTurn = (
      db.prepare('SELECT MAX(turn) as turn FROM world_snapshots').get() as { turn: number }
    ).turn

    expect(currentTurn).toBe(10)
    expect(latestTurn).toBe(10)
    expect(decisionCount).toBeGreaterThan(0)
  })

  it('releases territories when a civilization collapses', async () => {
    const latest = JSON.parse(
      (
        db.prepare('SELECT state_json FROM world_snapshots ORDER BY turn DESC LIMIT 1').get() as {
          state_json: string
        }
      ).state_json,
    ) as ReturnType<typeof createInitialWorld>
    const collapsingCivilization = latest.civilizations.aurelian
    const previousTerritories = [...collapsingCivilization.territories]

    collapsingCivilization.resources.stability = 0
    collapsingCivilization.military.atWarWith = ['thalassa']
    latest.civilizations.thalassa.military.atWarWith = ['aurelian']
    saveWorldSnapshot(db, latest)

    const result = await advanceTurn(db)

    expect(result.newState.civilizations.aurelian.isAlive).toBe(false)
    expect(result.newState.civilizations.aurelian.territories).toHaveLength(0)

    for (const tileId of previousTerritories) {
      expect(result.newState.map.find((tile) => tile.id === tileId)?.controlledBy).toBeNull()
    }
  })
})
