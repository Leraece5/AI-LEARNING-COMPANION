import {
  CAPABILITIES,
  type Capability,
  type ProviderId,
} from '@/core/providers/capabilities'
import { PROVIDER_DEFINITIONS } from '@/core/providers/definitions'
import {
  AnthropicAssistantProvider,
  MistralAssistantProvider,
  OllamaAssistantProvider,
  OpenAIAssistantProvider,
} from '@/core/providers/mocks/assistant'
import {
  DeepgramTranscriptionProvider,
  ElevenLabsTranscriptionProvider,
  GroqTranscriptionProvider,
  LocalWhisperProvider,
  OpenAITranscriptionProvider,
} from '@/core/providers/mocks/transcription'
import {
  DeepLTranslationProvider,
  GoogleTranslationProvider,
  LibreTranslateProvider,
} from '@/core/providers/mocks/translation'
import type {
  AIAssistantProvider,
  ProviderFor,
  TranscriptionProvider,
  TranslationProvider,
} from '@/core/providers/types'

type TranscriptionFactories = Record<
  (typeof CAPABILITIES)['TRANSCRIPTION'][number],
  () => TranscriptionProvider
>
type TranslationFactories = Record<
  (typeof CAPABILITIES)['TRANSLATION'][number],
  () => TranslationProvider
>
type AssistantFactories = Record<
  (typeof CAPABILITIES)['AI_ASSISTANT'][number],
  () => AIAssistantProvider
>

interface ProviderFactories {
  TRANSCRIPTION: TranscriptionFactories
  TRANSLATION: TranslationFactories
  AI_ASSISTANT: AssistantFactories
}

export const PROVIDER_FACTORIES: ProviderFactories = {
  TRANSCRIPTION: {
    groq: () => new GroqTranscriptionProvider(),
    elevenlabs: () => new ElevenLabsTranscriptionProvider(),
    deepgram: () => new DeepgramTranscriptionProvider(),
    openai: () => new OpenAITranscriptionProvider(),
    local_whisper: () => new LocalWhisperProvider(),
  },
  TRANSLATION: {
    deepl: () => new DeepLTranslationProvider(),
    google: () => new GoogleTranslationProvider(),
    libretranslate: () => new LibreTranslateProvider(),
  },
  AI_ASSISTANT: {
    openai: () => new OpenAIAssistantProvider(),
    anthropic: () => new AnthropicAssistantProvider(),
    mistral: () => new MistralAssistantProvider(),
    ollama: () => new OllamaAssistantProvider(),
  },
}

export class ProviderUnavailableError extends Error {
  constructor(capability: Capability, providerId: ProviderId) {
    super(`Aucun fournisseur « ${providerId} » pour la capacité ${capability}.`)
    this.name = 'ProviderUnavailableError'
  }
}

export function createProvider<C extends Capability>(
  capability: C,
  providerId: ProviderId
): ProviderFor<C> {
  const factories = PROVIDER_FACTORIES[capability] as unknown as Record<
    string,
    (() => ProviderFor<C>) | undefined
  >
  const factory = factories[providerId]
  if (!factory) {
    throw new ProviderUnavailableError(capability, providerId)
  }
  return factory()
}

export function assertProviderRegistryConsistent(): void {
  for (const capability of Object.keys(CAPABILITIES) as Capability[]) {
    for (const providerId of CAPABILITIES[capability] as readonly ProviderId[]) {
      const definition = PROVIDER_DEFINITIONS[providerId]
      if (!definition) {
        throw new Error(`Définition manquante pour « ${providerId} ».`)
      }
      if (!definition.capabilities.includes(capability)) {
        throw new Error(
          `« ${providerId} » n'annonce pas la capacité ${capability}.`
        )
      }
    }
  }
}

assertProviderRegistryConsistent()
