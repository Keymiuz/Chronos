import { NextRequest, NextResponse } from 'next/server'
import { insertWorldEvent, loadLatestWorldState, saveWorldSnapshot } from '@/db/queries'
import { getDatabase } from '@/db/migrate'
import { applyInjectedEvent, createWorldEvent, type InjectEventInput } from '@/engine/events'
import type { EventType } from '@/engine/world'

export const runtime = 'nodejs'

function isValidType(type: unknown): type is EventType {
  return [
    'drought',
    'plague',
    'gold_rush',
    'earthquake',
    'technological_advance',
    'cultural_renaissance',
    'barbarian_invasion',
    'trade_route_discovered',
    'assassination',
  ].includes(String(type))
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<InjectEventInput>

    if (!isValidType(body.type) || typeof body.description !== 'string' || !body.payload) {
      return NextResponse.json({ error: 'Invalid event payload.' }, { status: 400 })
    }

    const db = getDatabase()
    const world = loadLatestWorldState(db)

    if (!world) {
      return NextResponse.json({ error: 'World state unavailable.' }, { status: 500 })
    }

    if (body.target && !world.civilizations[body.target] && !world.map.some((tile) => tile.id === body.target)) {
      return NextResponse.json({ error: 'Event target does not exist in this world.' }, { status: 400 })
    }

    const draftEvent = createWorldEvent(
      {
        type: body.type,
        target: body.target ?? null,
        payload: body.payload,
        description: body.description,
      },
      world.turn,
      0,
    )

    const { id: _ignoredId, ...persistableEvent } = draftEvent
    const eventId = insertWorldEvent(db, persistableEvent)
    const event = { ...draftEvent, id: eventId }
    const nextWorld = applyInjectedEvent(world, event)

    saveWorldSnapshot(db, nextWorld)

    return NextResponse.json({ success: true, event })
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Could not inject event.',
      },
      { status: 500 },
    )
  }
}
