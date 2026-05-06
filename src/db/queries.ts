import type Database from 'better-sqlite3'
import { type CivilizationSeedConfig, type WorldEvent, type WorldState } from '@/engine/world'

export interface CivilizationConfigRow {
  id: string
  name: string
  color: string
  personality: string
  founded_at: number
  is_alive: number
}

export interface DecisionRecord {
  civilizationId: string
  turn: number
  decision: Record<string, unknown>
  reasoning: string
  modelUsed: 'pro' | 'flash'
  tokensUsed: number
}

export interface DiaryRecord {
  civilizationId: string
  turn: number
  entry: string
  importance: number
  tags: string[]
}

export interface DiaryEntryRow {
  id: number
  civilization_id: string
  turn: number
  entry: string
  importance: number
  tags: string
  created_at: number
}

export interface DecisionRow {
  id: number
  civilization_id: string
  turn: number
  decision_json: string
  reasoning: string
  model_used: 'pro' | 'flash'
  tokens_used: number
  created_at: number
}

export interface RecentDecisionView {
  civilizationId: string
  civilizationName: string
  action: string
  reasoning_summary: string
  reasoning: string
  modelUsed: 'pro' | 'flash'
  tokensUsed: number
  turn: number
}

export function countWorldSnapshots(db: Database.Database) {
  const row = db.prepare('SELECT COUNT(*) as total FROM world_snapshots').get() as { total: number }
  return row.total
}

export function seedCivilizations(
  db: Database.Database,
  civilizations: CivilizationSeedConfig[],
) {
  const insert = db.prepare(`
    INSERT OR REPLACE INTO civilizations (id, name, color, personality, founded_at, is_alive)
    VALUES (@id, @name, @color, @personality, @foundedAt, @isAlive)
  `)

  const transaction = db.transaction((entries: CivilizationSeedConfig[]) => {
    for (const civilization of entries) {
      insert.run({
        id: civilization.id,
        name: civilization.name,
        color: civilization.color,
        personality: JSON.stringify({
          key: civilization.personalityKey,
          label: civilization.personalityLabel,
        }),
        foundedAt: 0,
        isAlive: 1,
      })
    }
  })

  transaction(civilizations)
}

export function loadCivilizationConfigs(db: Database.Database) {
  const rows = db
    .prepare('SELECT id, name, color, personality, founded_at, is_alive FROM civilizations ORDER BY founded_at ASC, id ASC')
    .all() as CivilizationConfigRow[]

  return rows.map((row) => ({
    ...row,
    personality: JSON.parse(row.personality) as { key: string; label: string },
  }))
}

export function saveWorldSnapshot(db: Database.Database, world: WorldState) {
  db.prepare(`
    INSERT INTO world_snapshots (turn, state_json, created_at)
    VALUES (@turn, @stateJson, @createdAt)
    ON CONFLICT(turn) DO UPDATE SET
      state_json = excluded.state_json,
      created_at = excluded.created_at
  `).run({
    turn: world.turn,
    stateJson: JSON.stringify(world),
    createdAt: Date.now(),
  })

  syncCivilizations(db, world)
  syncRelations(db, world)
}

function syncCivilizations(db: Database.Database, world: WorldState) {
  const update = db.prepare(`
    UPDATE civilizations
    SET name = @name,
        color = @color,
        is_alive = @isAlive,
        personality = @personality
    WHERE id = @id
  `)

  const transaction = db.transaction(() => {
    for (const civilization of Object.values(world.civilizations)) {
      update.run({
        id: civilization.id,
        name: civilization.name,
        color: civilization.color,
        isAlive: civilization.isAlive ? 1 : 0,
        personality: JSON.stringify({
          key: civilization.personalityKey,
          label: civilization.personalityLabel,
        }),
      })
    }
  })

  transaction()
}

function syncRelations(db: Database.Database, world: WorldState) {
  db.prepare('DELETE FROM relations').run()

  const insert = db.prepare(`
    INSERT INTO relations (civ_a, civ_b, status, since_turn)
    VALUES (@civA, @civB, @status, @sinceTurn)
  `)

  const transaction = db.transaction(() => {
    for (const civilization of Object.values(world.civilizations)) {
      for (const [otherId, status] of Object.entries(civilization.relations)) {
        insert.run({
          civA: civilization.id,
          civB: otherId,
          status,
          sinceTurn: world.turn,
        })
      }
    }
  })

  transaction()
}

export function loadLatestWorldState(db: Database.Database) {
  const row = db
    .prepare('SELECT state_json FROM world_snapshots ORDER BY turn DESC LIMIT 1')
    .get() as { state_json: string } | undefined

  if (!row) {
    return null
  }

  return JSON.parse(row.state_json) as WorldState
}

