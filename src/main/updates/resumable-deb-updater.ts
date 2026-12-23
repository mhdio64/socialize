import { createHash, timingSafeEqual } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import type { UpdateProgressInfo } from '@shared/types'

export interface DebReleaseAsset {
  version: string
  filename: string
  sha512: string
  size: number
}

export interface ResumableFetchResponse {
  ok: boolean
  status: number
  headers: {
    get: (name: string) => string | null
  }
  body: ReadableStream<Uint8Array> | null
}

export type ResumableFetchLike = (
  url: string,
  init?: { headers?: Record<string, string>; signal?: AbortSignal }
) => Promise<ResumableFetchResponse>

const SAFE_DEB_FILENAME_RE = /^[a-zA-Z0-9._-]+\.deb$/
const TRANSIENT_ERROR_RE =
  /ERR_NETWORK_CHANGED|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|ERR_CONNECTION_ABORTED|ERR_TIMED_OUT|ERR_INTERNET_DISCONNECTED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|aborted|network/i

/**
 * Parses the .deb entry (filename, size, sha512) from electron-builder's
 * `latest-linux.yml` manifest without adding any YAML runtime dependency.
 */
export function parseLatestLinuxDebEntry(manifestText: string): DebReleaseAsset | null {
  const versionMatch = /^version:\s*['"]?([0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9.-]+)?)['"]?\s*$/m.exec(
    manifestText
  )
  if (!versionMatch) return null
  const version = versionMatch[1]

  const lines = manifestText.split(/\r?\n/)
  let current: { url?: string; sha512?: string; size?: number } | null = null
  const entries: Array<{ url?: string; sha512?: string; size?: number }> = []

  for (const line of lines) {
    const urlMatch = /^\s*-\s*url:\s*['"]?([^'"\s]+)['"]?\s*$/.exec(line)
    if (urlMatch) {
      if (current) entries.push(current)
      current = { url: urlMatch[1] }
      continue
    }
    if (!current) continue
    const shaMatch = /^\s+sha512:\s*['"]?([A-Za-z0-9+/=]+)['"]?\s*$/.exec(line)
    if (shaMatch) {
      current.sha512 = shaMatch[1]
      continue
    }
    const sizeMatch = /^\s+size:\s*(\d+)\s*$/.exec(line)
    if (sizeMatch) {
      current.size = Number.parseInt(sizeMatch[1], 10)
      continue
    }
    if (/^\S/.test(line)) {
      entries.push(current)
      current = null
    }
  }
  if (current) entries.push(current)

  const deb = entries.find(
    (item) =>
      typeof item.url === 'string' &&
      SAFE_DEB_FILENAME_RE.test(item.url) &&
      basename(item.url) === item.url &&
      typeof item.sha512 === 'string' &&
      item.sha512.length > 0 &&
      typeof item.size === 'number' &&
      Number.isSafeInteger(item.size) &&
      item.size > 0
  )

  if (!deb || !deb.url || !deb.sha512 || !deb.size) return null
  return {
    version,
    filename: deb.url,
    sha512: deb.sha512,
    size: deb.size
  }
}

export async function verifyFileSha512(filePath: string, expectedBase64: string): Promise<boolean> {
  const hash = createHash('sha512')
  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', () => resolve())
    stream.on('error', reject)
  })
  const actual = hash.digest()
  const expected = Buffer.from(expectedBase64, 'base64')
  if (actual.length !== expected.length) return false
  return timingSafeEqual(actual, expected)
}

