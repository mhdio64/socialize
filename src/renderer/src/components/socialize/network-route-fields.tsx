import { useState } from 'react'
import { RiGlobalLine, RiShieldCheckLine } from '@remixicon/react'
import { Button } from '@/components/base/buttons/button'
import { Input } from '@/components/base/input/input'
import { Select, SelectItem } from '@/components/base/select/select'
import { Chip } from '@/components/base/badges/chip'
import type { NetworkRoute, NetworkTestResult, ProxyProtocol } from '@shared/types'
import type { UiCopy } from '../../lib/i18n'

export type RouteSelectionMode = 'inherit' | 'direct' | 'system' | 'proxy'

export interface NetworkRouteDraft {
  mode: RouteSelectionMode
  protocol: ProxyProtocol
  host: string
  port: string
  username: string
  password: string
}

export function routeToDraft(
  route: NetworkRoute | undefined,
  allowInherit: boolean
): NetworkRouteDraft {
  if (!route) {
    return {
      mode: allowInherit ? 'inherit' : 'system',
      protocol: 'socks5',
      host: '',
      port: '1080',
      username: '',
      password: ''
    }
  }
  if (route.mode === 'proxy') {
    return {
      mode: 'proxy',
      protocol: route.protocol,
      host: route.host,
      port: String(route.port),
      username: route.username ?? '',
      password: route.password ?? ''
    }
  }
  return {
    mode: route.mode,
    protocol: 'socks5',
    host: '',
    port: '1080',
    username: '',
    password: ''
  }
}

export function draftToRoute(
  draft: NetworkRouteDraft,
  t: UiCopy
): { ok: true; route: NetworkRoute | null } | { ok: false; error: string } {
  if (draft.mode === 'inherit') return { ok: true, route: null }
  if (draft.mode === 'direct') return { ok: true, route: { mode: 'direct' } }
  if (draft.mode === 'system') return { ok: true, route: { mode: 'system' } }

  const host = draft.host.trim()
  if (!host || /[\s/@?#]/.test(host)) {
    return { ok: false, error: t.invalidProxyHost }
  }
  const port = Number(draft.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, error: t.invalidProxyPort }
  }

  return {
    ok: true,
    route: {
      mode: 'proxy',
      protocol: draft.protocol,
      host,
      port,
      ...(draft.username ? { username: draft.username } : {}),
      ...(draft.password ? { password: draft.password } : {})
    }
  }
}

interface NetworkRouteFieldsProps {
  label: string
  draft: NetworkRouteDraft
  onChange: (next: NetworkRouteDraft) => void
  allowInherit: boolean
  t: UiCopy
  onTestRoute: (route: NetworkRoute) => Promise<NetworkTestResult | null>
}

export function NetworkRouteFields({
  label,
  draft,
  onChange,
  allowInherit,
  t,
  onTestRoute
}: NetworkRouteFieldsProps) {
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<NetworkTestResult | null>(null)
  const [testError, setTestError] = useState<string | null>(null)

  const handleTest = async () => {
    setTestResult(null)
    setTestError(null)
    const built = draftToRoute(draft, t)
    if (!built.ok) {
      setTestError(built.error)
      return
    }
    if (!built.route) return

    setTesting(true)
    try {
      const result = await onTestRoute(built.route)
      if (result) {
        setTestResult(result)
      } else {
        setTestError(t.proxyUnreachable)
      }
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Select
        label={label}
        selectedKey={draft.mode}
        onSelectionChange={(key) => {
          setTestResult(null)
          setTestError(null)
          onChange({ ...draft, mode: String(key) as RouteSelectionMode })
        }}
      >
        {allowInherit && (
          <SelectItem id="inherit" textValue={t.routeInherit}>
            {t.routeInherit}
          </SelectItem>
        )}
        <SelectItem id="system" textValue={t.routeSystem}>
          {t.routeSystem}
        </SelectItem>
        <SelectItem id="direct" textValue={t.routeDirect}>
          {t.routeDirect}
        </SelectItem>
        <SelectItem id="proxy" textValue={t.routeProxy}>
          {t.routeProxy}
        </SelectItem>
      </Select>

      {draft.mode === 'proxy' && (
        <div className="flex flex-col gap-3 rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[120px_1fr_92px] items-end">
            <Select
              label={t.proxyProtocolLabel}
              size="sm"
              triggerClassName="h-8 py-0"
              selectedKey={draft.protocol}
              onSelectionChange={(key) => {
                setTestResult(null)
                onChange({ ...draft, protocol: String(key) as ProxyProtocol })
              }}
            >
              <SelectItem id="socks5" textValue="SOCKS5">
                SOCKS5
              </SelectItem>
              <SelectItem id="http" textValue="HTTP">
                HTTP
              </SelectItem>
            </Select>

            <Input
              label={t.proxyHostLabel}
              size="small"
              placeholder="127.0.0.1"
              inputDir="ltr"
              value={draft.host}
              onChange={(host) => {
                setTestResult(null)
                setTestError(null)
                onChange({ ...draft, host })
              }}
            />

            <Input
              label={t.proxyPortLabel}
              size="small"
              placeholder="1080"
              inputDir="ltr"
              value={draft.port}
              onChange={(port) => {
                setTestResult(null)
                setTestError(null)
                onChange({ ...draft, port })
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Input
              label={t.proxyUsernameLabel}
              size="small"
              placeholder={t.optionalPlaceholder}
              inputDir="ltr"
              value={draft.username}
              onChange={(username) => onChange({ ...draft, username })}
            />
            <Input
              label={t.proxyPasswordLabel}
              size="small"
              type="password"
              placeholder={t.optionalPlaceholder}
              inputDir="ltr"
              value={draft.password}
              onChange={(password) => onChange({ ...draft, password })}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-separator-border pt-2.5">
            <div className="flex items-center gap-1.5 text-caption-1-medium text-text-secondary">
              <RiShieldCheckLine className="size-3.5 text-status-lime-text shrink-0" aria-hidden />
              <span>{t.webrtcProtectionNote}</span>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="xs"
              leadingIcon={RiGlobalLine}
              disabled={testing}
              onClick={handleTest}
            >
              {testing ? t.testingConnection : t.testConnectionButton}
            </Button>
          </div>

          {testError && (
            <p className="text-caption-1-medium text-text-error-primary" role="alert">
              {testError}
            </p>
          )}
          {testResult && (
            <Chip
              variant="caption"
              color={testResult.reachable ? 'lime' : 'rose'}
              className="w-fit"
            >
              {testResult.reachable
                ? t.proxyReachable(testResult.latencyMs ?? 0)
                : t.proxyUnreachable}
            </Chip>
          )}
        </div>
      )}
    </div>
  )
}
