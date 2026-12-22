import type { UpdateCheckResult } from '@shared/types'

export type FetchLike = (url: string, init?: { headers?: Record<string, string> }) => Promise<{
  ok: boolean
  status: number
  json: () => Promise<unknown>
}>

function normalizeVersion(version: string): string {
  return version.trim().replace(/^v/i, '')
}

/**
 * Compares two numeric semver strings (x.y.z), returning -1 if a < b, 0 if equal,
 * and 1 if a > b.
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const partsA = normalizeVersion(a).split('.').map((n) => Number.parseInt(n, 10) || 0)
  const partsB = normalizeVersion(b).split('.').map((n) => Number.parseInt(n, 10) || 0)
  const maxLen = Math.max(partsA.length, partsB.length, 3)

  for (let i = 0; i < maxLen; i += 1) {
    const valA = partsA[i] ?? 0
    const valB = partsB[i] ?? 0
    if (valA < valB) return -1
    if (valA > valB) return 1
  }
  return 0
}

/**
 * Manual-only update check against GitHub Releases. Never runs automatically
 * in the background and sends no telemetry or identifying user data.
 */
export async function checkGitHubReleases(options: {
  currentVersion: string
  repo?: string
  fetchFn?: FetchLike
}): Promise<UpdateCheckResult> {
  const repo = options.repo ?? 'mhdio64/socialize'
  const fetchFn = options.fetchFn ?? fetch
  const endpoint = `https://api.github.com/repos/${repo}/releases/latest`

  try {
    const response = await fetchFn(endpoint, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Socialize-Update-Check'
      }
    })

    if (!response.ok) {
      return {
        currentVersion: options.currentVersion,
        updateAvailable: false,
        error:
          response.status === 404
            ? 'No published release found yet.'
            : `Release check failed (${response.status})`
      }
    }

    const data = (await response.json()) as { tag_name?: unknown; html_url?: unknown }
    const latestVersion =
      typeof data.tag_name === 'string' ? normalizeVersion(data.tag_name) : options.currentVersion
    const releaseUrl =
      typeof data.html_url === 'string' && data.html_url.startsWith('https://github.com/')
        ? data.html_url
        : `https://github.com/${repo}/releases`

    return {
      currentVersion: options.currentVersion,
      latestVersion,
      updateAvailable: compareSemver(options.currentVersion, latestVersion) < 0,
      releaseUrl
    }
  } catch (error) {
    return {
      currentVersion: options.currentVersion,
      updateAvailable: false,
      error: error instanceof Error ? error.message : 'Network error while checking updates'
    }
  }
}
