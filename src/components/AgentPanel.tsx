'use client'

import type { CivilizationState } from '@/engine/world'
import type { DecisionView } from '@/lib/store'

interface AgentPanelProps {
  civilization: CivilizationState | null
  decision: DecisionView | null
  onViewDiary: () => void
}

function relationTone(status: string) {
  switch (status) {
    case 'allied':
      return 'bg-green-500/15 text-green-300 border-green-400/20'
    case 'trade':
      return 'bg-sky-500/15 text-sky-300 border-sky-400/20'
    case 'war':
      return 'bg-red-500/15 text-red-300 border-red-400/20'
    case 'hostile':
      return 'bg-amber-500/15 text-amber-300 border-amber-400/20'
    default:
      return 'bg-white/5 text-mist border-white/10'
  }
}

function metricWidth(value: number, baseline: number) {
  return `${Math.max(8, Math.min(100, (value / baseline) * 100))}%`
}

export function AgentPanel({ civilization, decision, onViewDiary }: AgentPanelProps) {
  if (!civilization) {
    return (
      <section className="panel-surface rounded-[28px] p-5">
        <p className="text-sm text-mist/75">Selecione uma civilização no mapa para inspecionar o estado dela.</p>
      </section>
    )
  }

  const metrics = [
    { label: 'Food', value: civilization.resources.food, tone: 'from-emerald-400 to-lime-300', baseline: 120 },
    { label: 'Gold', value: civilization.resources.gold, tone: 'from-amber-300 to-yellow-200', baseline: 120 },
    { label: 'Military', value: civilization.resources.military, tone: 'from-rose-400 to-orange-300', baseline: 220 },
    { label: 'Population', value: civilization.resources.population, tone: 'from-sky-400 to-cyan-300', baseline: 180 },
    { label: 'Stability', value: civilization.resources.stability, tone: 'from-violet-400 to-fuchsia-300', baseline: 100 },
  ]

  return (
    <section className="panel-surface rounded-[28px] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <span className="h-4 w-4 rounded-full border border-white/20" style={{ backgroundColor: civilization.color }} />
            <h2 className="font-display text-2xl font-semibold">{civilization.name}</h2>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-bronze/20 bg-bronze/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-bronze">
              {civilization.personalityLabel ?? 'Unassigned'}
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-xs text-mist/80">
              {civilization.territories.length} territories
            </span>
          </div>
        </div>

        <button
          className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-mist transition hover:bg-white/10"
          onClick={onViewDiary}
          type="button"
        >
          View Full Diary
        </button>
      </div>

      <div className="mt-6 grid gap-3">
        {metrics.map((metric) => (
          <div key={metric.label}>
            <div className="mb-1 flex items-center justify-between text-sm text-mist/80">
              <span>{metric.label}</span>
              <span className="font-mono">{metric.value}</span>
            </div>
            <div className="h-2.5 rounded-full bg-white/5">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${metric.tone}`}
                style={{ width: metricWidth(metric.value, metric.baseline) }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-3xl border border-white/10 bg-midnight/60 p-4">
        <p className="text-xs uppercase tracking-[0.2em] text-mist/55">Last action</p>
        <p className="mt-3 font-mono text-sm uppercase tracking-[0.12em] text-bronze">
          {decision?.action ?? 'No turns recorded'}
        </p>
        <p className="mt-2 text-sm leading-6 text-mist/80">
          {decision?.reasoning_summary ?? 'This civilization has not made a recorded decision yet.'}
        </p>
      </div>

      <div className="mt-6">
        <p className="text-xs uppercase tracking-[0.2em] text-mist/55">Diplomatic relations</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(civilization.relations).map(([civilizationId, relation]) => (
            <span
              key={civilizationId}
              className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.15em] ${relationTone(relation)}`}
            >
              {civilizationId}: {relation}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
