'use client'

interface TickControlsProps {
  turn: number
  aiConfigured: boolean
  isPlaying: boolean
  isBusy: boolean
  speedMs: number
  showReasoning: boolean
  onTogglePlay: () => void
  onStep: () => void
  onAdvance250: () => void
  onSpeedChange: (speedMs: number) => void
  onToggleReasoning: () => void
}

const SPEEDS = [
  { label: '1s', value: 1000 },
  { label: '3s', value: 3000 },
  { label: '10s', value: 10000 },
]

export function TickControls({
  turn,
  aiConfigured,
  isPlaying,
  isBusy,
  speedMs,
  showReasoning,
  onTogglePlay,
  onStep,
  onAdvance250,
  onSpeedChange,
  onToggleReasoning,
}: TickControlsProps) {
  return (
    <section className="panel-surface flex flex-col gap-4 rounded-[28px] px-5 py-4 md:flex-row md:items-center md:justify-between">
      <div>
        <p className="text-xs uppercase tracking-[0.28em] text-mist/65">Chronos Observer</p>
        <div className="mt-2 flex items-baseline gap-3">
          <h1 className="font-display text-3xl font-semibold tracking-tight">CHRONOS</h1>
          <span className="rounded-full border border-bronze/30 bg-bronze/10 px-3 py-1 font-mono text-sm text-bronze">
            Turn {turn}
          </span>
          <span
            className={`rounded-full border px-3 py-1 font-mono text-sm ${
              aiConfigured
                ? 'border-green-400/25 bg-green-500/10 text-green-200'
                : 'border-amber-400/25 bg-amber-500/10 text-amber-200'
            }`}
          >
            AI {aiConfigured ? 'ready' : 'fallback'}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3 md:items-end">
        <div className="flex flex-wrap gap-2">
          <button
            className="rounded-full bg-ember px-4 py-2 text-sm font-semibold text-white transition hover:bg-ember/90 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={onTogglePlay}
            disabled={isBusy}
            type="button"
          >
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-mist transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={onStep}
            disabled={isBusy}
            type="button"
          >
            Step once
          </button>
          <button
            className="rounded-full border border-bronze/25 bg-bronze/10 px-4 py-2 text-sm font-semibold text-bronze transition hover:bg-bronze/20 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={onAdvance250}
            disabled={isBusy}
            type="button"
          >
            +250 turns
          </button>
          <button
            className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-mist transition hover:bg-white/10"
            onClick={onToggleReasoning}
            type="button"
          >
            {showReasoning ? 'Hide reasoning' : 'Show reasoning'}
          </button>
        </div>

        <div className="flex items-center gap-2 text-sm text-mist/75">
          <span>Speed</span>
          {SPEEDS.map((speed) => (
            <button
              key={speed.value}
              className={`rounded-full px-3 py-1 font-mono transition ${
                speedMs === speed.value
                  ? 'bg-ocean text-white'
                  : 'border border-white/10 bg-white/5 text-mist hover:bg-white/10'
              }`}
              onClick={() => onSpeedChange(speed.value)}
              type="button"
            >
              {speed.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
