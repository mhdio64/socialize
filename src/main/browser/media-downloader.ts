import { createWriteStream } from 'node:fs'
import { rename, rm, stat } from 'node:fs/promises'
import type { ResumableFetchLike } from '../updates/resumable-deb-updater'

const TRANSIENT_MEDIA_ERROR_RE =
  /ERR_NETWORK_CHANGED|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|ERR_CONNECTION_ABORTED|ERR_TIMED_OUT|ERR_INTERNET_DISCONNECTED|ECONNRESET|ETIMEDOUT|fetch failed|aborted|network/i

async function getFileSize(filePath: string): Promise<number> {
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

/**
 * Downloads a user-selected media URL through the Account Profile's exact
 * Chromium Session (same cookies, User-Agent, and Network Route) using HTTP
 * Range resume into a `.part` file so transient drops do not restart from 0%.
 */
export async function downloadMediaWithResume(options: {
  url: string
  destinationPath: string
  fetchFn: ResumableFetchLike
  expectedSize?: number
  maxRetries?: number
  retryDelayMs?: number
}): Promise<void> {
  const maxRetries = options.maxRetries ?? 4
  const retryDelayMs = options.retryDelayMs ?? 1200
  const partPath = `${options.destinationPath}.part`

  let lastError: Error | null = null

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    let existingBytes = await getFileSize(partPath)
    if (options.expectedSize && existingBytes > options.expectedSize) {
      await rm(partPath, { force: true })
      existingBytes = 0
    }

    try {
      const headers: Record<string, string> = {}
      if (existingBytes > 0) {
        headers['Range'] = `bytes=${existingBytes}-`
      }

      const response = await options.fetchFn(options.url, { headers })
      if (
        response.status === 416 &&
        existingBytes > 0 &&
        (!options.expectedSize || existingBytes === options.expectedSize)
      ) {
        await rename(partPath, options.destinationPath)
        return
      }
      if (!response.ok || !response.body) {
        throw new Error(`Media download failed (HTTP ${response.status})`)
      }

      const isResume = response.status === 206 && existingBytes > 0
      if (!isResume && existingBytes > 0) {
        await rm(partPath, { force: true })
      }

      const writer = createWriteStream(partPath, {
        flags: isResume ? 'a' : 'w',
        mode: 0o600
      })

      const reader = response.body.getReader()
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          if (!value || value.byteLength === 0) continue
          await new Promise<void>((resolve, reject) => {
            writer.write(value, (err) => (err ? reject(err) : resolve()))
          })
        }
      } finally {
        await new Promise<void>((resolve) => writer.end(() => resolve()))
      }

      await rename(partPath, options.destinationPath)
      return
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Media download failed')
      if (attempt < maxRetries && TRANSIENT_MEDIA_ERROR_RE.test(lastError.message)) {
        await wait(retryDelayMs * (attempt + 1))
        continue
      }
      await rm(partPath, { force: true })
      throw lastError
    }
  }

  await rm(partPath, { force: true })
  throw lastError ?? new Error('Media download failed')
}
