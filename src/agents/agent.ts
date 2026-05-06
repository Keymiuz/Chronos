import { getDeepseekClient, MODELS } from '@/lib/deepseek'
import { logger } from '@/lib/logger'
import type {
  ChatCompletion,
  ChatCompletionCreateParamsNonStreaming,
} from 'openai/resources/chat/completions'
import type { AgentMemory } from '@/agents/memory'
import type { PersonalityArchetype } from '@/agents/personalities'
import { AGENT_SYSTEM_PROMPT, buildDecisionPrompt } from '@/agents/prompts'
import type { CivilizationState, WorldState } from '@/engine/world'

export type ActionType =
  | 'expand'
  | 'fortify'
  | 'trade'
  | 'propose_alliance'
  | 'declare_war'
  | 'sue_for_peace'
  | 'invest_economy'
  | 'invest_military'
  | 'idle'

export interface Decision {
  action: ActionType
  targets: string[]
  reasoning_summary: string
  diary_entry: string
  diary_importance: number
  diary_tags: string[]
}

export interface AgentTurnResult {
  civilizationId: string
  civilizationName: string
  decision: Decision
  reasoning: string
  modelUsed: 'pro' | 'flash'
  tokensUsed: number
}

const ACTIONS: ActionType[] = [
  'expand',
  'fortify',
  'trade',
  'propose_alliance',
  'declare_war',
  'sue_for_peace',
  'invest_economy',
  'invest_military',
  'idle',
]

const ACTION_ALIASES: Record<string, ActionType> = {
  expand: 'expand',
  expansion: 'expand',
  fortify: 'fortify',
  fortress: 'fortify',
  defend: 'fortify',
  trade: 'trade',
  propose_trade: 'trade',
  alliance: 'propose_alliance',
  ally: 'propose_alliance',
  propose_alliance: 'propose_alliance',
  declare_war: 'declare_war',
  war: 'declare_war',
  attack: 'declare_war',
  invade: 'declare_war',
  sue_for_peace: 'sue_for_peace',
  peace: 'sue_for_peace',
  ceasefire: 'sue_for_peace',
  invest_economy: 'invest_economy',
  economy: 'invest_economy',
  economic: 'invest_economy',
  recruit: 'invest_military',
  invest_military: 'invest_military',
  military: 'invest_military',
  mobilize: 'invest_military',
  idle: 'idle',
  wait: 'idle',
}

type DeepSeekChatCompletionRequest = ChatCompletionCreateParamsNonStreaming & {
  thinking?: { type: 'enabled' }
  reasoning_effort?: 'high'
}

function buildIdleDecision(reason: string): Decision {
  return {
    action: 'idle',
    targets: [],
    reasoning_summary: reason,
    diary_entry: `We held our position this turn. ${reason}`,
    diary_importance: 2,
    diary_tags: ['idle'],
  }
}

function normalizeAction(rawAction: unknown): ActionType | null {
  if (typeof rawAction !== 'string') {
    return null
  }

  const normalizedKey = rawAction.trim().toLowerCase().replace(/\s+/g, '_')
  return ACTION_ALIASES[normalizedKey] ?? null
}

export function parseDecision(raw: string): Decision {
  const parsed = JSON.parse(raw) as Partial<Decision>

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Decision payload is not a valid object.')
  }

  const normalizedAction = normalizeAction(parsed.action)

  if (!normalizedAction || !ACTIONS.includes(normalizedAction)) {
    throw new Error(`Invalid action received: ${String(parsed.action)}`)
  }

  if (!Array.isArray(parsed.targets) || parsed.targets.some((target) => typeof target !== 'string')) {
    throw new Error('Decision targets must be a string array.')
  }

  if (typeof parsed.reasoning_summary !== 'string' || parsed.reasoning_summary.trim().length === 0) {
    throw new Error('Decision reasoning_summary must be a non-empty string.')
  }

  if (typeof parsed.diary_entry !== 'string' || parsed.diary_entry.trim().length === 0) {
    throw new Error('Decision diary_entry must be a non-empty string.')
  }

  if (typeof parsed.diary_importance !== 'number' || !Number.isFinite(parsed.diary_importance)) {
    throw new Error('Decision diary_importance must be numeric.')
  }

  if (
    !Array.isArray(parsed.diary_tags) ||
    parsed.diary_tags.some((tag) => typeof tag !== 'string')
  ) {
    throw new Error('Decision diary_tags must be a string array.')
  }

  return {
    action: normalizedAction,
    targets: parsed.targets,
    reasoning_summary: parsed.reasoning_summary.trim(),
    diary_entry: parsed.diary_entry.trim(),
    diary_importance: Math.max(1, Math.min(10, Math.round(parsed.diary_importance))),
    diary_tags: parsed.diary_tags,
  }
}

