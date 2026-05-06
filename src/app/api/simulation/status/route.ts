import { NextResponse } from 'next/server'
import { listRecentDecisions, loadLatestWorldState } from '@/db/queries'
import { getDatabase } from '@/db/migrate'
import { ensureAutoTickStarted } from '@/engine/tick'
import { isDeepseekConfigured, MODELS } from '@/lib/deepseek'

export const runtime = 'nodejs'

export async function GET() {
  ensureAutoTickStarted()
  const db = getDatabase()
  const world = loadLatestWorldState(db)

  if (!world) {
    return NextResponse.json({ error: 'World state unavailable.' }, { status: 500 })
  }

  return NextResponse.json({
    ...world,
    turn: world.turn,
    aliveCount: Object.values(world.civilizations).filter((civilization) => civilization.isAlive).length,
    aiConfigured: isDeepseekConfigured(),
    aiModels: MODELS,
    recentDecisions: listRecentDecisions(db, 80),
  })
}
