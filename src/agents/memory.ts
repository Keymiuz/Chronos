import type Database from 'better-sqlite3'
import { listDiaryEntries } from '@/db/queries'

export interface DiaryEntry {
  id: number
  civilizationId: string
  turn: number
  entry: string
  importance: number
  tags: string[]
  createdAt: number
}

export class AgentMemory {
  constructor(
    private db: Database.Database,
    private civilizationId: string,
    private biasTags: string[] = [],
  ) {}

  async getRelevant(limit: number) {
    const entries = listDiaryEntries(this.db, this.civilizationId, 50, 1)

    return entries
      .sort((left, right) => this.scoreEntry(right) - this.scoreEntry(left))
      .slice(0, limit)
  }

  private scoreEntry(entry: DiaryEntry) {
    const biasHits = entry.tags.filter((tag) => this.biasTags.includes(tag)).length
    return entry.importance * 100 + entry.turn * 2 + biasHits * 25
  }
}
