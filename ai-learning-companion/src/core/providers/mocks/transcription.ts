import type { TranscriptionResult } from '@/core/domain/transcript'
import {
  isCapabilityRequired,
  type ProviderId,
} from '@/core/providers/capabilities'
import {
  PROVIDER_DEFINITIONS,
  type ProviderTransport,
} from '@/core/providers/definitions'
import { mockDelay } from '@/core/providers/mocks/mock-delay'
import type { TranscriptionProvider } from '@/core/providers/types'

abstract class MockTranscriptionProvider implements TranscriptionProvider {
  readonly capability = 'TRANSCRIPTION' as const
  readonly label: string
  readonly requiresApiKey: boolean
  readonly transport: ProviderTransport

  constructor(readonly id: ProviderId) {
    const definition = PROVIDER_DEFINITIONS[id]
    this.label = definition.label
    this.requiresApiKey = definition.requiresApiKey
    this.transport = definition.transport
  }

  get name(): string {
    return this.id
  }

  get isRequired(): boolean {
    return isCapabilityRequired(this.capability)
  }

  async transcribe(
    audio: Blob,
    language: string
  ): Promise<TranscriptionResult> {
    await mockDelay()
    const target = language || 'en'
    const sizeKo = Math.max(1, Math.round(audio.size / 1024))

    return {
      language: target,
      text: `[${this.label}] Transcription factice (${target}, ${sizeKo} Ko). Aucun appel réseau.`,
      segments: [
        {
          index: 0,
          startMs: 0,
          endMs: 5000,
          text: `[${this.label}] Segment factice 1.`,
        },
        {
          index: 1,
          startMs: 5000,
          endMs: 10000,
          text: `[${this.label}] Segment factice 2.`,
        },
      ],
    }
  }
}

export class GroqTranscriptionProvider extends MockTranscriptionProvider {
  constructor() {
    super('groq')
  }
}

export class ElevenLabsTranscriptionProvider extends MockTranscriptionProvider {
  constructor() {
    super('elevenlabs')
  }
}

export class DeepgramTranscriptionProvider extends MockTranscriptionProvider {
  constructor() {
    super('deepgram')
  }
}

export class OpenAITranscriptionProvider extends MockTranscriptionProvider {
  constructor() {
    super('openai')
  }
}

export class LocalWhisperProvider extends MockTranscriptionProvider {
  constructor() {
    super('local_whisper')
  }
}
