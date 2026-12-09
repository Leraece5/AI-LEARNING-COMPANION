import {
  isCapabilityRequired,
  type ProviderId,
} from '@/core/providers/capabilities'
import {
  PROVIDER_DEFINITIONS,
  type ProviderTransport,
} from '@/core/providers/definitions'
import { mockDelay } from '@/core/providers/mocks/mock-delay'
import type { TranslationProvider } from '@/core/providers/types'

abstract class MockTranslationProvider implements TranslationProvider {
  readonly capability = 'TRANSLATION' as const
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

  async translate(text: string, targetLanguage: string): Promise<string> {
    await mockDelay()
    return `[${this.label}] Traduction factice vers ${targetLanguage} : ${text.slice(0, 120)}`
  }
}

export class DeepLTranslationProvider extends MockTranslationProvider {
  constructor() {
    super('deepl')
  }
}

export class GoogleTranslationProvider extends MockTranslationProvider {
  constructor() {
    super('google')
  }
}

export class LibreTranslateProvider extends MockTranslationProvider {
  constructor() {
    super('libretranslate')
  }
}
