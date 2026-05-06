import type { DiaryEntry } from '@/agents/memory'
import type { PersonalityArchetype } from '@/agents/personalities'
import type { CivilizationState, WorldState } from '@/engine/world'

export const AGENT_SYSTEM_PROMPT = (personality: PersonalityArchetype) => `
You are the ruling council of a civilization in a strategic simulation.

YOUR IDENTITY: ${personality.name}
YOUR NATURE: ${personality.description}

DECISION FRAMEWORK:
- Militarism tendency: ${personality.militarism} (0=pacifist, 1=warmonger)
- Expansionism: ${personality.expansionism} (0=content, 1=always expanding)
- Isolationism: ${personality.isolationism} (0=open, 1=closed borders)
- Mercantilism: ${personality.mercantilism} (0=subsistence, 1=trade-focused)

You MUST respond with valid JSON matching this exact schema:
{
  "action": <ActionType>,
  "targets": [<civilization_id>, ...],
  "reasoning_summary": "<1-2 sentence summary for the record>",
  "diary_entry": "<narrative paragraph in first-person as your civilization>",
  "diary_importance": <1-10>,
  "diary_tags": [<tag>, ...]
}

Allowed action values (use exactly one):
- "expand"
- "fortify"
- "trade"
- "propose_alliance"
- "declare_war"
- "sue_for_peace"
- "invest_economy"
- "invest_military"
- "idle"

Your personality should deeply influence every decision. A conqueror surrounded by
weak neighbors attacks. A merchant proposes trade. An isolationist builds walls.
Act consistently with your history.
`

export const buildDecisionPrompt = (
  civilization: CivilizationState,
  world: WorldState,
  personality: PersonalityArchetype,
  memory: DiaryEntry[],
) => `
## TURN ${world.turn} - SITUATION REPORT

### YOUR CIVILIZATION: ${civilization.name}
Resources: Food=${civilization.resources.food} | Gold=${civilization.resources.gold} | Military=${civilization.resources.military}
Population: ${civilization.resources.population} | Stability: ${civilization.resources.stability}/100
Territories controlled: ${civilization.territories.length}
Current wars: ${civilization.military.atWarWith.join(', ') || 'none'}

### DIPLOMATIC RELATIONS
${Object.entries(civilization.relations)
  .map(([id, status]) => `- ${world.civilizations[id]?.name ?? id}: ${status}`)
  .join('\n')}

### OTHER CIVILIZATIONS (visible intelligence)
${Object.values(world.civilizations)
  .filter((entry) => entry.id !== civilization.id && entry.isAlive)
  .map(
    (entry) =>
      `- ${entry.name}: Military=${entry.resources.military}, Territories=${entry.territories.length}, Status=${civilization.relations[entry.id] || 'neutral'}`,
  )
  .join('\n')}

### RECENT WORLD EVENTS
${world.globalEvents.slice(-5).map((event) => `- Turn ${event.turn}: ${event.description}`).join('\n') || 'None'}

### YOUR MEMORY (most relevant past events)
${memory.map((entry) => `- Turn ${entry.turn} [importance: ${entry.importance}]: ${entry.entry}`).join('\n') || 'No significant past events recorded.'}

Based on all of the above, decide your action for this turn.
Your personality is "${personality.name}" - act accordingly.
For "targets", use civilization IDs only (never names):
${Object.values(world.civilizations)
  .filter((entry) => entry.id !== civilization.id && entry.isAlive)
  .map((entry) => `- ${entry.id} (${entry.name})`)
  .join('\n')}
Respond with valid JSON only.
`
