import { createConnection } from 'node:net'
import type { NetworkRoute, NetworkTestResult } from '@shared/types'

export type WebRtcIpHandlingPolicy = 'default' | 'disable_non_proxied_udp'

export interface ElectronProxyConfig {
  mode: 'direct' | 'system' | 'fixed_servers'
  proxyRules?: string
  proxyBypassRules?: string
}

export const DEFAULT_NETWORK_ROUTE: NetworkRoute = { mode: 'system' }

/**
 * Resolves the effective Network Route for an Account Profile: profile override
 * takes precedence over the global default.
 */
export function resolveEffectiveNetworkRoute(
  globalDefault: NetworkRoute | undefined,
  profileOverride: NetworkRoute | undefined
): NetworkRoute {
  return profileOverride ?? globalDefault ?? DEFAULT_NETWORK_ROUTE
}

/**
 * Translates a Network Route into an Electron proxy config. Proxy routes are
 * strictly fail-closed: no `direct://` fallback is ever appended.
 */
export function buildElectronProxyConfig(route: NetworkRoute): ElectronProxyConfig {
  if (route.mode === 'direct') {
    return { mode: 'direct' }
  }
  if (route.mode === 'system') {
    return { mode: 'system' }
  }
  const host = route.host.includes(':') && !route.host.startsWith('[') ? `[${route.host}]` : route.host
  return {
    mode: 'fixed_servers',
    proxyRules: `${route.protocol}://${host}:${route.port}`,
    proxyBypassRules: '<local>'
  }
}

/**
 * Prevents local/real IP leaks over WebRTC STUN/UDP whenever traffic is routed
 * through a proxy.
 */
export function getWebRtcPolicyForRoute(route: NetworkRoute): WebRtcIpHandlingPolicy {
  return route.mode === 'proxy' ? 'disable_non_proxied_udp' : 'default'
}

export function buildAcceptLanguageHeader(localeOverride: string | undefined): string | undefined {
  if (!localeOverride) return undefined
  const base = localeOverride.split('-')[0]
  if (base && base !== localeOverride) {
    return `${localeOverride},${base};q=0.9`
  }
  return localeOverride
}

export function isMatchingProxyAuth(
  route: NetworkRoute,
  authHost: string,
  authPort: number
): boolean {
  if (route.mode !== 'proxy') return false
  if (!route.username) return false
  return authHost.toLowerCase() === route.host.toLowerCase() && authPort === route.port
}

/**
 * On-demand TCP reachability check triggered strictly by user action.
 * Never logs credentials or runs automatically in the background.
 */
export async function probeNetworkRoute(
  route: NetworkRoute,
  timeoutMs = 5_000
): Promise<NetworkTestResult> {
  if (route.mode !== 'proxy') {
    return { reachable: true, latencyMs: 0 }
  }

  const startedAt = Date.now()
  return new Promise<NetworkTestResult>((resolve) => {
    const socket = createConnection({ host: route.host, port: route.port })
    let settled = false

    const finish = (result: NetworkTestResult) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(result)
    }

    socket.setTimeout(timeoutMs)
    socket.once('connect', () => {
      finish({ reachable: true, latencyMs: Date.now() - startedAt })
    })
    socket.once('timeout', () => {
      finish({ reachable: false, error: 'Connection timed out' })
    })
    socket.once('error', (error) => {
      finish({ reachable: false, error: error.message || 'Proxy unreachable' })
    })
  })
}