function normalizeTargets(
  decision: Decision,
  world: WorldState,
  civilizationId: string,
): Decision {
  const byId = new Map(Object.values(world.civilizations).map((entry) => [entry.id.toLowerCase(), entry.id]))
  const byName = new Map(
    Object.values(world.civilizations).map((entry) => [entry.name.toLowerCase(), entry.id]),
  )
  const sanitizedTargets = decision.targets
    .map((target) => target.trim())
    .map((target) => {
      const lower = target.toLowerCase()
      const slug = lower.replace(/\s+/g, '-')
      return byId.get(lower) ?? byId.get(slug) ?? byName.get(lower) ?? null
    })
    .filter((targetId): targetId is string => Boolean(targetId))
    .filter((targetId) => targetId !== civilizationId)

  return {
    ...decision,
    targets: [...new Set(sanitizedTargets)],
  }
}

export class CivilizationAgent {
  constructor(
    private civilizationId: string,
    private personality: PersonalityArchetype,
    private memory: AgentMemory,
  ) {}

  async think(world: WorldState) {
    const result = await this.decide(world)
    return result.decision
  }

  async decide(world: WorldState): Promise<AgentTurnResult> {
    const civilization = world.civilizations[this.civilizationId]
    const isHighStakes = this.detectHighStakes(civilization, world)
    const modelUsed: 'pro' | 'flash' =
      process.env.CHRONOS_ALWAYS_PRO === 'true' || isHighStakes ? 'pro' : 'flash'
    const fallbackDecision = buildIdleDecision(
      'The council could not reach a reliable strategic conclusion.',
    )

    try {
      const memory = await this.memory.getRelevant(10)
      const prompt = buildDecisionPrompt(civilization, world, this.personality, memory)
      const client = getDeepseekClient()

      const request: DeepSeekChatCompletionRequest = {
        model: MODELS[modelUsed],
        messages: [
          { role: 'system', content: AGENT_SYSTEM_PROMPT(this.personality) },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        thinking: modelUsed === 'pro' ? { type: 'enabled' } : undefined,
        reasoning_effort: modelUsed === 'pro' ? 'high' : undefined,
      }
      const response = (await client.chat.completions.create(request)) as ChatCompletion

      const rawContent = response.choices[0]?.message?.content

      if (!rawContent) {
        throw new Error('DeepSeek returned an empty response.')
      }

      const decision = normalizeTargets(parseDecision(rawContent), world, civilization.id)
      const reasoningContent =
        ((response.choices[0]?.message as { reasoning_content?: string } | undefined)?.reasoning_content ??
          decision.reasoning_summary)

      return {
        civilizationId: civilization.id,
        civilizationName: civilization.name,
        decision,
        reasoning: reasoningContent,
        modelUsed,
        tokensUsed: response.usage?.total_tokens ?? 0,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown agent failure'
      logger.error({
        scope: 'agent:decide',
        message: `Agent ${civilization.id} failed and will idle.`,
        details: {
          civilizationId: civilization.id,
          modelUsed,
          error: message,
        },
      })

      return {
        civilizationId: civilization.id,
        civilizationName: civilization.name,
        decision: buildIdleDecision(`Fallback engaged: ${message}`),
        reasoning: message,
        modelUsed,
        tokensUsed: 0,
      }
    }
  }

  private detectHighStakes(civilization: CivilizationState, world: WorldState) {
    const atWar = civilization.military.atWarWith.length > 0
    const lowStability = civilization.resources.stability < 30
    const threatNearby = Object.values(world.civilizations).some((entry) =>
      entry.military.atWarWith.includes(this.civilizationId),
    )

    return atWar || lowStability || threatNearby
  }
}
