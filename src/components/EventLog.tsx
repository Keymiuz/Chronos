'use client'

import type { WorldEvent } from '@/engine/world'
import type { DecisionView } from '@/lib/store'

interface EventLogProps {
  decisions: DecisionView[]
  worldEvents: WorldEvent[]
  showReasoning: boolean
  onOpenInjectEvent: () => void
}

interface LogItem {
  id: string
  turn: number
  title: string
  body: string
  meta: string
  reasoning?: string
}

export function EventLog({
  decisions,
  worldEvents,
  showReasoning,
  onOpenInjectEvent,
}: EventLogProps) {
  const logItems: LogItem[] = [
    ...worldEvents.map((event) => ({
      id: `event-${event.id}`,
      turn: event.turn,
      title: event.type.replaceAll('_', ' '),
      body: event.description,
      meta: event.target ? `Target: ${event.target}` : 'Global event',
    })),
    ...decisions.map((decision) => ({
      id: `decision-${decision.civilizationId}-${decision.turn}`,
      turn: decision.turn,
      title: `${decision.civilizationName} -> ${decision.action}`,
      body: decision.reasoning_summary,
      meta: `${decision.modelUsed.toUpperCase()} - ${decision.tokensUsed} tokens`,
      reasoning: decision.reasoning,
    })),
  ].sort((left, right) => right.turn - left.turn)

  return (
    <section className="panel-surface flex h-full min-h-[340px] flex-col rounded-[28px] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-mist/55">Global feed</p>
          <h3 className="mt-2 font-display text-xl font-semibold">Event Log</h3>
        </div>
        <button
          className="rounded-full bg-ocean px-4 py-2 text-sm font-semibold text-white transition hover:bg-ocean/85"
          onClick={onOpenInjectEvent}
          type="button"
        >
          + Inject Event
        </button>
      </div>

      <div className="scrollbar-thin mt-5 flex-1 space-y-3 overflow-y-auto pr-1">
        {logItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/12 bg-white/5 p-5 text-sm text-mist/70">
            Ainda não há decisões nem eventos globais registrados.
          </div>
        ) : (
          logItems.map((item) => (
            <article key={item.id} className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.18em] text-mist/60">
                <span>Turn {item.turn}</span>
                <span className="rounded-full border border-white/10 px-2 py-1">{item.meta}</span>
              </div>
              <h4 className="mt-2 font-display text-lg font-semibold text-white">{item.title}</h4>
              <p className="mt-2 text-sm leading-6 text-mist/85">{item.body}</p>
              {showReasoning && item.reasoning ? (
                <pre className="mt-3 overflow-x-auto rounded-2xl border border-white/10 bg-midnight/70 p-3 font-mono text-xs leading-5 text-mist/80">
                  {item.reasoning}
                </pre>
              ) : null}
            </article>
          ))
        )}
      </div>
    </section>
  )
}
