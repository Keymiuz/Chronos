import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { generateWorldMap } from '@/engine/map'
import { createCivilizationRoster, createInitialWorld } from '@/engine/world'
import { logger } from '@/lib/logger'
import {
  countWorldSnapshots,
  saveWorldSnapshot,
  seedCivilizations,
} from '@/db/queries'
import { schemaStatements } from '@/db/schema'

let database: Database.Database | null = null

function getDatabasePath() {
  return path.join(process.cwd(), 'data', 'chronos.db')
}

function runMigrations(db: Database.Database) {
  for (const statement of schemaStatements) {
    db.prepare(statement).run()
  }
}

function clampCivilizationCount(value: number) {
  if (!Number.isFinite(value)) {
    return 6
  }

  return Math.max(4, Math.min(8, Math.round(value)))
}

function seedInitialWorld(db: Database.Database) {
  if (countWorldSnapshots(db) > 0) {
    return
  }

  const civilizationCount = clampCivilizationCount(Number(process.env.CHRONOS_CIV_COUNT ?? 6))
  const seed = Number(process.env.CHRONOS_SEED ?? 12345)
  const roster = createCivilizationRoster(civilizationCount)
  const map = generateWorldMap(seed, roster)
  const world = createInitialWorld(map, roster)

  seedCivilizations(db, roster)
  saveWorldSnapshot(db, world)

  logger.info({
    scope: 'db:migrate',
    message: 'Seeded initial Chronos world state.',
    details: {
      seed,
      civilizationCount,
    },
  })
}

export function getDatabase() {
  if (database) {
    return database
  }

  fs.mkdirSync(path.join(process.cwd(), 'data'), { recursive: true })
  database = new Database(getDatabasePath())
  database.pragma('journal_mode = WAL')
  runMigrations(database)
  seedInitialWorld(database)

  return database
}
