import type Database from 'better-sqlite3'
import cron from 'node-cron'
import { CivilizationAgent, type AgentTurnResult, type Decision } from '@/agents/agent'
import { AgentMemory } from '@/agents/memory'
import { PERSONALITIES } from '@/agents/personalities'
import { loadCivilizationConfigs, loadLatestWorldState, saveDecision, saveDiaryEntry, saveWorldSnapshot } from '@/db/queries'
import { getDatabase } from '@/db/migrate'
import { applyActiveEvents } from '@/engine/events'
import { getNeighbors } from '@/engine/map'
import { applyResourceTick } from '@/engine/resources'
import { checkSurvival, cloneWorldState, markWarState, setRelation, transferTile, type HexTile, type WorldState } from '@/engine/world'
import { logger } from '@/lib/logger'

export interface TickResponseDecision {
  civilizationId: string
  civilizationName: string
  action: Decision['action']
  reasoning_summary: string
  modelUsed: 'pro' | 'flash'
  tokensUsed: number
}

export interface AdvanceTurnResult {
  newState: WorldState
  decisions: TickResponseDecision[]
}

function getExpansionCandidate(world: WorldState, civilizationId: string) {
  const civilization = world.civilizations[civilizationId]

  if (!civilization || civilization.territories.length === 0) {
    return null
  }

  const seen = new Set<string>()
  const frontier: HexTile[] = []

  for (const territoryId of civilization.territories) {
    for (const neighbor of getNeighbors(world.map, territoryId)) {
      if (neighbor.controlledBy !== null || seen.has(neighbor.id)) {
        continue
      }

      seen.add(neighbor.id)
      frontier.push(neighbor)
    }
  }

  if (frontier.length === 0) {
    return null
  }

  return frontier.sort((left, right) => {
    const leftScore =
      (left.resourceBonus.food ?? 0) * 3 +
      (left.resourceBonus.gold ?? 0) * 2 +
      (left.resourceBonus.military ?? 0)
    const rightScore =
      (right.resourceBonus.food ?? 0) * 3 +
      (right.resourceBonus.gold ?? 0) * 2 +
      (right.resourceBonus.military ?? 0)

    return rightScore - leftScore
  })[0]
}

function applyWarDeclarations(world: WorldState, results: AgentTurnResult[]) {
  for (const result of results) {
    if (result.decision.action !== 'declare_war') {
      continue
    }

    const targetId = result.decision.targets[0]

    if (!targetId || !world.civilizations[targetId]?.isAlive) {
      continue
    }

    setRelation(world, result.civilizationId, targetId, 'war')
    markWarState(world, result.civilizationId, targetId, true)
  }
}

function applyPeaceRequests(world: WorldState, results: AgentTurnResult[]) {
  const lookup = new Map(results.map((result) => [result.civilizationId, result]))

  for (const result of results) {
    if (result.decision.action !== 'sue_for_peace') {
      continue
    }

    const targetId = result.decision.targets[0]
    const counterpart = targetId ? lookup.get(targetId) : null

    if (
      !targetId ||
      !counterpart ||
      counterpart.decision.action !== 'sue_for_peace' ||
      counterpart.decision.targets[0] !== result.civilizationId
    ) {
      continue
    }

    setRelation(world, result.civilizationId, targetId, 'neutral')
    markWarState(world, result.civilizationId, targetId, false)
  }
}

function applyMutualDiplomacy(world: WorldState, results: AgentTurnResult[]) {
  const lookup = new Map(results.map((result) => [result.civilizationId, result]))

  for (const result of results) {
    const action = result.decision.action

    if (action !== 'trade' && action !== 'propose_alliance') {
      continue
    }

    const targetId = result.decision.targets[0]
    const counterpart = targetId ? lookup.get(targetId) : null

    if (
      !targetId ||
      !counterpart ||
      counterpart.decision.action !== action ||
      counterpart.decision.targets[0] !== result.civilizationId
    ) {
      continue
    }

    setRelation(world, result.civilizationId, targetId, action === 'trade' ? 'trade' : 'allied')
  }
}

function applyExpansion(world: WorldState, results: AgentTurnResult[]) {
  const claims = new Map<string, AgentTurnResult[]>()

  for (const result of results) {
    if (result.decision.action !== 'expand') {
      continue
    }

    const targetTile = getExpansionCandidate(world, result.civilizationId)

    if (!targetTile) {
      continue
    }

    const existingClaims = claims.get(targetTile.id) ?? []
    existingClaims.push(result)
    claims.set(targetTile.id, existingClaims)
  }

  for (const [tileId, contenders] of claims.entries()) {
    const winner = contenders.sort((left, right) => {
      const leftCivilization = world.civilizations[left.civilizationId]
      const rightCivilization = world.civilizations[right.civilizationId]

      if (leftCivilization.military.strength !== rightCivilization.military.strength) {
        return rightCivilization.military.strength - leftCivilization.military.strength
      }

      return rightCivilization.resources.stability - leftCivilization.resources.stability
    })[0]

    transferTile(world, tileId, winner.civilizationId)
  }
}

