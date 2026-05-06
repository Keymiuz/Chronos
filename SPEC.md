# CHRONOS — Specification Document
> Civilization Simulator powered by LLM Agents
> Version: 1.0 | Stack: Next.js + TypeScript + DeepSeek V4

---

## 0. Context for the AI Agent

You are building **Chronos**, a civilization simulation where each nation is controlled
by an autonomous LLM agent (DeepSeek V4) with persistent memory, personality, and
long-term goals. The world advances in discrete turns. Agents read world state, reason
about it, and produce structured decisions. A human observer can watch the simulation
unfold, inject events, read agent diaries, and pause/resume at will.

This SPEC is your single source of truth. Before writing any code, read it entirely.
Do not invent architecture not described here. If something is ambiguous, implement
the simpler interpretation and leave a `// TODO(spec): clarify X` comment.

---

## 1. Project Goals

| Goal | Description |
|------|-------------|
| **Emergent behavior** | Alliances, wars, and cultural shifts arise from agent decisions — not scripted events |
| **Transparent reasoning** | Every agent decision is logged with its full reasoning chain |
| **Persistent memory** | Each agent maintains a diary that influences future decisions |
| **Observer-first UX** | The human is a god-mode spectator who can nudge but not control |
| **Cost-conscious AI** | V4-Pro for critical decisions, V4-Flash for routine ones |

---

## 2. Tech Stack (exact versions)

```
Runtime:        Node.js 20+
Framework:      Next.js 15 (App Router)
Language:       TypeScript 5.4 (strict mode)
Styling:        Tailwind CSS 3.4
Map rendering:  Pixi.js 8.x
State:          Zustand 4.x
Database:       better-sqlite3 (embedded, file: ./data/chronos.db)
AI SDK:         openai 4.x (pointed at DeepSeek endpoint)
Scheduler:      node-cron (for auto-advance ticks)
Testing:        Vitest + @testing-library/react
```

**DeepSeek client singleton** (`src/lib/deepseek.ts`):
```typescript
import OpenAI from 'openai'

export const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY!,
  baseURL: 'https://api.deepseek.com',
})

export const MODELS = {
  pro:   'deepseek-v4-pro',   // critical decisions, diplomacy, war
  flash: 'deepseek-v4-flash', // routine decisions, minor events
} as const
```

---

## 3. Directory Structure

```
chronos/
├── SPEC.md                        ← this file (always keep updated)
├── data/
│   └── chronos.db                 ← SQLite database (auto-created)
├── src/
│   ├── app/                       ← Next.js App Router
│   │   ├── layout.tsx
│   │   ├── page.tsx               ← Observer dashboard (main entry)
│   │   ├── api/
│   │   │   ├── simulation/
│   │   │   │   ├── tick/route.ts      ← POST: advance one turn
│   │   │   │   ├── inject/route.ts    ← POST: inject world event
│   │   │   │   └── status/route.ts    ← GET: current world state
│   │   │   └── agents/
│   │   │       ├── [id]/diary/route.ts   ← GET: agent diary
│   │   │       └── [id]/decision/route.ts ← GET: last decision + reasoning
│   ├── engine/                    ← Pure simulation logic (no React, no AI)
│   │   ├── world.ts               ← World state types and mutations
│   │   ├── map.ts                 ← Procedural map generation
│   │   ├── resources.ts           ← Resource system (food, gold, military)
│   │   ├── events.ts              ← World event types and effects
│   │   └── tick.ts                ← Turn orchestrator
│   ├── agents/                    ← AI agent system
│   │   ├── agent.ts               ← Agent class: think() → Decision
│   │   ├── memory.ts              ← SQLite-backed episodic memory
│   │   ├── prompts.ts             ← All system prompts (versioned)
│   │   └── personalities.ts       ← Civilization personality archetypes
│   ├── db/
│   │   ├── schema.ts              ← Database schema (CREATE TABLE statements)
│   │   ├── queries.ts             ← All SQL queries (named functions)
│   │   └── migrate.ts             ← Auto-migration on startup
│   ├── lib/
│   │   ├── deepseek.ts            ← DeepSeek client singleton
│   │   └── logger.ts              ← Structured JSON logger
│   └── components/
│       ├── WorldMap.tsx           ← Pixi.js canvas (civilization territories)
│       ├── AgentPanel.tsx         ← Selected civilization sidebar
│       ├── DiaryViewer.tsx        ← Agent diary with timeline
│       ├── EventLog.tsx           ← Global event feed
│       ├── TickControls.tsx       ← Play/Pause/Speed controls
│       └── InjectEvent.tsx        ← Human event injection modal
├── tests/
│   ├── engine/
│   └── agents/
└── .env.local
```

