import { describe, expect, it, vi } from 'vitest'
import {
  buildAcceptLanguageHeader,
  buildElectronProxyConfig,
  getWebRtcPolicyForRoute,
  isMatchingProxyAuth,
  resolveEffectiveNetworkRoute
} from '../../src/main/network/network-route'
import { VaultService, type VaultStorageAdapter } from '../../src/main/vault/vault-service'
import { dispatchIpcRequest } from '../../src/main/ipc/dispatch'
import { IPC_CHANNELS } from '../../src/shared/ipc'
import type { ProfileViewHostAdapter } from '../../src/main/browser/profile-view-host'
import type { NetworkRoute, UiPrefs } from '../../src/shared/types'

const FAST_TEST_KDF = { m: 1024, t: 1, p: 1, dkLen: 32 }

function createMemoryStorage(): VaultStorageAdapter {
  let rawVault: string | null = null
  let uiPrefs: UiPrefs | null = null
  return {
    vaultExists: async () => rawVault !== null,
    readVault: async () => rawVault,
    writeVault: async (serialized) => {
      rawVault = serialized
    },
    deleteVault: async () => {
      rawVault = null
    },
    readUiPrefs: async () => uiPrefs,
    writeUiPrefs: async (prefs) => {
      uiPrefs = { ...prefs }
    }
  }
}

function createMockViewHost(): ProfileViewHostAdapter {
  return {
    showProfile: vi.fn(async () => undefined),
    updateProfileRuntime: vi.fn(async () => undefined),
    reloadProfileUrl: vi.fn(),
    hideAll: vi.fn(),
    suspendProfile: vi.fn(async () => undefined),
    destroyProfile: vi.fn(async () => undefined),
    destroyAll: vi.fn(async () => undefined),
    setBounds: vi.fn()
  }
}

describe('Network Route policy helpers', () => {
  it('resolves global default vs per-profile override and keeps proxies fail-closed', () => {
    const globalProxy: NetworkRoute = {
      mode: 'proxy',
      protocol: 'socks5',
      host: '127.0.0.1',
      port: 1080,
      username: 'u',
      password: 'p'
    }
    const direct: NetworkRoute = { mode: 'direct' }

    expect(resolveEffectiveNetworkRoute(globalProxy, undefined)).toEqual(globalProxy)
    expect(resolveEffectiveNetworkRoute(globalProxy, direct)).toEqual(direct)

    const electronProxy = buildElectronProxyConfig(globalProxy)
    expect(electronProxy).toEqual({
      mode: 'fixed_servers',
      proxyRules: 'socks5://127.0.0.1:1080',
      proxyBypassRules: '<local>'
    })
    expect(electronProxy.proxyRules).not.toContain('direct')

    expect(getWebRtcPolicyForRoute(globalProxy)).toBe('disable_non_proxied_udp')
    expect(getWebRtcPolicyForRoute(direct)).toBe('default')
    expect(getWebRtcPolicyForRoute({ mode: 'system' })).toBe('default')

    expect(isMatchingProxyAuth(globalProxy, '127.0.0.1', 1080)).toBe(true)
    expect(isMatchingProxyAuth(globalProxy, 'evil.example', 1080)).toBe(false)
    expect(buildAcceptLanguageHeader('en-US')).toBe('en-US,en;q=0.9')
    expect(buildAcceptLanguageHeader('fa')).toBe('fa')
  })

  it('validates proxy host/port, locale tags, and IANA timezones at IPC boundary', async () => {
    const service = new VaultService({ storage: createMemoryStorage(), kdfParams: FAST_TEST_KDF })

    expect(
      (
        await dispatchIpcRequest(service, IPC_CHANNELS.TEST_NETWORK_ROUTE, {
          route: { mode: 'proxy', protocol: 'http', host: 'http://127.0.0.1', port: 8080 }
        })
      ).ok
    ).toBe(false)

    expect(
      (
        await dispatchIpcRequest(service, IPC_CHANNELS.TEST_NETWORK_ROUTE, {
          route: { mode: 'proxy', protocol: 'socks5', host: '127.0.0.1', port: 70000 }
        })
      ).ok
    ).toBe(false)

    expect(
      (
        await dispatchIpcRequest(service, IPC_CHANNELS.CREATE_PROFILE, {
          platform: 'telegram',
          label: 'Bad TZ',
          timezoneOverride: 'Mars/Phobos'
        })
      ).ok
    ).toBe(false)

    expect(
      (
        await dispatchIpcRequest(service, IPC_CHANNELS.CREATE_PROFILE, {
          platform: 'telegram',
          label: 'Bad Locale',
          localeOverride: 'not valid!'
        })
      ).ok
    ).toBe(false)
  })
})

describe('VaultService Network Route integration', () => {
  it('propagates global default route only to inheriting profiles and supports on-demand testing', async () => {
    const viewHost = createMockViewHost()
    const networkProbe = vi.fn(async () => ({ reachable: true, latencyMs: 12 }))
    const service = new VaultService({
      storage: createMemoryStorage(),
      viewHost,
      networkProbe,
      kdfParams: FAST_TEST_KDF
    })

    await service.setupVault('RoutePass!123')
    await service.confirmRecoveryKey()

    const baleRes = await service.createProfile({
      platform: 'bale',
      label: 'Bale Direct',
      networkRoute: { mode: 'direct' }
    })
    const igRes = await service.createProfile({
      platform: 'instagram',
      label: 'Instagram Inherit',
      localeOverride: 'en-US',
      timezoneOverride: 'Europe/Berlin'
    })
    expect(baleRes.ok && igRes.ok).toBe(true)
    if (!baleRes.ok || !igRes.ok) return

    const baleId = baleRes.data.profiles!.find((p) => p.platform === 'bale')!.id
    const igId = igRes.data.profiles!.find((p) => p.platform === 'instagram')!.id

    expect(viewHost.showProfile).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: igId }),
      'https://www.instagram.com/',
      undefined,
      {
        route: { mode: 'system' },
        localeOverride: 'en-US',
        timezoneOverride: 'Europe/Berlin'
      }
    )

    const globalProxy: NetworkRoute = {
      mode: 'proxy',
      protocol: 'socks5',
      host: '127.0.0.1',
      port: 1080
    }
    await service.updateSettings({ defaultNetworkRoute: globalProxy })

    expect(viewHost.updateProfileRuntime).toHaveBeenCalledWith(igId, {
      route: globalProxy,
      localeOverride: 'en-US',
      timezoneOverride: 'Europe/Berlin'
    })
    expect(viewHost.updateProfileRuntime).not.toHaveBeenCalledWith(baleId, expect.anything())

    const probeResult = await service.testNetworkRoute(globalProxy)
    expect(probeResult).toEqual({
      ok: true,
      data: { reachable: true, latencyMs: 12 }
    })
    expect(networkProbe).toHaveBeenCalledWith(globalProxy)
  })
})
