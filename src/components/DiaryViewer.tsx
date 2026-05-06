'use client'

import { useDeferredValue, useState } from 'react'
import type { DiaryEntryView } from '@/lib/store'

interface DiaryViewerProps {
  civilizationName: string | null
  entries: DiaryEntryView[]
}

function importanceTone(importance: number) {
  if (importance >= 8) {
    return 'border-amber-300/25 bg-amber-500/10 text-amber-100'
  }

  if (importance >= 5) {
    return 'border-sky-300/20 bg-sky-500/10 text-sky-100'
  }

  return 'border-white/10 bg-white/5 text-mist'
}

export function DiaryViewer({ civilizationName, entries }: DiaryViewerProps) {
  const [selectedTag, setSelectedTag] = useState<string>('all')
  const [minimumImportance, setMinimumImportance] = useState<number>(1)
  const deferredTag = useDeferredValue(selectedTag)
  const deferredImportance = useDeferredValue(minimumImportance)

  const tags = Array.from(new Set(entries.flatMap((entry) => entry.tags))).sort()
  const filteredEntries = entries.filter((entry) => {
    const matchesTag = deferredTag === 'all' || entry.tags.includes(deferredTag)
    return matchesTag && entry.importance >= deferredImportance
  })

  return (
    <section className="panel-surface flex h-[360px] max-h-[52vh] min-h-[280px] flex-col rounded-[28px] p-5 md:h-[420px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-mist/55">Diary timeline</p>
          <h3 className="mt-2 font-display text-xl font-semibold">
            {civilizationName ? `${civilizationName} diary` : 'Select a civilization'}
          </h3>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm text-mist outline-none"
            onChange={(event) => setSelectedTag(event.target.value)}
            value={selectedTag}
          >
            <option value="all">All tags</option>
            {tags.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
          <select
            className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm text-mist outline-none"
            onChange={(event) => setMinimumImportance(Number(event.target.value))}
            value={minimumImportance}
          >
            {[1, 4, 7, 8].map((value) => (
              <option key={value} value={value}>
                Importance {value}+
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="scrollbar-thin mt-5 flex-1 space-y-4 overflow-y-auto pr-1">
        {filteredEntries.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/12 bg-white/5 p-5 text-sm text-mist/70">
            Nenhuma entrada encontrada para o filtro atual.
          </div>
        ) : (
          filteredEntries.map((entry) => (
            <article
              key={entry.id}
              className={`rounded-3xl border p-4 ${importanceTone(entry.importance)}`}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.18em] text-mist/70">
                <span>Turn {entry.turn}</span>
                <span className="rounded-full border border-current/20 px-2 py-1">
                  Importance {entry.importance}
                </span>
                {entry.importance >= 8 ? (
                  <span className="rounded-full border border-amber-300/20 bg-amber-500/10 px-2 py-1 text-amber-200">
                    Historic Moment
                  </span>
                ) : null}
              </div>
              <p className="mt-3 text-sm leading-6 text-white/88">{entry.entry}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {entry.tags.map((tag) => (
                  <span
                    key={`${entry.id}-${tag}`}
                    className="rounded-full border border-white/10 bg-white/5 px-2 py-1 text-xs text-mist"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  )
}
