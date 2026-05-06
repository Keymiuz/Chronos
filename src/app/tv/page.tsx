'use client'

import Link from 'next/link'
import { startTransition, useEffect, useMemo, useState } from 'react'
import { WorldMap } from '@/components/WorldMap'
import type { WorldState } from '@/engine/world'
import type { DecisionView } from '@/lib/store'

interface StatusResponse extends WorldState {
  aliveCount: number
  aiConfigured: boolean
  recentDecisions: DecisionView[]
}

interface FeedItem {
  id: string
  turn: number
  title: string
  body: string
  meta: string
  action?: string
}

interface RankedCivilization {
  id: string
  name: string
  territories: number
  military: number
  stability: number
  population: number
  score: number
}

async function fetchJson<T>(input: RequestInfo, init?: RequestInit) {
  const response = await fetch(input, {
    ...init,
    cache: 'no-store',
  })

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string }
    throw new Error(payload.error ?? 'Request failed.')
  }

  return (await response.json()) as T
}

function actionLabel(action: string) {
  return action.replaceAll('_', ' ')
}

function actionTone(action: string) {
  switch (action) {
    case 'declare_war':
      return 'border-red-400/25 bg-red-500/12 text-red-100'
    case 'expand':
      return 'border-amber-400/30 bg-amber-500/10 text-amber-100'
    case 'trade':
    case 'propose_alliance':
      return 'border-cyan-400/35 bg-cyan-500/12 text-cyan-100'
    case 'sue_for_peace':
      return 'border-emerald-400/30 bg-emerald-500/12 text-emerald-100'
    case 'fortify':
    case 'invest_military':
      return 'border-indigo-300/30 bg-indigo-500/12 text-indigo-100'
    case 'invest_economy':
      return 'border-lime-300/35 bg-lime-500/12 text-lime-100'
    default:
      return 'border-white/15 bg-white/10 text-mist'
  }
}

