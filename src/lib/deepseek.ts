import OpenAI from 'openai'

let deepseekClient: OpenAI | null = null

export const MODELS = {
  pro: 'deepseek-v4-pro',
  flash: 'deepseek-v4-flash',
} as const

export function isDeepseekConfigured() {
  return Boolean(process.env.DEEPSEEK_API_KEY?.trim())
}

export function getDeepseekClient() {
  const apiKey = process.env.DEEPSEEK_API_KEY

  if (!apiKey?.trim()) {
    throw new Error('DEEPSEEK_API_KEY is not configured.')
  }

  if (!deepseekClient) {
    deepseekClient = new OpenAI({
      apiKey,
      baseURL: 'https://api.deepseek.com',
    })
  }

  return deepseekClient
}