export function saveDecision(db: Database.Database, decisionRecord: DecisionRecord) {
  db.prepare(`
    INSERT INTO agent_decisions (
      civilization_id,
      turn,
      decision_json,
      reasoning,
      model_used,
      tokens_used,
      created_at
    )
    VALUES (
      @civilizationId,
      @turn,
      @decisionJson,
      @reasoning,
      @modelUsed,
      @tokensUsed,
      @createdAt
    )
  `).run({
    civilizationId: decisionRecord.civilizationId,
    turn: decisionRecord.turn,
    decisionJson: JSON.stringify(decisionRecord.decision),
    reasoning: decisionRecord.reasoning,
    modelUsed: decisionRecord.modelUsed,
    tokensUsed: decisionRecord.tokensUsed,
    createdAt: Date.now(),
  })
}

export function saveDiaryEntry(db: Database.Database, diaryRecord: DiaryRecord) {
  db.prepare(`
    INSERT INTO diary_entries (
      civilization_id,
      turn,
      entry,
      importance,
      tags,
      created_at
    )
    VALUES (
      @civilizationId,
      @turn,
      @entry,
      @importance,
      @tags,
      @createdAt
    )
  `).run({
    civilizationId: diaryRecord.civilizationId,
    turn: diaryRecord.turn,
    entry: diaryRecord.entry,
    importance: diaryRecord.importance,
    tags: JSON.stringify(diaryRecord.tags),
    createdAt: Date.now(),
  })
}

export function listDiaryEntries(
  db: Database.Database,
  civilizationId: string,
  limit: number,
  minImportance: number,
) {
  const rows = db
    .prepare(`
      SELECT id, civilization_id, turn, entry, importance, tags, created_at
      FROM diary_entries
      WHERE civilization_id = ? AND importance >= ?
      ORDER BY turn DESC, importance DESC
      LIMIT ?
    `)
    .all(civilizationId, minImportance, limit) as DiaryEntryRow[]

  return rows.map((row) => ({
    id: row.id,
    civilizationId: row.civilization_id,
    turn: row.turn,
    entry: row.entry,
    importance: row.importance,
    tags: JSON.parse(row.tags) as string[],
    createdAt: row.created_at,
  }))
}

export function getLastDecision(db: Database.Database, civilizationId: string) {
  const row = db
    .prepare(`
      SELECT id, civilization_id, turn, decision_json, reasoning, model_used, tokens_used, created_at
      FROM agent_decisions
      WHERE civilization_id = ?
      ORDER BY turn DESC, id DESC
      LIMIT 1
    `)
    .get(civilizationId) as DecisionRow | undefined

  if (!row) {
    return null
  }

  return {
    id: row.id,
    civilizationId: row.civilization_id,
    turn: row.turn,
    decision: JSON.parse(row.decision_json) as Record<string, unknown>,
    reasoning: row.reasoning,
    modelUsed: row.model_used,
    tokensUsed: row.tokens_used,
    createdAt: row.created_at,
  }
}

export function listRecentDecisions(db: Database.Database, limit: number) {
  const rows = db
    .prepare(`
      SELECT
        d.id,
        d.civilization_id,
        c.name AS civilization_name,
        d.turn,
        d.decision_json,
        d.reasoning,
        d.model_used,
        d.tokens_used,
        d.created_at
      FROM agent_decisions d
      JOIN civilizations c ON c.id = d.civilization_id
      ORDER BY d.turn DESC, d.id DESC
      LIMIT ?
    `)
    .all(limit) as Array<DecisionRow & { civilization_name: string }>

  return rows.map((row) => {
    const decision = JSON.parse(row.decision_json) as {
      action?: string
      reasoning_summary?: string
    }

    return {
      civilizationId: row.civilization_id,
      civilizationName: row.civilization_name,
      action: decision.action ?? 'idle',
      reasoning_summary: decision.reasoning_summary ?? row.reasoning,
      reasoning: row.reasoning,
      modelUsed: row.model_used,
      tokensUsed: row.tokens_used,
      turn: row.turn,
    } satisfies RecentDecisionView
  })
}

export function insertWorldEvent(db: Database.Database, event: Omit<WorldEvent, 'id'>) {
  const result = db.prepare(`
    INSERT INTO world_events (
      turn,
      type,
      target,
      payload,
      description,
      created_at
    )
    VALUES (
      @turn,
      @type,
      @target,
      @payload,
      @description,
      @createdAt
    )
  `).run({
    turn: event.turn,
    type: event.type,
    target: event.target,
    payload: JSON.stringify(event.payload),
    description: event.description,
    createdAt: event.createdAt,
  })

  return Number(result.lastInsertRowid)
}

export function getCivilizationName(db: Database.Database, civilizationId: string) {
  const row = db
    .prepare('SELECT name FROM civilizations WHERE id = ?')
    .get(civilizationId) as { name: string } | undefined

  return row?.name ?? civilizationId
}
