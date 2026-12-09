import type { ProviderConfigStore } from '@/core/ports/provider-config-store'
import type { Capability, ProviderId } from '@/core/providers/capabilities'

const ACTIVE_PROVIDER_KEYS: Record<Capability, string> = {
  TRANSCRIPTION: 'active_provider_transcription',
  TRANSLATION: 'active_provider_translation',
  AI_ASSISTANT: 'active_provider_ai',
}

function localEndpointKey(providerId: ProviderId): string {
  return `url_${providerId}`
}

function configuredKey(providerId: ProviderId): string {
  return `configured_${providerId}`
}

export class ChromeProviderConfigStore implements ProviderConfigStore {
  async getActiveProviderId(
    capability: Capability
  ): Promise<ProviderId | null> {
    const key = ACTIVE_PROVIDER_KEYS[capability]
    const stored = await chrome.storage.local.get(key)
    const value = stored[key]
    return typeof value === 'string' ? (value as ProviderId) : null
  }

  async setActiveProviderId(
    capability: Capability,
    providerId: ProviderId
  ): Promise<void> {
    await chrome.storage.local.set({
      [ACTIVE_PROVIDER_KEYS[capability]]: providerId,
    })
  }

  async getLocalEndpoint(providerId: ProviderId): Promise<string | null> {
    const key = localEndpointKey(providerId)
    const stored = await chrome.storage.local.get(key)
    const value = stored[key]
    return typeof value === 'string' ? value : null
  }

  async setLocalEndpoint(providerId: ProviderId, url: string): Promise<void> {
    await chrome.storage.local.set({ [localEndpointKey(providerId)]: url })
  }

  async clearLocalEndpoint(providerId: ProviderId): Promise<void> {
    await chrome.storage.local.remove(localEndpointKey(providerId))
  }

  async isProviderConfigured(providerId: ProviderId): Promise<boolean> {
    const endpoint = await this.getLocalEndpoint(providerId)
    if (endpoint) {
      return true
    }

    const key = configuredKey(providerId)
    const stored = await chrome.storage.local.get(key)
    return stored[key] === true
  }

  async setProviderConfigured(
    providerId: ProviderId,
    configured: boolean
  ): Promise<void> {
    const key = configuredKey(providerId)
    if (configured) {
      await chrome.storage.local.set({ [key]: true })
    } else {
      await chrome.storage.local.remove(key)
    }
  }
}

export const chromeProviderConfigStore = new ChromeProviderConfigStore()
