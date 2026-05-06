import { NextResponse } from 'next/server'
import { getCivilizationName, getLastDecision } from '@/db/queries'
import { getDatabase } from '@/db/migrate'

export const runtime = 'nodejs'

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params
  const db = getDatabase()
  const latestDecision = getLastDecision(db, id)

  if (!latestDecision) {
    return NextResponse.json({ error: 'No decision recorded yet.' }, { status: 404 })
  }

  return NextResponse.json({
    civilizationName: getCivilizationName(db, id),
    decision: latestDecision.decision,
    reasoning: latestDecision.reasoning,
    turn: latestDecision.turn,
    modelUsed: latestDecision.modelUsed,
    tokensUsed: latestDecision.tokensUsed,
  })
}