---

## 4. Database Schema

```sql
-- Civilizations (static config per game)
CREATE TABLE civilizations (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  color       TEXT NOT NULL,           -- hex color for map
  personality TEXT NOT NULL,           -- JSON: PersonalityArchetype
  founded_at  INTEGER NOT NULL,        -- turn number
  is_alive    INTEGER DEFAULT 1
);

-- World state snapshots per turn
CREATE TABLE world_snapshots (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  turn        INTEGER NOT NULL UNIQUE,
  state_json  TEXT NOT NULL,           -- JSON: WorldState
  created_at  INTEGER NOT NULL         -- unix timestamp
);

-- Agent decisions per turn
CREATE TABLE agent_decisions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  civilization_id TEXT NOT NULL,
  turn            INTEGER NOT NULL,
  decision_json   TEXT NOT NULL,       -- JSON: Decision
  reasoning       TEXT NOT NULL,       -- raw reasoning chain from model
  model_used      TEXT NOT NULL,       -- 'pro' | 'flash'
  tokens_used     INTEGER NOT NULL,
  created_at      INTEGER NOT NULL,
  FOREIGN KEY (civilization_id) REFERENCES civilizations(id)
);

-- Agent diary entries (curated narrative memory)
CREATE TABLE diary_entries (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  civilization_id TEXT NOT NULL,
  turn            INTEGER NOT NULL,
  entry           TEXT NOT NULL,       -- narrative text generated by agent
  importance      INTEGER NOT NULL,    -- 1-10 scale
  tags            TEXT NOT NULL,       -- JSON array: ['war', 'famine', 'alliance']
  created_at      INTEGER NOT NULL,
  FOREIGN KEY (civilization_id) REFERENCES civilizations(id)
);

-- Diplomatic relations
CREATE TABLE relations (
  civ_a       TEXT NOT NULL,
  civ_b       TEXT NOT NULL,
  status      TEXT NOT NULL,   -- 'neutral' | 'allied' | 'war' | 'trade' | 'hostile'
  since_turn  INTEGER NOT NULL,
  PRIMARY KEY (civ_a, civ_b),
  FOREIGN KEY (civ_a) REFERENCES civilizations(id),
  FOREIGN KEY (civ_b) REFERENCES civilizations(id)
);

-- Injected world events
CREATE TABLE world_events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  turn        INTEGER NOT NULL,
  type        TEXT NOT NULL,   -- see EventType enum
  target      TEXT,            -- civilization_id or null (global)
  payload     TEXT NOT NULL,   -- JSON: event-specific data
  description TEXT NOT NULL,   -- human-readable
  created_at  INTEGER NOT NULL
);
```

---

## 5. Core Types