async function getExistingFileSize(filePath: string): Promise<number> {
  try {
    const info = await stat(filePath)
    return info.isFile() ? info.size : 0
  } catch {
    return 0
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export interface DownloadDebResumableOptions {
  asset: DebReleaseAsset
  downloadUrl: string
  cacheDir: string
  fetchFn: ResumableFetchLike
  onProgress: (progress: UpdateProgressInfo) => void
  maxRetries?: number
  retryDelayMs?: number
}

/**
 * Downloads a Linux .deb update using HTTP Range resume into a `.part` file so
 * transient network drops (e.g. VPN rotation / ERR_NETWORK_CHANGED) continue
 * from the exact last received byte instead of restarting at 0%.
 * Strictly verifies the SHA-512 digest before promoting `.part` to `.deb`.
 */
export async function downloadDebResumable(
  options: DownloadDebResumableOptions
): Promise<string> {
  const maxRetries = options.maxRetries ?? 8
  const retryDelayMs = options.retryDelayMs ?? 1500

  await mkdir(options.cacheDir, { recursive: true, mode: 0o700 })
  const finalPath = join(options.cacheDir, options.asset.filename)
  const partPath = `${finalPath}.part`

  // Reuse an already-downloaded verified installer if present.
  if ((await getExistingFileSize(finalPath)) === options.asset.size) {
    if (await verifyFileSha512(finalPath, options.asset.sha512)) {
      options.onProgress({
        percent: 100,
        transferred: options.asset.size,
        total: options.asset.size
      })
      return finalPath
    }
    await rm(finalPath, { force: true })
  }

  let lastError: Error | null = null

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    let existingBytes = await getExistingFileSize(partPath)
    if (existingBytes > options.asset.size) {
      await rm(partPath, { force: true })
      existingBytes = 0
    }

    if (existingBytes === options.asset.size) {
      if (await verifyFileSha512(partPath, options.asset.sha512)) {
        await rename(partPath, finalPath)
        options.onProgress({
          percent: 100,
          transferred: options.asset.size,
          total: options.asset.size
        })
        return finalPath
      }
      await rm(partPath, { force: true })
      existingBytes = 0
    }

    if (existingBytes > 0) {
      options.onProgress({
        percent: Math.min(99, (existingBytes / options.asset.size) * 100),
        transferred: existingBytes,
        total: options.asset.size
      })
    }

    try {
      const headers: Record<string, string> = {
        'User-Agent': 'Socialize-Updater'
      }
      if (existingBytes > 0) {
        headers['Range'] = `bytes=${existingBytes}-`
      }

      const response = await options.fetchFn(options.downloadUrl, { headers })

      // 416 means local `.part` already meets/exceeds remote resource size.
      if (response.status === 416) {
        if (await verifyFileSha512(partPath, options.asset.sha512)) {
          await rename(partPath, finalPath)
          options.onProgress({
            percent: 100,
            transferred: options.asset.size,
            total: options.asset.size
          })
          return finalPath
        }
        await rm(partPath, { force: true })
        continue
      }

      if (!response.ok || !response.body) {
        throw new Error(`Update download failed (HTTP ${response.status})`)
      }

      const isResume = response.status === 206 && existingBytes > 0
      let transferred = isResume ? existingBytes : 0
      if (!isResume && existingBytes > 0) {
        await rm(partPath, { force: true })
      }

      const writer = createWriteStream(partPath, {
        flags: isResume ? 'a' : 'w',
        mode: 0o600
      })

      const reader = response.body.getReader()
      const startedAt = Date.now()
      const startBytes = transferred
      let lastEmitAt = 0

      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          if (!value || value.byteLength === 0) continue

          await new Promise<void>((resolve, reject) => {
            writer.write(value, (err) => (err ? reject(err) : resolve()))
          })

          transferred += value.byteLength
          const now = Date.now()
          if (now - lastEmitAt >= 120 || transferred >= options.asset.size) {
            lastEmitAt = now
            const elapsedSec = Math.max(0.25, (now - startedAt) / 1000)
            const bytesPerSecond = Math.round((transferred - startBytes) / elapsedSec)
            options.onProgress({
              percent: Math.min(99, (transferred / options.asset.size) * 100),
              transferred,
              total: options.asset.size,
              bytesPerSecond
            })
          }
        }
      } finally {
        await new Promise<void>((resolve) => writer.end(() => resolve()))
      }

      if (transferred !== options.asset.size) {
        throw new Error('net::ERR_CONNECTION_CLOSED')
      }

      const validHash = await verifyFileSha512(partPath, options.asset.sha512)
      if (!validHash) {
        await rm(partPath, { force: true })
        throw new Error('Downloaded update failed SHA-512 integrity verification')
      }

      await rename(partPath, finalPath)
      options.onProgress({
        percent: 100,
        transferred: options.asset.size,
        total: options.asset.size
      })
      return finalPath
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Failed to download update')
      // Keep the `.part` file intact on transient drops so the next attempt
      // resumes from the last received byte instead of restarting at 0%.
      if (attempt < maxRetries && TRANSIENT_ERROR_RE.test(lastError.message)) {
        await wait(Math.min(8_000, retryDelayMs * (attempt + 1)))
        continue
      }
      throw lastError
    }
  }

  throw lastError ?? new Error('Failed to download update')
}

/**
 * Installs a verified local `.deb` via `pkexec dpkg -i` using argv array
 * (no shell interpolation) so special path characters cannot inject commands.
 */
export function installDebWithPkexec(debPath: string): void {
  const args =
    typeof process.getuid === 'function' && process.getuid() === 0
      ? ['dpkg', '-i', debPath]
      : ['pkexec', 'dpkg', '-i', debPath]

  const result = spawnSync(args[0], args.slice(1), { stdio: 'inherit' })
  if (result.error) {
    throw result.error
  }
  if (result.status !== 0) {
    throw new Error(`Package installation exited with code ${result.status ?? 'unknown'}`)
  }
}
