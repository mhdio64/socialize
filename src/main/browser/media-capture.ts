import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'
import type { CapturedMediaItem, CapturedMediaKind } from '@shared/types'

export const MAX_CAPTURED_MEDIA_PER_PROFILE = 40
export const MIN_IMAGE_BYTES = 20 * 1024
export const MIN_AV_BYTES = 50 * 1024
export const MAX_IMAGE_PREVIEW_BYTES = 4 * 1024 * 1024
export const MAX_MEDIA_PREVIEW_BYTES = 20 * 1024 * 1024
export const MAX_PREVIEW_CACHE_BYTES_PER_PROFILE = 24 * 1024 * 1024
const MAX_STORED_URL_LENGTH = 512

const PREVIEW_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif'
])

const PREVIEW_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v'
])

const PREVIEW_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
  'audio/aac'
])

export function isAllowedPreviewMime(mimeType: string, kind: CapturedMediaKind): boolean {
  const normalized = mimeType.split(';')[0].trim().toLowerCase()
  if (kind === 'image') return PREVIEW_IMAGE_MIMES.has(normalized)
  if (kind === 'video') return PREVIEW_VIDEO_MIMES.has(normalized)
  return PREVIEW_AUDIO_MIMES.has(normalized)
}

export function sanitizeSourceUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined
    parsed.hash = ''
    const cleaned = parsed.toString()
    return cleaned.length > MAX_STORED_URL_LENGTH ? cleaned.slice(0, MAX_STORED_URL_LENGTH) : cleaned
  } catch {
    return undefined
  }
}

export async function readResponseBytesWithLimit(
  body: ReadableStream<Uint8Array>,
  maxBytes: number
): Promise<Buffer | null> {
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value || value.byteLength === 0) continue
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined)
        return null
      }
      chunks.push(value)
    }
  } catch {
    return null
  }
  return Buffer.concat(chunks, total)
}

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'video/x-m4v': '.m4v',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/webm': '.webm',
  'audio/aac': '.aac'
}

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|avif)$/i
const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v)$/i
const AUDIO_EXT_RE = /\.(mp3|m4a|ogg|wav|aac)$/i

function normalizeHeaderLookup(
  headers: Record<string, string[]> | undefined,
  targetName: string
): string | undefined {
  if (!headers) return undefined
  const lower = targetName.toLowerCase()
  for (const [key, values] of Object.entries(headers)) {
    if (key.toLowerCase() === lower && Array.isArray(values) && values.length > 0) {
      return values[0]
    }
  }
  return undefined
}

export function extractContentLengthFromHeaders(
  headers: Record<string, string[]> | undefined
): number {
  const contentRange = normalizeHeaderLookup(headers, 'content-range')
  if (contentRange) {
    const totalMatch = /\/\s*(\d+)\s*$/.exec(contentRange)
    if (totalMatch) {
      const parsed = Number.parseInt(totalMatch[1], 10)
      if (Number.isSafeInteger(parsed) && parsed > 0) return parsed
    }
  }
  const contentLength = normalizeHeaderLookup(headers, 'content-length')
  if (contentLength) {
    const parsed = Number.parseInt(contentLength, 10)
    if (Number.isSafeInteger(parsed) && parsed > 0) return parsed
  }
  return 0
}

export function extractMimeTypeFromHeaders(
  headers: Record<string, string[]> | undefined
): string {
  const raw = normalizeHeaderLookup(headers, 'content-type')
  if (!raw) return ''
  return raw.split(';')[0].trim().toLowerCase()
}

