import type { TranscriptionResult } from '@/core/domain/transcript'
import type { Capability, ProviderId } from '@/core/providers/capabilities'
import type { ProviderTransport } from '@/core/providers/definitions'

export interface ProviderBase {
  readonly id: ProviderId
  readonly name: string
  readonly label: string
  readonly capability: Capability
  readonly requiresApiKey: boolean
  readonly isRequired: boolean
  readonly transport: ProviderTransport
}

export interface TranscriptionProvider extends ProviderBase {
  readonly capability: 'TRANSCRIPTION'
  transcribe(audio: Blob, language: string): Promise<TranscriptionResult>
}

export interface TranslationProvider extends ProviderBase {
  readonly capability: 'TRANSLATION'
  translate(text: string, targetLanguage: string): Promise<string>
}

export interface AIAssistantProvider extends ProviderBase {
  readonly capability: 'AI_ASSISTANT'
  ask(prompt: string, context: string): Promise<string>
}

export interface ProviderByCapability {
  TRANSCRIPTION: TranscriptionProvider
  TRANSLATION: TranslationProvider
  AI_ASSISTANT: AIAssistantProvider
}

export type ProviderFor<C extends Capability> = ProviderByCapability[C]
export type AnyProvider = ProviderByCapability[Capability]
