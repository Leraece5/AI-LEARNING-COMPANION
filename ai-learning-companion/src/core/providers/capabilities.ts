export const CAPABILITIES = {
  TRANSCRIPTION: ['groq', 'elevenlabs', 'deepgram', 'openai', 'local_whisper'],
  TRANSLATION: ['deepl', 'google', 'libretranslate'],
  AI_ASSISTANT: ['openai', 'anthropic', 'mistral', 'ollama'],
} as const

export type Capability = keyof typeof CAPABILITIES
export type ProviderId = (typeof CAPABILITIES)[Capability][number]

export function isProviderAllowed(
  capability: Capability,
  providerId: ProviderId
): boolean {
  return (CAPABILITIES[capability] as readonly ProviderId[]).includes(providerId)
}
