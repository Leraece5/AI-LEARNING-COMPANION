import type { ProviderConfigStore } from '@/core/ports/provider-config-store'
import type { ProviderId } from '@/core/providers/capabilities'
import { getActiveProviderId } from '@/core/providers/provider-config'
import { createProvider } from '@/core/providers/registry'
import {
  LLM_TRANSLATION_PROMPT,
  TRANSLATION_NEEDS_LLM_MESSAGE,
} from '@/core/services/messages'

export interface TranslationSuccess {
  status: 'translated'
  text: string
  providerId: ProviderId
  via: 'llm' | 'translation-provider'
}

export interface TranslationNeedsConfiguration {
  status: 'needs-configuration'
  message: string
}

export type TranslationOutcome =
  | TranslationSuccess
  | TranslationNeedsConfiguration

export async function translateText(
  text: string,
  targetLanguage: string,
  store: ProviderConfigStore
): Promise<TranslationOutcome> {
  const llmId = await getActiveProviderId('AI_ASSISTANT', store)
  if (await store.isProviderConfigured(llmId)) {
    const llm = createProvider('AI_ASSISTANT', llmId)
    const prompt = `${LLM_TRANSLATION_PROMPT}\nLangue cible : ${targetLanguage}\n\n${text}`
    return {
      status: 'translated',
      text: await llm.ask(prompt, ''),
      providerId: llmId,
      via: 'llm',
    }
  }

  const translatorId = await getActiveProviderId('TRANSLATION', store)
  if (await store.isProviderConfigured(translatorId)) {
    const translator = createProvider('TRANSLATION', translatorId)
    return {
      status: 'translated',
      text: await translator.translate(text, targetLanguage),
      providerId: translatorId,
      via: 'translation-provider',
    }
  }

  return {
    status: 'needs-configuration',
    message: TRANSLATION_NEEDS_LLM_MESSAGE,
  }
}
