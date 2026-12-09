import type { ProviderConfigStore } from '@/core/ports/provider-config-store'
import type { ProviderId } from '@/core/providers/capabilities'
import { getActiveProviderId } from '@/core/providers/provider-config'
import { createProvider } from '@/core/providers/registry'
import { ASSISTANT_NEEDS_LLM_MESSAGE } from '@/core/services/messages'

export interface AssistantAnswered {
  status: 'answered'
  text: string
  providerId: ProviderId
}

export interface AssistantNeedsConfiguration {
  status: 'needs-configuration'
  message: string
}

export type AssistantOutcome =
  | AssistantAnswered
  | AssistantNeedsConfiguration

export async function askAssistant(
  prompt: string,
  context: string,
  store: ProviderConfigStore
): Promise<AssistantOutcome> {
  const llmId = await getActiveProviderId('AI_ASSISTANT', store)
  if (!(await store.isProviderConfigured(llmId))) {
    return {
      status: 'needs-configuration',
      message: ASSISTANT_NEEDS_LLM_MESSAGE,
    }
  }

  const llm = createProvider('AI_ASSISTANT', llmId)
  return {
    status: 'answered',
    text: await llm.ask(prompt, context),
    providerId: llmId,
  }
}
