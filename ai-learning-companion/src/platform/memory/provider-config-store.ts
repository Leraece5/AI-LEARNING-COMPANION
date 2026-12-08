import type { ProviderConfigStore } from '@/core/ports/provider-config-store'
import type { Capability, ProviderId } from '@/core/providers/capabilities'

export class MemoryProviderConfigStore implements ProviderConfigStore {
  private readonly activeProviders = new Map<Capability, ProviderId>()
  private readonly localEndpoints = new Map<ProviderId, string>()

  async getActiveProviderId(
    capability: Capability
  ): Promise<ProviderId | null> {
    return this.activeProviders.get(capability) ?? null
  }

  async setActiveProviderId(
    capability: Capability,
    providerId: ProviderId
  ): Promise<void> {
    this.activeProviders.set(capability, providerId)
  }

  async getLocalEndpoint(providerId: ProviderId): Promise<string | null> {
    return this.localEndpoints.get(providerId) ?? null
  }

  async setLocalEndpoint(providerId: ProviderId, url: string): Promise<void> {
    this.localEndpoints.set(providerId, url)
  }

  async clearLocalEndpoint(providerId: ProviderId): Promise<void> {
    this.localEndpoints.delete(providerId)
  }
}
