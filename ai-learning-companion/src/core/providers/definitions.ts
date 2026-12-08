import type { Capability, ProviderId } from '@/core/providers/capabilities'

export type ProviderTransport = 'direct' | 'backend'

export interface ProviderDefinition {
  readonly id: ProviderId
  readonly label: string
  readonly capabilities: readonly Capability[]
  readonly requiresApiKey: boolean
  readonly transport: ProviderTransport
}

export const PROVIDER_DEFINITIONS: Record<ProviderId, ProviderDefinition> = {
  groq: {
    id: 'groq',
    label: 'Groq Whisper',
    capabilities: ['TRANSCRIPTION'],
    requiresApiKey: true,
    transport: 'backend',
  },
  elevenlabs: {
    id: 'elevenlabs',
    label: 'ElevenLabs',
    capabilities: ['TRANSCRIPTION'],
    requiresApiKey: true,
    transport: 'backend',
  },
  deepgram: {
    id: 'deepgram',
    label: 'Deepgram',
    capabilities: ['TRANSCRIPTION'],
    requiresApiKey: true,
    transport: 'backend',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    capabilities: ['TRANSCRIPTION', 'AI_ASSISTANT'],
    requiresApiKey: true,
    transport: 'backend',
  },
  local_whisper: {
    id: 'local_whisper',
    label: 'Whisper.cpp (local)',
    capabilities: ['TRANSCRIPTION'],
    requiresApiKey: false,
    transport: 'direct',
  },
  deepl: {
    id: 'deepl',
    label: 'DeepL',
    capabilities: ['TRANSLATION'],
    requiresApiKey: true,
    transport: 'backend',
  },
  google: {
    id: 'google',
    label: 'Google Translate',
    capabilities: ['TRANSLATION'],
    requiresApiKey: true,
    transport: 'backend',
  },
  libretranslate: {
    id: 'libretranslate',
    label: 'LibreTranslate (local)',
    capabilities: ['TRANSLATION'],
    requiresApiKey: false,
    transport: 'direct',
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    capabilities: ['AI_ASSISTANT'],
    requiresApiKey: true,
    transport: 'backend',
  },
  mistral: {
    id: 'mistral',
    label: 'Mistral',
    capabilities: ['AI_ASSISTANT'],
    requiresApiKey: true,
    transport: 'backend',
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama (local)',
    capabilities: ['AI_ASSISTANT'],
    requiresApiKey: false,
    transport: 'direct',
  },
}
