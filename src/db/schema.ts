export const schemaStatements = [
  `
    CREATE TABLE IF NOT EXISTS civilizations (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      color       TEXT NOT NULL,
      personality TEXT NOT NULL,
      founded_at  INTEGER NOT NULL,
      is_alive    INTEGER DEFAULT 1
    )
  `,
  `
    CREATE TABLE IF NOT EXISTS world_snapshots (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      turn        INTEGER NOT NULL UNIQUE,
      state_json  TEXT NOT NULL,
      created_at  INTEGER NOT NULL
    )
  `,
  `
    CREATE TABLE IF NOT EXISTS agent_decisions (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      civilization_id TEXT NOT NULL,
      turn            INTEGER NOT NULL,
      decision_json   TEXT NOT NULL,
      reasoning       TEXT NOT NULL,
      model_used      TEXT NOT NULL,
      tokens_used     INTEGER NOT NULL,
      created_at      INTEGER NOT NULL,
      FOREIGN KEY (civilization_id) REFERENCES civilizations(id)
    )
  `,
  `
    CREATE TABLE IF NOT EXISTS diary_entries (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      civilization_id TEXT NOT NULL,
      turn            INTEGER NOT NULL,
      entry           TEXT NOT NULL,
      importance      INTEGER NOT NULL,
      tags            TEXT NOT NULL,
      created_at      INTEGER NOT NULL,
      FOREIGN KEY (civilization_id) REFERENCES civilizations(id)
    )
  `,
  `
    CREATE TABLE IF NOT EXISTS relations (
      civ_a       TEXT NOT NULL,
      civ_b       TEXT NOT NULL,
      status      TEXT NOT NULL,
      since_turn  INTEGER NOT NULL,
      PRIMARY KEY (civ_a, civ_b),
      FOREIGN KEY (civ_a) REFERENCES civilizations(id),
      FOREIGN KEY (civ_b) REFERENCES civilizations(id)
    )
  `,
  `
    CREATE TABLE IF NOT EXISTS world_events (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      turn        INTEGER NOT NULL,
      type        TEXT NOT NULL,
      target      TEXT,
      payload     TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at  INTEGER NOT NULL
    )
  `,
]
