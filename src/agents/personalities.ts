export interface PersonalityArchetype {
  name: string
  description: string
  militarism: number
  expansionism: number
  isolationism: number
  mercantilism: number
  memoryBias: string[]
}

export const PERSONALITIES: Record<string, PersonalityArchetype> = {
  conqueror: {
    name: 'The Conqueror',
    description:
      'Expansion and dominance are paramount. Diplomacy is a tool for isolation of enemies.',
    militarism: 0.9,
    expansionism: 0.8,
    isolationism: 0.3,
    mercantilism: 0.2,
    memoryBias: ['war', 'victory', 'defeat', 'betrayal'],
  },
  merchant: {
    name: 'The Merchant Republic',
    description:
      'Wealth and trade networks are the foundation of power. War is bad for business.',
    militarism: 0.2,
    expansionism: 0.4,
    isolationism: 0.1,
    mercantilism: 0.9,
    memoryBias: ['trade', 'prosperity', 'alliance', 'market'],
  },
  isolationist: {
    name: 'The Reclusive Kingdom',
    description:
      'The outside world is dangerous. Borders must be strong. Self-sufficiency is the goal.',
    militarism: 0.5,
    expansionism: 0.1,
    isolationism: 0.9,
    mercantilism: 0.2,
    memoryBias: ['invasion', 'betrayal', 'independence', 'survival'],
  },
  diplomat: {
    name: 'The Federation',
    description:
      'Alliances and mutual prosperity. Power through coalition, not conquest.',
    militarism: 0.2,
    expansionism: 0.3,
    isolationism: 0.1,
    mercantilism: 0.6,
    memoryBias: ['alliance', 'treaty', 'betrayal', 'cooperation'],
  },
  zealot: {
    name: 'The Holy Empire',
    description:
      'Divine mandate justifies all expansion. Heretics must be converted or eliminated.',
    militarism: 0.7,
    expansionism: 0.8,
    isolationism: 0.4,
    mercantilism: 0.3,
    memoryBias: ['crusade', 'faith', 'conquest', 'heresy'],
  },
}
