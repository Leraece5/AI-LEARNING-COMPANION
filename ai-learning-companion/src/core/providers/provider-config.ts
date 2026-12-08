import type { ProviderConfigStore } from '@/core/ports/provider-config-store'
import {
  CAPABILITIES,
  isProviderAllowed,
  type Capability,
  type ProviderId,
} from '@/core/providers/capabilities'
import {
  PROVIDER_DEFINITIONS,
  type ProviderDefinition,
} from '@/core/providers/definitions'

export const DEFAULT_ACTIVE_PROVIDER: Record<Capability, ProviderId> = {
  TRANSCRIPTION: 'groq',
  TRANSLATION: 'deepl',
  AI_ASSISTANT: 'openai',
}

export class ProviderConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ProviderConfigError'
  }
}

export function listProviders(capability: Capability): readonly ProviderId[] {
  return CAPABILITIES[capability]
}

export function getProviderDefinition(
  providerId: ProviderId
): ProviderDefinition {
  return PROVIDER_DEFINITIONS[providerId]
}

export async function getActiveProviderId(
  capability: Capability,
  store: ProviderConfigStore
): Promise<ProviderId> {
  const stored = await store.getActiveProviderId(capability)
  if (stored && isProviderAllowed(capability, stored)) {
    return stored
  }
  if (stored) {
    console.warn(
      `[providers] Fournisseur « ${stored} » invalide pour ${capability} ; retour au défaut.`
    )
  }
  return DEFAULT_ACTIVE_PROVIDER[capability]
}

export async function getActiveProviderDefinition(
  capability: Capability,
  store: ProviderConfigStore
): Promise<ProviderDefinition> {
  return getProviderDefinition(await getActiveProviderId(capability, store))
}

export async function setActiveProviderId(
  capability: Capability,
  providerId: ProviderId,
  store: ProviderConfigStore
): Promise<void> {
  if (!isProviderAllowed(capability, providerId)) {
    throw new ProviderConfigError(
      `Fournisseur « ${providerId} » indisponible pour ${capability}. Disponibles : ${CAPABILITIES[capability].join(', ')}.`
    )
  }
  await store.setActiveProviderId(capability, providerId)
}

export async function setProviderCredential(
  providerId: ProviderId,
  value: string,
  store: ProviderConfigStore
): Promise<void> {
  const definition = PROVIDER_DEFINITIONS[providerId]
  if (definition.transport === 'backend') {
    throw new ProviderConfigError(
      `La clé de ${definition.label} reste côté backend (modèle hybride). Aucune clé n'est stockée dans l'extension.`
    )
  }

  const endpoint = value.trim()
  if (!endpoint) {
    throw new ProviderConfigError('URL locale vide.')
  }

  try {
    const url = new URL(endpoint)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error('protocole')
    }
  } catch {
    throw new ProviderConfigError(
      `URL locale invalide pour ${definition.label} : « ${endpoint} » (ex. http://localhost:11434).`
    )
  }

  await store.setLocalEndpoint(providerId, endpoint)
}

export async function clearProviderCredential(
  providerId: ProviderId,
  store: ProviderConfigStore
): Promise<void> {
  const definition = PROVIDER_DEFINITIONS[providerId]
  if (definition.transport === 'backend') {
    throw new ProviderConfigError(
      `La configuration de ${definition.label} est gérée côté backend.`
    )
  }
  await store.clearLocalEndpoint(providerId)
}
