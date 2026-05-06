'use client'

import { useEffect, useState } from 'react'
import type { EventType } from '@/engine/world'

interface InjectEventProps {
  open: boolean
  civilizations: Array<{ id: string; name: string }>
  onClose: () => void
  onSubmit: (payload: {
    type: EventType
    target: string | null
    payload: Record<string, unknown>
    description: string
  }) => Promise<void>
}

const EVENT_TYPES: EventType[] = [
  'drought',
  'plague',
  'gold_rush',
  'earthquake',
  'technological_advance',
  'cultural_renaissance',
  'barbarian_invasion',
  'trade_route_discovered',
  'assassination',
]

export function InjectEvent({
  open,
  civilizations,
  onClose,
  onSubmit,
}: InjectEventProps) {
  const [type, setType] = useState<EventType>('drought')
  const [target, setTarget] = useState<string>('global')
  const [description, setDescription] = useState<string>('A sudden drought struck the frontier granaries.')
  const [payloadText, setPayloadText] = useState<string>('{}')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) {
      setError(null)
    }
  }, [open])

  if (!open) {
    return null
  }

  async function handleSubmit() {
    try {
      setSubmitting(true)
      setError(null)
      const parsedPayload = JSON.parse(payloadText) as Record<string, unknown>

      await onSubmit({
        type,
        target: target === 'global' ? null : target,
        payload: parsedPayload,
        description,
      })

      onClose()
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : 'Could not inject the event.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 py-6 backdrop-blur-sm">
      <div className="panel-surface w-full max-w-2xl rounded-[32px] p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-mist/55">Observer override</p>
            <h3 className="mt-2 font-display text-2xl font-semibold">Inject world event</h3>
          </div>
          <button
            className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm text-mist"
            onClick={onClose}
            type="button"
          >
            Close
          </button>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-sm text-mist/85">
            Event type
            <select
              className="rounded-2xl border border-white/10 bg-midnight/70 px-4 py-3 text-white outline-none"
              onChange={(event) => setType(event.target.value as EventType)}
              value={type}
            >
              {EVENT_TYPES.map((eventType) => (
                <option key={eventType} value={eventType}>
                  {eventType}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-2 text-sm text-mist/85">
            Target
            <select
              className="rounded-2xl border border-white/10 bg-midnight/70 px-4 py-3 text-white outline-none"
              onChange={(event) => setTarget(event.target.value)}
              value={target}
            >
              <option value="global">Global</option>
              {civilizations.map((civilization) => (
                <option key={civilization.id} value={civilization.id}>
                  {civilization.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="mt-4 grid gap-2 text-sm text-mist/85">
          Description
          <input
            className="rounded-2xl border border-white/10 bg-midnight/70 px-4 py-3 text-white outline-none"
            onChange={(event) => setDescription(event.target.value)}
            value={description}
          />
        </label>

        <label className="mt-4 grid gap-2 text-sm text-mist/85">
          Payload (JSON)
          <textarea
            className="min-h-[180px] rounded-3xl border border-white/10 bg-midnight/70 px-4 py-3 font-mono text-sm text-white outline-none"
            onChange={(event) => setPayloadText(event.target.value)}
            value={payloadText}
          />
        </label>

        {error ? (
          <p className="mt-4 rounded-2xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex justify-end gap-2">
          <button
            className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-mist"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <button
            className="rounded-full bg-ember px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            disabled={submitting}
            onClick={() => void handleSubmit()}
            type="button"
          >
            {submitting ? 'Injecting...' : 'Inject Event'}
          </button>
        </div>
      </div>
    </div>
  )
}
