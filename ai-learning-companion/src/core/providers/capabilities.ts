export const CAPABILITIES = {
  TRANSCRIPTION: ['groq', 'elevenlabs', 'deepgram', 'openai', 'local_whisper'],
  TRANSLATION: ['deepl', 'google', 'libretranslate'],
  AI_ASSISTANT: ['openai', 'anthropic', 'mistral', 'ollama'],
} as const

export type Capability = keyof typeof CAPABILITIES
export type ProviderId = (typeof CAPABILITIES)[Capability][number]

export interface CapabilityRequirement {
  readonly isRequired: boolean
}

export const CAPABILITY_REQUIREMENTS: Record<
  Capability,
  CapabilityRequirement
> = {
  TRANSCRIPTION: { isRequired: true },
  TRANSLATION: { isRequired: false },
  AI_ASSISTANT: { isRequired: false },
}

export function isProviderAllowed(
  capability: Capability,
  providerId: ProviderId
): boolean {
  return (CAPABILITIES[capability] as readonly ProviderId[]).includes(providerId)
}

export function isCapabilityRequired(capability: Capability): boolean {
  return CAPABILITY_REQUIREMENTS[capability].isRequired
}