```typescript
// src/engine/world.ts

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
  territories: string[]         // hex tile IDs controlled
  resources: Resources
  military: MilitaryState
  relations: Record<string, RelationStatus>
  isAlive: boolean
}

export interface Resources {
  food: number        // sustains population
  gold: number        // enables diplomacy, construction
  military: number    // army strength (0-1000)
  population: number  // grows with food surplus
  stability: number   // 0-100, falls with war/famine
}

export interface MilitaryState {
  strength: number
  atWarWith: string[]
}

export type RelationStatus = 'neutral' | 'allied' | 'war' | 'trade' | 'hostile'

export interface HexTile {
  id: string          // "q:r" axial coordinates
  q: number
  r: number
  terrain: 'plains' | 'forest' | 'mountain' | 'coast' | 'desert'
  resourceBonus: Partial<Resources>
  controlledBy: string | null   // civilization_id
}

// src/agents/agent.ts

export interface Decision {
  action: ActionType
  targets: string[]             // civilization IDs affected
  reasoning_summary: string     // 1-2 sentence summary (for UI)
  diary_entry: string           // narrative entry for this turn's diary
  diary_importance: number      // 1-10
  diary_tags: string[]
}

export type ActionType =
  | 'expand'          // take adjacent neutral territory
  | 'fortify'         // increase military in held territories
  | 'trade'           // propose trade agreement
  | 'propose_alliance'// propose military alliance
  | 'declare_war'     // declare war on target
  | 'sue_for_peace'   // request ceasefire
  | 'invest_economy'  // convert gold to food/population
  | 'invest_military' // convert resources to military strength
  | 'idle'            // no action this turn

// src/agents/personalities.ts

export interface PersonalityArchetype {
  name: string
  description: string          // used in system prompt
  militarism: number           // 0-1 tendency to use force
  expansionism: number         // 0-1 tendency to expand
  isolationism: number         // 0-1 tendency to avoid diplomacy
  mercantilism: number         // 0-1 tendency to prioritize trade
  memoryBias: string[]         // tags agent weighs heavily from diary
}

export const PERSONALITIES: Record<string, PersonalityArchetype> = {
  conqueror: {
    name: 'The Conqueror',
    description: 'Expansion and dominance are paramount. Diplomacy is a tool for isolation of enemies.',
    militarism: 0.9, expansionism: 0.8, isolationism: 0.3, mercantilism: 0.2,
    memoryBias: ['war', 'victory', 'defeat', 'betrayal'],
  },
  merchant: {
    name: 'The Merchant Republic',
    description: 'Wealth and trade networks are the foundation of power. War is bad for business.',
    militarism: 0.2, expansionism: 0.4, isolationism: 0.1, mercantilism: 0.9,
    memoryBias: ['trade', 'prosperity', 'alliance', 'market'],
  },
  isolationist: {
    name: 'The Reclusive Kingdom',
    description: 'The outside world is dangerous. Borders must be strong. Self-sufficiency is the goal.',
    militarism: 0.5, expansionism: 0.1, isolationism: 0.9, mercantilism: 0.2,
    memoryBias: ['invasion', 'betrayal', 'independence', 'survival'],
  },
  diplomat: {
    name: 'The Federation',
    description: 'Alliances and mutual prosperity. Power through coalition, not conquest.',
    militarism: 0.2, expansionism: 0.3, isolationism: 0.1, mercantilism: 0.6,
    memoryBias: ['alliance', 'treaty', 'betrayal', 'cooperation'],
  },
  zealot: {
    name: 'The Holy Empire',
    description: 'Divine mandate justifies all expansion. Heretics must be converted or eliminated.',
    militarism: 0.7, expansionism: 0.8, isolationism: 0.4, mercantilism: 0.3,
    memoryBias: ['crusade', 'faith', 'conquest', 'heresy'],
  },
}
```

---

## 6. Agent System

### 6.1 The `think()` Method

```typescript
// src/agents/agent.ts

export class CivilizationAgent {
  constructor(
    private civId: string,
    private personality: PersonalityArchetype,
    private memory: AgentMemory,
  ) {}

  async think(world: WorldState): Promise<Decision> {
    const myCiv = world.civilizations[this.civId]
    const isHighStakes = this.detectHighStakes(myCiv, world)
    const model = isHighStakes ? MODELS.pro : MODELS.flash

    const relevantMemory = await this.memory.getRelevant(10)
    const prompt = buildDecisionPrompt(myCiv, world, this.personality, relevantMemory)

    const response = await deepseek.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: AGENT_SYSTEM_PROMPT(this.personality) },
        { role: 'user',   content: prompt },
      ],
      response_format: { type: 'json_object' },
      // @ts-ignore deepseek extended params
      thinking: isHighStakes ? { type: 'enabled' } : undefined,
      reasoning_effort: isHighStakes ? 'high' : undefined,
    })

    const raw = response.choices[0].message.content!
    return parseDecision(raw)  // validates schema, throws on invalid
  }

  private detectHighStakes(civ: CivilizationState, world: WorldState): boolean {
    // Use Pro model when: at war, proposing alliance, stability < 30, military threat nearby
    const atWar = civ.military.atWarWith.length > 0
    const lowStability = civ.resources.stability < 30
    const threatNearby = Object.values(world.civilizations).some(
      c => c.military.atWarWith.includes(this.civId)
    )
    return atWar || lowStability || threatNearby
  }
}
```