export default function TvModePage() {
  const [world, setWorld] = useState<WorldState | null>(null)
  const [aiConfigured, setAiConfigured] = useState(false)
  const [aliveCount, setAliveCount] = useState(0)
  const [decisions, setDecisions] = useState<DecisionView[]>([])
  const [selectedCivId, setSelectedCivId] = useState<string | null>(null)
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const syncStatus = async () => {
    try {
      const status = await fetchJson<StatusResponse>('/api/simulation/status')
      setWorld(status)
      setAiConfigured(status.aiConfigured)
      setAliveCount(status.aliveCount)
      setDecisions(status.recentDecisions)
      setLastSyncAt(Date.now())
      setError(null)
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Could not refresh the TV feed.')
    }
  }

  const aliveIds = useMemo(() => {
    if (!world) {
      return []
    }

    return Object.values(world.civilizations)
      .filter((civilization) => civilization.isAlive)
      .map((civilization) => civilization.id)
  }, [world])

  const aliveSignature = aliveIds.join('|')

  const selectedCivilization = useMemo(() => {
    if (!world || !selectedCivId) {
      return null
    }

    return world.civilizations[selectedCivId] ?? null
  }, [world, selectedCivId])

  const rankedCivilizations = useMemo<RankedCivilization[]>(() => {
    if (!world) {
      return []
    }

    return Object.values(world.civilizations)
      .filter((civilization) => civilization.isAlive)
      .map((civilization) => {
        const score =
          civilization.territories.length * 120 +
          civilization.military.strength * 1.4 +
          civilization.resources.population * 0.5 +
          civilization.resources.stability * 1.8

        return {
          id: civilization.id,
          name: civilization.name,
          territories: civilization.territories.length,
          military: civilization.military.strength,
          stability: civilization.resources.stability,
          population: civilization.resources.population,
          score,
        }
      })
      .sort((left, right) => right.score - left.score)
  }, [world])

  const feedItems = useMemo<FeedItem[]>(() => {
    if (!world) {
      return []
    }

    const worldEvents: FeedItem[] = world.globalEvents.map((event) => ({
      id: `event-${event.id}`,
      turn: event.turn,
      title: event.type.replaceAll('_', ' '),
      body: event.description,
      meta: event.target ? `Target: ${event.target}` : 'Global event',
    }))

    const decisionItems: FeedItem[] = decisions.map((decision) => ({
      id: `decision-${decision.civilizationId}-${decision.turn}`,
      turn: decision.turn,
      title: `${decision.civilizationName} -> ${actionLabel(decision.action)}`,
      body: decision.reasoning_summary,
      meta: `${decision.modelUsed.toUpperCase()} - ${decision.tokensUsed} tokens`,
      action: decision.action,
    }))

    return [...worldEvents, ...decisionItems]
      .sort((left, right) => right.turn - left.turn)
      .slice(0, 60)
  }, [world, decisions])

  useEffect(() => {
    startTransition(() => {
      void syncStatus()
    })
  }, [])

  useEffect(() => {
    const handle = window.setInterval(() => {
      startTransition(() => {
        void syncStatus()
      })
    }, 2400)

    return () => window.clearInterval(handle)
  }, [])

  useEffect(() => {
    if (aliveIds.length === 0) {
      setSelectedCivId(null)
      return
    }

    setSelectedCivId((current) => (current && aliveIds.includes(current) ? current : aliveIds[0]))
  }, [aliveSignature])

  useEffect(() => {
    if (aliveIds.length <= 1) {
      return
    }

    const handle = window.setInterval(() => {
      setSelectedCivId((current) => {
        if (!current) {
          return aliveIds[0]
        }

        const currentIndex = aliveIds.indexOf(current)
        if (currentIndex < 0) {
          return aliveIds[0]
        }

        return aliveIds[(currentIndex + 1) % aliveIds.length]
      })
    }, 7000)

    return () => window.clearInterval(handle)
  }, [aliveSignature])

  return (
    <main className="min-h-screen px-4 py-4 md:px-6 md:py-5">
      <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-5">
        <section className="panel-surface tv-panel relative overflow-hidden rounded-[28px] px-5 py-4">
          <div className="tv-scanline" />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-mist/60">Chronos Broadcast</p>
              <h1 className="mt-2 font-display text-3xl font-semibold md:text-4xl">CHRONOS TV</h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full border border-bronze/30 bg-bronze/10 px-3 py-1 font-mono text-bronze">
                Turn {world?.turn ?? 0}
              </span>
              <span className="rounded-full border border-white/15 bg-white/8 px-3 py-1 font-mono text-mist/85">
                Alive {aliveCount}
              </span>
              <span
                className={`tv-live rounded-full border px-3 py-1 font-mono ${
                  aiConfigured
                    ? 'border-green-400/28 bg-green-500/10 text-green-200'
                    : 'border-amber-400/28 bg-amber-500/10 text-amber-200'
                }`}
              >
                AI {aiConfigured ? 'LIVE' : 'FALLBACK'}
              </span>
              <Link
                className="rounded-full border border-white/15 bg-white/5 px-3 py-1 font-medium text-mist transition hover:bg-white/10"
                href="/"
              >
                Observer
              </Link>
            </div>
          </div>

          {lastSyncAt ? (
            <p className="mt-3 font-mono text-xs text-mist/60">
              Last sync {new Date(lastSyncAt).toLocaleTimeString('pt-BR')}
            </p>
          ) : null}
        </section>

        {error ? (
          <section className="rounded-[24px] border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </section>
        ) : null}

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.8fr)_430px]">
          <WorldMap
            world={world}
            selectedCivId={selectedCivId}
            onSelectCivilization={setSelectedCivId}
            variant="tv"
          />

          <aside className="flex min-h-[70vh] flex-col gap-5">
            <section className="panel-surface tv-panel relative flex min-h-0 flex-1 flex-col rounded-[28px] p-4">
              <div className="tv-scanline" />
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-mist/55">Live feed</p>
                  <h2 className="mt-1 font-display text-xl font-semibold">Council Decisions</h2>
                </div>
                <span className="rounded-full border border-white/15 bg-white/8 px-3 py-1 font-mono text-xs text-mist/75">
                  {feedItems.length} items
                </span>
              </div>

              <div className="scrollbar-thin mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
                {feedItems.length === 0 ? (
                  <div className="rounded-2xl border border-white/12 bg-white/5 p-4 text-sm text-mist/70">
                    Ainda sem eventos. O painel vai preencher automaticamente nos prÃ³ximos turnos.
                  </div>
                ) : (
                  feedItems.map((item) => (
                    <article key={item.id} className="rounded-2xl border border-white/10 bg-white/6 p-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.16em] text-mist/60">
                        <span>Turn {item.turn}</span>
                        <span
                          className={`rounded-full border px-2 py-1 ${item.action ? actionTone(item.action) : 'border-white/12 bg-white/8 text-mist/80'}`}
                        >
                          {item.meta}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-base font-semibold text-white">{item.title}</h3>
                      <p className="mt-1 text-sm leading-6 text-mist/82">{item.body}</p>
                    </article>
                  ))
                )}
              </div>
            </section>

            <section className="panel-surface rounded-[28px] p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-mist/55">Power board</p>
              <h2 className="mt-1 font-display text-xl font-semibold">Current Ranking</h2>

              <div className="mt-3 space-y-2">
                {rankedCivilizations.map((civilization, index) => (
                  <article
                    key={civilization.id}
                    className={`rounded-2xl border p-3 ${
                      civilization.id === selectedCivilization?.id
                        ? 'border-bronze/40 bg-bronze/10'
                        : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-display text-base font-semibold">
                        #{index + 1} {civilization.name}
                      </h3>
                      <span className="font-mono text-xs text-mist/70">
                        score {Math.round(civilization.score)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-mist/70">
                      T {civilization.territories} | M {civilization.military} | P {civilization.population} | S{' '}
                      {civilization.stability}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </main>
  )
}
