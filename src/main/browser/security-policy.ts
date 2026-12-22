import { basename, join } from 'node:path'
import type { PermissionDecision, PermissionKind } from '@shared/types'

export type NavigationAction = 'same-session-popup' | 'external-browser' | 'block'

const ALLOWLISTED_AUTH_HOSTS = new Set([
  'accounts.google.com',
  'oauth2.googleapis.com',
  'appleid.apple.com',
  'login.microsoftonline.com',
  'login.live.com',
  'github.com',
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'www.instagram.com',
  'instagram.com',
  'x.com',
  'twitter.com',
  'api.twitter.com',
  'www.reddit.com',
  'reddit.com',
  'old.reddit.com'
])

function parseHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function isSameSiteOrSubdomain(targetHost: string, baseHost: string): boolean {
  const a = targetHost.toLowerCase()
  const b = baseHost.toLowerCase()
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`)
}

/**
 * Classifies popup and navigation targets so auth/OAuth stays inside the exact
 * Account Profile Session & Network Route, external links open in the OS
 * browser, and non-HTTP(S) schemes (file://, javascript:, data:) are blocked.
 */
export function classifyNavigationTarget(targetUrl: string, parentUrl: string): NavigationAction {
  const target = parseHttpUrl(targetUrl)
  if (!target) return 'block'

  const parent = parseHttpUrl(parentUrl)
  if (parent && isSameSiteOrSubdomain(target.hostname, parent.hostname)) {
    return 'same-session-popup'
  }

  const host = target.hostname.toLowerCase()
  if (ALLOWLISTED_AUTH_HOSTS.has(host)) {
    return 'same-session-popup'
  }

  return 'external-browser'
}

export function mapElectronPermission(
  permission: string,
  mediaTypes?: string[]
): PermissionKind | 'clipboard-read' | 'other' {
  if (permission === 'geolocation') return 'geolocation'
  if (permission === 'display-capture') return 'screen'
  if (permission === 'clipboard-read') return 'clipboard-read'
  if (permission === 'media') {
    if (mediaTypes?.includes('video') && !mediaTypes.includes('audio')) return 'camera'
    if (mediaTypes?.includes('audio') && !mediaTypes.includes('video')) return 'microphone'
    return 'camera'
  }
  return 'other'
}

export type PermissionResolution = 'allow' | 'deny' | 'prompt'

export function evaluatePermissionRequest(options: {
  permission: string
  mediaTypes?: string[]
  hasUserGesture: boolean
  savedPermissions?: Partial<Record<PermissionKind, PermissionDecision>>
}): PermissionResolution {
  const mapped = mapElectronPermission(options.permission, options.mediaTypes)

  // Block silent clipboard reads from embedded web pages without user interaction.
  if (mapped === 'clipboard-read') {
    return options.hasUserGesture ? 'prompt' : 'deny'
  }

  if (mapped === 'other') {
    return 'deny'
  }

  // Electron media requests asking for both video & audio require both consents if stored.
  if (
    options.permission === 'media' &&
    options.mediaTypes?.includes('video') &&
    options.mediaTypes?.includes('audio')
  ) {
    const cam = options.savedPermissions?.camera
    const mic = options.savedPermissions?.microphone
    if (cam === 'deny' || mic === 'deny') return 'deny'
    if (cam === 'allow' && mic === 'allow') return 'allow'
    return 'prompt'
  }

  const saved = options.savedPermissions?.[mapped]
  if (saved === 'allow' || saved === 'deny') return saved
  return 'prompt'
}

export function buildDownloadSavePath(downloadsDir: string, suggestedFilename: string): string {
  const normalized = suggestedFilename.replace(/\\/g, '/')
  const base = basename(normalized).replace(/[\x00-\x1f]/g, '').trim()
  const safeName = !base || base === '.' || base === '..' ? 'download' : base
  return join(downloadsDir, safeName)
}
