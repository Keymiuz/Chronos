import { NextResponse } from 'next/server'
import { getDatabase } from '@/db/migrate'
import { advanceTurnExclusive, ensureAutoTickStarted } from '@/engine/tick'

export const runtime = 'nodejs'

const MAX_BULK_TURNS = 250

interface TickRequestPayload {
  turns?: number
}

export async function POST(request: Request) {
  ensureAutoTickStarted()

  try {
    const payload = (await request.json().catch(() => ({}))) as TickRequestPayload
    const requestedTurns = Number(payload.turns ?? 1)
    const turns = Number.isFinite(requestedTurns)
      ? Math.max(1, Math.min(MAX_BULK_TURNS, Math.floor(requestedTurns)))
      : 1
    const db = getDatabase()
    let result = await advanceTurnExclusive(db)

    for (let index = 1; index < turns; index += 1) {
      result = await advanceTurnExclusive(db)
    }

    return NextResponse.json({
      requestedTurns,
      executedTurns: turns,
      turn: result.newState.turn,
      decisions: result.decisions,
      newState: result.newState,
    })
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Could not advance the simulation.',
      },
      { status: 500 },
    )
  }
}
