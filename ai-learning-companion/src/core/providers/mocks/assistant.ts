import {
  isCapabilityRequired,
  type ProviderId,
} from '@/core/providers/capabilities'
import {
  PROVIDER_DEFINITIONS,
  type ProviderTransport,
} from '@/core/providers/definitions'
import { mockDelay } from '@/core/providers/mocks/mock-delay'
import type { AIAssistantProvider } from '@/core/providers/types'

abstract class MockAssistantProvider implements AIAssistantProvider {
  readonly capability = 'AI_ASSISTANT' as const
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

  async ask(prompt: string, context: string): Promise<string> {
    await mockDelay()
    return `[${this.label}] Réponse factice. Question : « ${prompt.slice(0, 80)} ». Contexte : ${context.slice(0, 80)}…`
  }
}

export class OpenAIAssistantProvider extends MockAssistantProvider {
  constructor() {
    super('openai')
  }
}

export class AnthropicAssistantProvider extends MockAssistantProvider {
  constructor() {
    super('anthropic')
  }
}

export class MistralAssistantProvider extends MockAssistantProvider {
  constructor() {
    super('mistral')
  }
}

export class OllamaAssistantProvider extends MockAssistantProvider {
  constructor() {
    super('ollama')
  }
}