### 6.2 Decision Prompt Template

```typescript
// src/agents/prompts.ts

export const AGENT_SYSTEM_PROMPT = (p: PersonalityArchetype) => `
You are the ruling council of a civilization in a strategic simulation.

YOUR IDENTITY: ${p.name}
YOUR NATURE: ${p.description}

DECISION FRAMEWORK:
- Militarism tendency: ${p.militarism} (0=pacifist, 1=warmonger)
- Expansionism: ${p.expansionism} (0=content, 1=always expanding)
- Isolationism: ${p.isolationism} (0=open, 1=closed borders)
- Mercantilism: ${p.mercantilism} (0=subsistence, 1=trade-focused)

You MUST respond with valid JSON matching this exact schema:
{
  "action": <ActionType>,
  "targets": [<civilization_id>, ...],
  "reasoning_summary": "<1-2 sentence summary for the record>",
  "diary_entry": "<narrative paragraph in first-person as your civilization>",
  "diary_importance": <1-10>,
  "diary_tags": [<tag>, ...]
}

Your personality should deeply influence every decision. A conqueror surrounded by 
weak neighbors attacks. A merchant proposes trade. An isolationist builds walls.
Act consistently with your history.
`

export const buildDecisionPrompt = (
  civ: CivilizationState,
  world: WorldState,
  personality: PersonalityArchetype,
  memory: DiaryEntry[],
): string => `
## TURN ${world.turn} — SITUATION REPORT

### YOUR CIVILIZATION: ${civ.name}
Resources: Food=${civ.resources.food} | Gold=${civ.resources.gold} | Military=${civ.resources.military}
Population: ${civ.resources.population} | Stability: ${civ.resources.stability}/100
Territories controlled: ${civ.territories.length}
Current wars: ${civ.military.atWarWith.join(', ') || 'none'}

### DIPLOMATIC RELATIONS
${Object.entries(civ.relations)
  .map(([id, status]) => `- ${world.civilizations[id]?.name}: ${status}`)
  .join('\n')}

### OTHER CIVILIZATIONS (visible intelligence)
${Object.values(world.civilizations)
  .filter(c => c.id !== civ.id && c.isAlive)
  .map(c => `- ${c.name}: Military=${c.resources.military}, Territories=${c.territories.length}, Status=${civ.relations[c.id] || 'neutral'}`)
  .join('\n')}

### RECENT WORLD EVENTS
${world.globalEvents.slice(-5).map(e => `- Turn ${e.turn}: ${e.description}`).join('\n') || 'None'}

### YOUR MEMORY (most relevant past events)
${memory.map(m => `- Turn ${m.turn} [importance: ${m.importance}]: ${m.entry}`).join('\n') || 'No significant past events recorded.'}

Based on all of the above, decide your action for this turn.
Your personality is "${personality.name}" — act accordingly.
Respond with valid JSON only.
`
```

---

## 7. Turn Orchestrator

```typescript
// src/engine/tick.ts

export async function advanceTurn(db: Database): Promise<WorldState> {
  // 1. Load current world state
  const current = loadLatestWorldState(db)
  const nextTurn = current.turn + 1

  // 2. Apply passive resource changes
  let nextState = applyResourceTick(current)

  // 3. Run all agents in parallel (Promise.all)
  const agents = loadAllAgents(db)  // one per living civilization
  const decisions = await Promise.all(
    agents.map(agent => agent.think(nextState))
  )

  // 4. Apply decisions to world state (order matters: war > trade > expand)
  nextState = applyDecisions(nextState, decisions, agents)

  // 5. Check for civilization deaths (stability = 0, population = 0)
  nextState = checkSurvival(nextState)

  // 6. Persist everything
  saveWorldSnapshot(db, nextTurn, nextState)
  saveDecisions(db, nextTurn, decisions, agents)
  saveDiaryEntries(db, nextTurn, decisions, agents)

  return nextState
}
```

### Resource Tick Rules

