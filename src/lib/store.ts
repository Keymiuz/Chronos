'use client'

import { create } from 'zustand'
import type { WorldState } from '@/engine/world'

export interface DecisionView {
  civilizationId: string
  civilizationName: string
  action: string
  reasoning_summary: string
  reasoning: string
  modelUsed: 'pro' | 'flash'
  tokensUsed: number
  turn: number
}

export interface DiaryEntryView {
  id: number
  civilizationId: string
  turn: number
  entry: string
  importance: number
  tags: string[]
  createdAt: number
}

interface SimulationStore {
  world: WorldState | null
  selectedCivId: string | null
  lastDecisions: Record<string, DecisionView>
  decisionFeed: DecisionView[]
  diaries: Record<string, DiaryEntryView[]>
  isPlaying: boolean
  isTicking: boolean
  speedMs: number
  showReasoning: boolean
  injectEventOpen: boolean
  setWorld: (world: WorldState) => void
  selectCivilization: (civilizationId: string | null) => void
  setDecision: (decision: DecisionView) => void
  setDecisionFeed: (decisions: DecisionView[]) => void
  setDiaries: (civilizationId: string, entries: DiaryEntryView[]) => void
  setPlaying: (value: boolean) => void
  setTicking: (value: boolean) => void
  setSpeed: (value: number) => void
  setShowReasoning: (value: boolean) => void
  setInjectEventOpen: (value: boolean) => void
}

export const useSimulationStore = create<SimulationStore>((set) => ({
  world: null,
  selectedCivId: null,
  lastDecisions: {},
  decisionFeed: [],
  diaries: {},
  isPlaying: true,
  isTicking: false,
  speedMs: 3000,
  showReasoning: true,
  injectEventOpen: false,
  setWorld: (world) =>
    set((state) => ({
      world,
      selectedCivId:
        state.selectedCivId && world.civilizations[state.selectedCivId]
          ? state.selectedCivId
          : Object.values(world.civilizations).find((civilization) => civilization.isAlive)?.id ?? null,
    })),
  selectCivilization: (civilizationId) => set({ selectedCivId: civilizationId }),
  setDecision: (decision) =>
    set((state) => ({
      lastDecisions: {
        ...state.lastDecisions,
        [decision.civilizationId]: decision,
      },
      decisionFeed: upsertDecisionFeed(state.decisionFeed, decision),
    })),
  setDecisionFeed: (decisions) =>
    set({
      decisionFeed: normalizeDecisionFeed(decisions),
      lastDecisions: getLastDecisionsByCivilization(decisions),
    }),
  setDiaries: (civilizationId, entries) =>
    set((state) => ({
      diaries: {
        ...state.diaries,
        [civilizationId]: entries,
      },
    })),
  setPlaying: (value) => set({ isPlaying: value }),
  setTicking: (value) => set({ isTicking: value }),
  setSpeed: (value) => set({ speedMs: value }),
  setShowReasoning: (value) => set({ showReasoning: value }),
  setInjectEventOpen: (value) => set({ injectEventOpen: value }),
}))

function decisionKey(decision: DecisionView) {
  return `${decision.civilizationId}:${decision.turn}`
}

function normalizeDecisionFeed(decisions: DecisionView[]) {
  return [...new Map(decisions.map((decision) => [decisionKey(decision), decision])).values()]
    .sort((left, right) => right.turn - left.turn)
    .slice(0, 80)
}

function upsertDecisionFeed(feed: DecisionView[], decision: DecisionView) {
  return normalizeDecisionFeed([decision, ...feed])
}

function getLastDecisionsByCivilization(decisions: DecisionView[]) {
  const latest: Record<string, DecisionView> = {}

  for (const decision of normalizeDecisionFeed(decisions)) {
    if (!latest[decision.civilizationId]) {
      latest[decision.civilizationId] = decision
    }
  }

  return latest
}
