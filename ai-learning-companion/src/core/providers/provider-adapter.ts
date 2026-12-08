import type { ProviderConfigStore } from '@/core/ports/provider-config-store'
import type { Capability } from '@/core/providers/capabilities'
import { getActiveProviderId } from '@/core/providers/provider-config'
import { createProvider } from '@/core/providers/registry'
import type { ProviderFor } from '@/core/providers/types'

export async function getProvider<C extends Capability>(
  capability: C,
  store: ProviderConfigStore
): Promise<ProviderFor<C>> {
  const providerId = await getActiveProviderId(capability, store)
  return createProvider(capability, providerId)
}