| Resource | Change per turn |
|----------|----------------|
| Food | +terrain bonus − population consumption |
| Population | +1% if food > 0, −2% if food < 0 |
| Stability | −5 per war active, +2 if no wars and food > 0 |
| Gold | +10 base, +trade bonus per active trade relation |
| Military | stays constant unless explicitly invested or lost in war |

### Decision Application Order

1. `declare_war` — update relations, mark combatants
2. `sue_for_peace` — if both sides agree, end war
3. `propose_alliance` / `trade` — if target is willing (check last decision), update relations
4. `expand` — take one adjacent neutral hex
5. `fortify` / `invest_*` — update resources
6. `idle` — no-op

**Conflict resolution**: if two civs both `expand` into the same hex, the one with higher military gets it. Ties go to the civ with higher stability.

---

## 8. Map System

### Hex Grid
- Axial coordinate system (q, r)
- Default map: 20x20 hex grid (~400 tiles)
- Procedural generation: Perlin noise for terrain, seeded by `CHRONOS_SEED` env var

### Terrain Distribution
| Terrain | Target % | Food bonus | Gold bonus | Military bonus |
|---------|----------|------------|------------|----------------|
| plains  | 40% | +3 | 0 | 0 |
| forest  | 20% | +1 | 0 | +2 (defense) |
| mountain| 15% | 0 | +2 | +3 (defense) |
| coast   | 15% | +2 | +3 | 0 |
| desert  | 10% | 0 | +1 | 0 |

### Starting Conditions
- 6 civilizations by default (configurable via `CHRONOS_CIV_COUNT`)
- Each starts with 3 adjacent tiles
- Starting positions: maximally spread across map (Poisson disk sampling)
- Starting resources: Food=50, Gold=30, Military=100, Population=100, Stability=80

---

## 9. API Routes

### `POST /api/simulation/tick`
Advances the simulation by one turn. Runs all agents.
```typescript
// Request: empty body
// Response:
{
  turn: number
  decisions: Array<{
    civilizationId: string
    civilizationName: string
    action: ActionType
    reasoning_summary: string
    modelUsed: 'pro' | 'flash'
    tokensUsed: number
  }>
  newState: WorldState
}
```

### `POST /api/simulation/inject`
Injects a world event into the current turn.
```typescript
// Request:
{
  type: EventType
  target?: string  // civilization_id, null = global
  payload: Record<string, unknown>
  description: string
}
// Response: { success: boolean, event: WorldEvent }
```

### `GET /api/simulation/status`
Returns current world state.
```typescript
// Response: WorldState & { turn: number, aliveCount: number }
```

### `GET /api/agents/[id]/diary`
Returns diary entries for a civilization.
```typescript
// Query: ?limit=20&minImportance=1
// Response: { entries: DiaryEntry[], civilizationName: string }
```

### `GET /api/agents/[id]/decision`
Returns the last decision + full reasoning of a civilization.
```typescript
// Response: { decision: Decision, reasoning: string, turn: number }
```

---

## 10. World Event Types

```typescript
export type EventType =
  | 'drought'         // target civ: food -= 30 for 3 turns
  | 'plague'          // target civ: population -= 20%
  | 'gold_rush'       // target region: gold bonus x2 for 5 turns
  | 'earthquake'      // destroys 2 random territories of target civ
  | 'technological_advance'  // target civ: military += 50
  | 'cultural_renaissance'   // target civ: stability += 30
  | 'barbarian_invasion'     // global: random civ loses 1 territory
  | 'trade_route_discovered' // two civs: +20 gold/turn if they form trade
  | 'assassination'          // target civ: stability -= 20, relations volatile
```

---

## 11. Observer UI

### Layout
```
┌─────────────────────────────────────────────────────────┐
│  CHRONOS                           Turn 42  [▶ PAUSE ◼]  │
├──────────────────────┬──────────────────────────────────┤
│                      │  Selected: The Merchant Republic  │
│    WorldMap.tsx       │  ┌─────────────────────────────┐ │
│    (Pixi.js canvas)  │  │ AgentPanel.tsx               │ │
│                      │  │ Resources, military, diary   │ │
│                      │  └─────────────────────────────┘ │
│                      │                                  │
│                      │  DiaryViewer.tsx                 │
│                      │  Timeline of diary entries       │
├──────────────────────┴──────────────────────────────────┤
│  EventLog.tsx — scrollable global feed                   │
│  [+ Inject Event]                                        │
└─────────────────────────────────────────────────────────┘
```