export function deriveSafeMediaFilename(
  rawUrl: string,
  mimeType: string,
  kind: CapturedMediaKind
): string {
  const extFromMime = MIME_EXTENSIONS[mimeType] ?? ''
  let candidate = ''
  try {
    const parsed = new URL(rawUrl)
    candidate = basename(parsed.pathname).replace(/[\x00-\x1f<>:"/\\|?*]/g, '').trim()
  } catch {
    candidate = ''
  }

  if (!candidate || candidate === '.' || candidate === '..' || candidate.length > 100) {
    const fallbackExt =
      extFromMime || (kind === 'video' ? '.mp4' : kind === 'audio' ? '.mp3' : '.jpg')
    return `socialize-${kind}${fallbackExt}`
  }

  const hasKnownExt = /\.[a-z0-9]{2,5}$/i.test(candidate)
  if (!hasKnownExt && extFromMime) {
    return `${candidate}${extFromMime}`
  }
  return candidate
}

export function classifyCapturedMedia(input: {
  url: string
  mimeType: string
  contentLength: number
}): { kind: CapturedMediaKind; mimeType: string; filename: string } | null {
  let parsed: URL
  try {
    parsed = new URL(input.url)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null
  }

  const mime = input.mimeType.split(';')[0].trim().toLowerCase()
  const pathname = parsed.pathname.toLowerCase()

  // Ignore SVG, HLS manifests, DASH manifests, and generic streams.
  if (
    mime === 'image/svg+xml' ||
    mime.includes('mpegurl') ||
    mime.includes('dash+xml') ||
    pathname.endsWith('.svg') ||
    pathname.endsWith('.m3u8') ||
    pathname.endsWith('.mpd')
  ) {
    return null
  }

  let kind: CapturedMediaKind | null = null
  if (mime.startsWith('video/') || (!mime && VIDEO_EXT_RE.test(pathname))) {
    kind = 'video'
  } else if (mime.startsWith('audio/') || (!mime && AUDIO_EXT_RE.test(pathname))) {
    kind = 'audio'
  } else if (mime.startsWith('image/') || (!mime && IMAGE_EXT_RE.test(pathname))) {
    kind = 'image'
  }

  if (!kind) return null

  // Enforce minimum byte thresholds to exclude tiny avatars and tracking pixels.
  if (kind === 'image' && input.contentLength < MIN_IMAGE_BYTES) return null
  if ((kind === 'video' || kind === 'audio') && input.contentLength < MIN_AV_BYTES) return null

  return {
    kind,
    mimeType: mime || (kind === 'video' ? 'video/mp4' : kind === 'audio' ? 'audio/mpeg' : 'image/jpeg'),
    filename: deriveSafeMediaFilename(input.url, mime, kind)
  }
}

/**
 * RAM-only per-Account-Profile store of passively observed media URLs.
 * Never persists anything to disk and is wiped on profile suspend/delete or Strict Lock.
 */
interface CachedPreviewEntry {
  dataUrl: string
  byteSize: number
}

export class ProfileMediaCaptureStore {
  private readonly itemsByProfile = new Map<string, CapturedMediaItem[]>()
  private readonly previewsByProfile = new Map<string, Map<string, CachedPreviewEntry>>()
  private readonly maxItems: number

  constructor(maxItems = MAX_CAPTURED_MEDIA_PER_PROFILE) {
    this.maxItems = maxItems
  }

  record(
    profileId: string,
    input: {
      url: string
      headers?: Record<string, string[]>
      now?: number
      pageUrl?: string
      referrer?: string
    }
  ): boolean {
    const mimeType = extractMimeTypeFromHeaders(input.headers)
    const contentLength = extractContentLengthFromHeaders(input.headers)
    const classified = classifyCapturedMedia({
      url: input.url,
      mimeType,
      contentLength
    })
    if (!classified) return false

    const safePageUrl = sanitizeSourceUrl(input.pageUrl)
    const safeReferrer = sanitizeSourceUrl(input.referrer)
    const list = this.itemsByProfile.get(profileId) ?? []
    const existingIndex = list.findIndex((item) => item.url === input.url)
    if (existingIndex !== -1) {
      const existing = list[existingIndex]
      const updatedPageUrl = existing.pageUrl ?? safePageUrl
      const updatedReferrer = existing.referrer ?? safeReferrer
      if (
        contentLength > existing.contentLength ||
        updatedPageUrl !== existing.pageUrl ||
        updatedReferrer !== existing.referrer
      ) {
        const updated: CapturedMediaItem = {
          ...existing,
          contentLength: Math.max(existing.contentLength, contentLength),
          capturedAt: contentLength > existing.contentLength ? (input.now ?? Date.now()) : existing.capturedAt,
          ...(updatedPageUrl ? { pageUrl: updatedPageUrl } : {}),
          ...(updatedReferrer ? { referrer: updatedReferrer } : {})
        }
        list.splice(existingIndex, 1)
        list.unshift(updated)
        this.itemsByProfile.set(profileId, list)
        return true
      }
      return false
    }

    const nextItem: CapturedMediaItem = {
      id: randomUUID(),
      url: input.url,
      kind: classified.kind,
      mimeType: classified.mimeType,
      contentLength,
      filename: classified.filename,
      capturedAt: input.now ?? Date.now(),
      ...(safePageUrl ? { pageUrl: safePageUrl } : {}),
      ...(safeReferrer ? { referrer: safeReferrer } : {})
    }
    list.unshift(nextItem)
    if (list.length > this.maxItems) {
      const evicted = list.splice(this.maxItems)
      const cache = this.previewsByProfile.get(profileId)
      if (cache) {
        for (const item of evicted) {
          cache.delete(item.id)
        }
      }
    }
    this.itemsByProfile.set(profileId, list)
    return true
  }

  getPreview(profileId: string, mediaId: string): string | undefined {
    return this.previewsByProfile.get(profileId)?.get(mediaId)?.dataUrl
  }

  setPreview(profileId: string, mediaId: string, dataUrl: string, byteSize: number): void {
    if (byteSize > MAX_PREVIEW_CACHE_BYTES_PER_PROFILE) return
    let cache = this.previewsByProfile.get(profileId)
    if (!cache) {
      cache = new Map()
      this.previewsByProfile.set(profileId, cache)
    }
    cache.delete(mediaId)
    cache.set(mediaId, { dataUrl, byteSize })

    let totalBytes = 0
    for (const entry of cache.values()) {
      totalBytes += entry.byteSize
    }
    for (const [key, entry] of cache.entries()) {
      if (totalBytes <= MAX_PREVIEW_CACHE_BYTES_PER_PROFILE) break
      cache.delete(key)
      totalBytes -= entry.byteSize
    }
  }

  list(profileId: string): CapturedMediaItem[] {
    return [...(this.itemsByProfile.get(profileId) ?? [])]
  }

  count(profileId: string): number {
    return this.itemsByProfile.get(profileId)?.length ?? 0
  }

  find(profileId: string, mediaId: string): CapturedMediaItem | undefined {
    return this.itemsByProfile.get(profileId)?.find((item) => item.id === mediaId)
  }

  clearProfile(profileId: string): void {
    this.itemsByProfile.delete(profileId)
    this.previewsByProfile.delete(profileId)
  }

  clearAll(): void {
    this.itemsByProfile.clear()
    this.previewsByProfile.clear()
  }
}
