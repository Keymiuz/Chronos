import { describe, expect, it } from 'vitest'
import { parseDecision } from '@/agents/agent'

describe('parseDecision', () => {
  it('parses a valid decision payload', () => {
    const decision = parseDecision(
      JSON.stringify({
        action: 'trade',
        targets: ['thalassa'],
        reasoning_summary: 'Trade expands our gold reserve.',
        diary_entry: 'We opened our ports to friendly merchants.',
        diary_importance: 6,
        diary_tags: ['trade', 'prosperity'],
      }),
    )

    expect(decision.action).toBe('trade')
    expect(decision.targets).toEqual(['thalassa'])
    expect(decision.diary_importance).toBe(6)
  })

  it('rejects invalid actions', () => {
    expect(() =>
      parseDecision(
        JSON.stringify({
          action: 'dance',
          targets: [],
          reasoning_summary: 'Invalid action.',
          diary_entry: 'Invalid action.',
          diary_importance: 4,
          diary_tags: ['error'],
        }),
      ),
    ).toThrow('Invalid action')
  })
})