function applyInvestments(world: WorldState, results: AgentTurnResult[]) {
  for (const result of results) {
    const civilization = world.civilizations[result.civilizationId]

    switch (result.decision.action) {
      case 'fortify': {
        if (civilization.resources.gold < 5) {
          break
        }

        civilization.resources.gold -= 5
        civilization.resources.military += 10
        civilization.military.strength += 10
        break
      }
      case 'invest_economy': {
        if (civilization.resources.gold < 10) {
          break
        }

        civilization.resources.gold -= 10
        civilization.resources.food += 15
        civilization.resources.population += 5
        civilization.resources.stability = Math.min(100, civilization.resources.stability + 2)
        break
      }
      case 'invest_military': {
        if (civilization.resources.gold < 15) {
          break
        }

        civilization.resources.gold -= 15
        civilization.resources.military += 20
        civilization.military.strength += 20
        break
      }
    }
  }
}

function applyDecisions(world: WorldState, results: AgentTurnResult[]) {
  const nextWorld = cloneWorldState(world)

  applyWarDeclarations(nextWorld, results)
  applyPeaceRequests(nextWorld, results)
  applyMutualDiplomacy(nextWorld, results)
  applyExpansion(nextWorld, results)
  applyInvestments(nextWorld, results)

  return nextWorld
}

function buildAgents(db: Database.Database, world: WorldState) {
  const civilizationConfigs = loadCivilizationConfigs(db)

  return civilizationConfigs
    .map((configuration) => {
      const civilization = world.civilizations[configuration.id]
      const personalityKey = configuration.personality.key
      const personality = PERSONALITIES[personalityKey]

      if (!civilization || !civilization.isAlive || !personality) {
        return null
      }

      return new CivilizationAgent(
        civilization.id,
        personality,
        new AgentMemory(db, civilization.id, personality.memoryBias),
      )
    })
    .filter((agent): agent is CivilizationAgent => Boolean(agent))
}

let autoTickStarted = false
let lastAutoTickAt = 0
let activeTurn: Promise<AdvanceTurnResult> | null = null

export async function advanceTurnExclusive(db: Database.Database) {
  if (!activeTurn) {
    activeTurn = advanceTurn(db).finally(() => {
      activeTurn = null
    })
  }

  return activeTurn
}

export function ensureAutoTickStarted() {
  const autoTickEnabled = process.env.CHRONOS_AUTO_TICK !== 'false'

  if (autoTickStarted || !autoTickEnabled) {
    return
  }

  const intervalMs = Math.max(1000, Number(process.env.CHRONOS_TICK_INTERVAL ?? 5000))

  cron.schedule('* * * * * *', async () => {
    const now = Date.now()

    if (now - lastAutoTickAt < intervalMs) {
      return
    }

    lastAutoTickAt = now

    try {
      await advanceTurnExclusive(getDatabase())
    } catch (error) {
      logger.error({
        scope: 'engine:auto-tick',
        message: 'Automatic tick failed.',
        details: {
          error: error instanceof Error ? error.message : 'Unknown error',
        },
      })
    }
  })

  autoTickStarted = true
}

export async function advanceTurn(db: Database.Database): Promise<AdvanceTurnResult> {
  const currentWorld = loadLatestWorldState(db)

  if (!currentWorld) {
    throw new Error('World state has not been initialized.')
  }

  const nextTurn = currentWorld.turn + 1
  let nextWorld = cloneWorldState(currentWorld)
  nextWorld.turn = nextTurn
  nextWorld = applyActiveEvents(nextWorld)
  nextWorld = applyResourceTick(nextWorld)

  const agents = buildAgents(db, nextWorld)
  const results = await Promise.all(agents.map((agent) => agent.decide(nextWorld)))

  nextWorld = applyDecisions(nextWorld, results)
  nextWorld = checkSurvival(nextWorld)

  saveWorldSnapshot(db, nextWorld)

  for (const result of results) {
    saveDecision(db, {
      civilizationId: result.civilizationId,
      turn: nextTurn,
      decision: result.decision as unknown as Record<string, unknown>,
      reasoning: result.reasoning,
      modelUsed: result.modelUsed,
      tokensUsed: result.tokensUsed,
    })

    saveDiaryEntry(db, {
      civilizationId: result.civilizationId,
      turn: nextTurn,
      entry: result.decision.diary_entry,
      importance: result.decision.diary_importance,
      tags: result.decision.diary_tags,
    })
  }

  return {
    newState: nextWorld,
    decisions: results.map((result) => ({
      civilizationId: result.civilizationId,
      civilizationName: result.civilizationName,
      action: result.decision.action,
      reasoning_summary: result.decision.reasoning_summary,
      modelUsed: result.modelUsed,
      tokensUsed: result.tokensUsed,
    })),
  }
}
