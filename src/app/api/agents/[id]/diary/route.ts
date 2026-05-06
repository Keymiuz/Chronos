import { NextRequest, NextResponse } from 'next/server'
import { getCivilizationName, listDiaryEntries } from '@/db/queries'
import { getDatabase } from '@/db/migrate'

export const runtime = 'nodejs'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params
  const searchParams = request.nextUrl.searchParams
  const limit = Number(searchParams.get('limit') ?? 20)
  const minImportance = Number(searchParams.get('minImportance') ?? 1)
  const db = getDatabase()

  return NextResponse.json({
    entries: listDiaryEntries(db, id, Math.max(1, limit), Math.max(1, minImportance)),
    civilizationName: getCivilizationName(db, id),
  })
}
