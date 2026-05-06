'use client'

import { startTransition, useEffect, useRef, useState } from 'react'
import { AgentPanel } from '@/components/AgentPanel'
import { DiaryViewer } from '@/components/DiaryViewer'
import { EventLog } from '@/components/EventLog'
import { InjectEvent } from '@/components/InjectEvent'
import { TickControls } from '@/components/TickControls'
import { WorldMap } from '@/components/WorldMap'
import type { WorldState } from '@/engine/world'
import { useSimulationStore, type DecisionView, type DiaryEntryView } from '@/lib/store'

interface StatusResponse extends WorldState {
  aliveCount: number
  aiConfigured: boolean
  recentDecisions: DecisionView[]
}

interface TickResponse {
  requestedTurns?: number
  executedTurns?: number
  turn: number
  decisions: Array<{
    civilizationId: string
    civilizationName: string
    action: string
    reasoning_summary: string
    modelUsed: 'pro' | 'flash'
    tokensUsed: number
  }>
  newState: WorldState
}

async function fetchJson<T>(input: RequestInfo, init?: RequestInit) {
  const response = await fetch(input, init)

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string }
    throw new Error(payload.error ?? 'Request failed.')
  }

  return (await response.json()) as T
}

export default function HomePage() {
  const [error, setError] = useState<string | null>(null)
  const [aiConfigured, setAiConfigured] = useState(false)
  const inFlightRef = useRef(false)
  const pendingBulkTurnsRef = useRef<number | null>(null)

  const {
    world,
    selectedCivId,
    lastDecisions,
    decisionFeed,
    diaries,
    isPlaying,
    isTicking,
    speedMs,
    showReasoning,
    injectEventOpen,
    setWorld,
    selectCivilization,
    setDecision,
    setDecisionFeed,
    setDiaries,
    setPlaying,
    setTicking,
    setSpeed,
    setShowReasoning,
    setInjectEventOpen,
  } = useSimulationStore()

  const selectedCivilization = selectedCivId && world ? world.civilizations[selectedCivId] ?? null : null
  const selectedDecision = selectedCivId ? lastDecisions[selectedCivId] ?? null : null
  const selectedDiary = selectedCivId ? diaries[selectedCivId] ?? [] : []

  const hydrateDecisionFor = async (civilizationId: string) => {
    try {
      const response = await fetchJson<{
        civilizationName: string
        decision: {
          action: string
          reasoning_summary: string
        }
        reasoning: string
        turn: number
        modelUsed: 'pro' | 'flash'
        tokensUsed: number
      }>(`/api/agents/${civilizationId}/decision`)

      setDecision({
        civilizationId,
        civilizationName: response.civilizationName,
        action: response.decision.action,
        reasoning_summary: response.decision.reasoning_summary,
        reasoning: response.reasoning,
        modelUsed: response.modelUsed,
        tokensUsed: response.tokensUsed,
        turn: response.turn,
      })
    } catch {
      // Civilizations without decisions are valid during the first turn.
    }
  }

  const hydrateDiary = async (civilizationId: string) => {
    const response = await fetchJson<{
      entries: DiaryEntryView[]
    }>(`/api/agents/${civilizationId}/diary?limit=20&minImportance=1`)

    setDiaries(civilizationId, response.entries)
  }

  const syncStatus = async () => {
    try {
      setError(null)
      const status = await fetchJson<StatusResponse>('/api/simulation/status')
      setWorld(status)
      setAiConfigured(status.aiConfigured)
      setDecisionFeed(status.recentDecisions)
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Could not load simulation status.')
    }
  }

  const performTick = async (turns = 1) => {
    if (turns > 1) {
      setPlaying(false)
    }

    if (inFlightRef.current) {
      if (turns > 1) {
        pendingBulkTurnsRef.current = Math.max(pendingBulkTurnsRef.current ?? 0, turns)
      }
      return
    }

    inFlightRef.current = true

    try {
      setTicking(true)
      setError(null)
      const response = await fetchJson<TickResponse>('/api/simulation/tick', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ turns }),
      })
      setWorld(response.newState)
      await syncStatus()

      if (selectedCivId) {
        await hydrateDiary(selectedCivId)
      }
    } catch (tickError) {
      setPlaying(false)
      setError(tickError instanceof Error ? tickError.message : 'Could not advance the simulation.')
    } finally {
      inFlightRef.current = false
      setTicking(false)

      const pendingBulkTurns = pendingBulkTurnsRef.current
      pendingBulkTurnsRef.current = null

      if (pendingBulkTurns && pendingBulkTurns > 1) {
        startTransition(() => {
          void performTick(pendingBulkTurns)
        })
      }
    }
  }

  useEffect(() => {
    startTransition(() => {
      void syncStatus()
    })
  }, [])

  useEffect(() => {
    if (!selectedCivId) {
      return
    }

    startTransition(() => {
      void hydrateDiary(selectedCivId)
      void hydrateDecisionFor(selectedCivId)
    })
  }, [selectedCivId])

  useEffect(() => {
    const handle = window.setInterval(() => {
      startTransition(() => {
        void syncStatus()
      })
    }, 12000)

    return () => window.clearInterval(handle)
  }, [])

  useEffect(() => {
    if (!isPlaying) {
      return
    }

    const handle = window.setInterval(() => {
      startTransition(() => {
        void performTick()
      })
    }, speedMs)

    return () => window.clearInterval(handle)
  }, [isPlaying, selectedCivId, speedMs])

  return (
    <main className="min-h-screen px-4 py-5 md:px-6 md:py-6">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-6">
        <TickControls
          isBusy={isTicking}
          aiConfigured={aiConfigured}
          isPlaying={isPlaying}
          onSpeedChange={setSpeed}
          onStep={() => {
            startTransition(() => {
              void performTick()
            })
          }}
          onAdvance250={() => {
            startTransition(() => {
              void performTick(250)
            })
          }}
          onTogglePlay={() => setPlaying(!isPlaying)}
          onToggleReasoning={() => setShowReasoning(!showReasoning)}
          showReasoning={showReasoning}
          speedMs={speedMs}
          turn={world?.turn ?? 0}
        />

        {error ? (
          <div className="rounded-[28px] border border-red-400/20 bg-red-500/10 px-5 py-4 text-sm text-red-200">
            {error}
          </div>
        ) : null}

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_400px]">
          <WorldMap
            onSelectCivilization={selectCivilization}
            selectedCivId={selectedCivId}
            world={world}
          />

          <div className="flex min-h-0 flex-col gap-6">
            <AgentPanel
              civilization={selectedCivilization}
              decision={selectedDecision}
              onViewDiary={() => {
                const diaryElement = document.getElementById('diary-viewer')
                diaryElement?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
            />
            <div id="diary-viewer" className="min-h-0">
              <DiaryViewer
                civilizationName={selectedCivilization?.name ?? null}
                entries={selectedDiary}
              />
            </div>
          </div>
        </div>

        <EventLog
          decisions={decisionFeed}
          onOpenInjectEvent={() => setInjectEventOpen(true)}
          showReasoning={showReasoning}
          worldEvents={world?.globalEvents ?? []}
        />
      </div>

      <InjectEvent
        civilizations={
          world
            ? Object.values(world.civilizations).map((civilization) => ({
                id: civilization.id,
                name: civilization.name,
              }))
            : []
        }
        onClose={() => setInjectEventOpen(false)}
        onSubmit={async (payload) => {
          await fetchJson('/api/simulation/inject', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
          })

          await syncStatus()
        }}
        open={injectEventOpen}
      />
    </main>
  )
}