### WorldMap.tsx — Pixi.js Implementation
- Each hex tile is a PIXI.Graphics hexagon
- Civilization territory: filled with civ color at 70% opacity
- Borders between same-civ tiles: not drawn (smooth territory)
- Borders between different civs: 2px solid line
- War state: animated red pulse on border between combatants
- Click on tile → selects civilization that controls it
- Hover on tile → tooltip with terrain, resources, controller

### AgentPanel.tsx
- Civilization name + color badge
- Resource bars (visual progress bars)
- Personality tag
- Last action taken this turn + reasoning summary
- Button: "View Full Diary"
- Diplomatic relations list (flags per status)

### DiaryViewer.tsx
- Chronological timeline (vertical)
- Each entry: turn number, importance badge (color-coded 1-10), tags, narrative text
- Filter by tags or importance
- Entries marked importance >= 8 are highlighted as "Historic Moments"

### TickControls.tsx
- Play (auto-advance every N seconds) / Pause / Step once
- Speed slider: 1s / 3s / 10s per turn
- Turn counter display
- Agent reasoning mode toggle (show/hide reasoning in event log)

---

## 12. Environment Variables

```bash
# .env.local
DEEPSEEK_API_KEY=sk-...

# Simulation config
CHRONOS_SEED=12345              # map generation seed (any integer)
CHRONOS_CIV_COUNT=6             # number of civilizations (4-8)
CHRONOS_AUTO_TICK=false         # auto-advance on startup
CHRONOS_TICK_INTERVAL=5000      # ms between auto-ticks

# Model overrides (optional)
CHRONOS_ALWAYS_PRO=false        # force V4-Pro for all decisions (expensive)
```

---

## 13. Build Phases

Do not proceed to Phase N+1 until Phase N passes its tests.

### Phase 1 — World Engine (no AI)
**Files**: `src/engine/`, `src/db/`, `tests/engine/`
**Deliverable**: `advanceTurn()` works with hardcoded "idle" decisions. Map generates. Resources tick correctly. Tests pass.

### Phase 2 — Agent System
**Files**: `src/agents/`, `src/lib/deepseek.ts`
**Deliverable**: A single agent can receive a `WorldState` and return a valid `Decision`. Diary entries are saved to SQLite. Memory retrieval works.

### Phase 3 — Full Simulation Loop
**Files**: `src/app/api/simulation/`
**Deliverable**: All API routes work. Full turn runs all agents in parallel. Decisions are applied correctly. 10-turn smoke test passes.

### Phase 4 — Observer UI
**Files**: `src/components/`, `src/app/page.tsx`
**Deliverable**: Map renders with territories. Clicking a civilization opens its panel. Event log scrolls in real-time. Diary viewer shows history.

### Phase 5 — Polish & Injection
**Files**: `src/components/InjectEvent.tsx`, `src/app/api/simulation/inject/`
**Deliverable**: Human can inject events via UI. Auto-tick works. Speed controls function. All agent thoughts visible in event log.

---

## 14. Key Constraints

- **No global mutable state** — world state lives in SQLite, not in-memory
- **Agents are stateless** — `CivilizationAgent` is instantiated per turn, memory is loaded from DB
- **All AI calls use structured output** — `response_format: { type: 'json_object' }` always
- **Fail gracefully** — if an agent API call fails, that civ takes `idle` action and logs the error
- **No streaming** in agent decisions — we need complete JSON before applying decisions
- **Parallel agent calls** — use `Promise.all()`, not sequential `await`
- **Token logging** — always save `tokensUsed` per decision for cost tracking

---

## 15. Glossary

| Term | Definition |
|------|-----------|
| Turn | One simulation cycle; all agents decide once |
| Tick | Synonym for Turn (used in code) |
| Agent | LLM-backed decision-maker for one civilization |
| Diary | Persistent narrative log of an agent's experience |
| Memory | Subset of diary entries fed into the agent prompt |
| Observer | The human user watching the simulation |
| High-stakes | Turn where war, threat, or instability triggers V4-Pro |
