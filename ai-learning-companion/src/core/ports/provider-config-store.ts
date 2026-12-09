import type { Capability, ProviderId } from '@/core/providers/capabilities'

export interface ProviderConfigStore {
  getActiveProviderId(capability: Capability): Promise<ProviderId | null>
  setActiveProviderId(
    capability: Capability,
    providerId: ProviderId
  ): Promise<void>
  getLocalEndpoint(providerId: ProviderId): Promise<string | null>
  setLocalEndpoint(providerId: ProviderId, url: string): Promise<void>
  clearLocalEndpoint(providerId: ProviderId): Promise<void>
  isProviderConfigured(providerId: ProviderId): Promise<boolean>
  setProviderConfigured(
    providerId: ProviderId,
    configured: boolean
  ): Promise<void>
}
