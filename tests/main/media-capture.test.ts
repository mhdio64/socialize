import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  MAX_PREVIEW_CACHE_BYTES_PER_PROFILE,
  ProfileMediaCaptureStore,
  classifyCapturedMedia,
  extractContentLengthFromHeaders,
  isAllowedPreviewMime,
  readResponseBytesWithLimit,
  sanitizeSourceUrl
} from '../../src/main/browser/media-capture'
import { downloadMediaWithResume } from '../../src/main/browser/media-downloader'

describe('Passive Media Capture', () => {
  it('filters out tiny avatars, SVGs, manifests, and non-HTTP schemes while capturing real media', () => {
    expect(
      classifyCapturedMedia({
        url: 'https://cdn.example.com/avatar.jpg',
        mimeType: 'image/jpeg',
        contentLength: 4096
      })
    ).toBeNull()

    expect(
      classifyCapturedMedia({
        url: 'https://cdn.example.com/icon.svg',
        mimeType: 'image/svg+xml',
        contentLength: 50000
      })
    ).toBeNull()

    expect(
      classifyCapturedMedia({
        url: 'https://cdn.example.com/playlist.m3u8',
        mimeType: 'application/vnd.apple.mpegurl',
        contentLength: 100000
      })
    ).toBeNull()

    expect(
      classifyCapturedMedia({
        url: 'blob:https://www.instagram.com/1234',
        mimeType: 'video/mp4',
        contentLength: 500000
      })
    ).toBeNull()

    expect(
      classifyCapturedMedia({
        url: 'https://scontent.example.com/reel_42.mp4?sig=abc',
        mimeType: 'video/mp4',
        contentLength: 2_500_000
      })
    ).toEqual({
      kind: 'video',
      mimeType: 'video/mp4',
      filename: 'reel_42.mp4'
    })

    expect(
      extractContentLengthFromHeaders({
        'Content-Range': ['bytes 0-1023/9876543']
      })
    ).toBe(9876543)
  })

  it('deduplicates, caps items per profile, and clears on suspend/lock', () => {
    const store = new ProfileMediaCaptureStore(2)
    expect(
      store.record('ig', {
        url: 'https://cdn.example.com/a.mp4',
        headers: { 'content-type': ['video/mp4'], 'content-length': ['100000'] }
      })
    ).toBe(true)
    expect(
      store.record('ig', {
        url: 'https://cdn.example.com/a.mp4',
        headers: { 'content-type': ['video/mp4'], 'content-length': ['250000'] }
      })
    ).toBe(true)
    expect(store.list('ig')[0].contentLength).toBe(250000)

    store.record('ig', {
      url: 'https://cdn.example.com/b.jpg',
      headers: { 'content-type': ['image/jpeg'], 'content-length': ['80000'] }
    })
    store.record('ig', {
      url: 'https://cdn.example.com/c.mp3',
      headers: { 'content-type': ['audio/mpeg'], 'content-length': ['90000'] }
    })
    expect(store.count('ig')).toBe(2)

    store.clearProfile('ig')
    expect(store.count('ig')).toBe(0)

    store.record('x', {
      url: 'https://cdn.example.com/d.jpg',
      headers: { 'content-type': ['image/jpeg'], 'content-length': ['80000'] }
    })
    store.clearAll()
    expect(store.count('x')).toBe(0)
  })

  it('downloads media with HTTP Range resume after a mid-stream network error', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'socialize-media-dl-'))
    try {
      const data = Buffer.from('ABCDEFGHIJKLMNOPQRSTUVWX0123456789')
      const ranges: Array<string | undefined> = []
      let calls = 0

      await downloadMediaWithResume({
        url: 'https://cdn.example.com/clip.mp4',
        destinationPath: join(dir, 'clip.mp4'),
        expectedSize: data.length,
        retryDelayMs: 0,
        maxRetries: 3,
        fetchFn: async (_url, init) => {
          calls += 1
          const range = init?.headers?.Range
          ranges.push(range)
          if (calls === 1) {
            let sent = false
            return {
              ok: true,
              status: 200,
              headers: { get: () => null },
              body: new ReadableStream<Uint8Array>({
                pull(controller) {
                  if (!sent) {
                    sent = true
                    controller.enqueue(data.subarray(0, 12))
                  } else {
                    controller.error(new Error('net::ERR_NETWORK_CHANGED'))
                  }
                }
              })
            }
          }
          const offset = Number(/^bytes=(\d+)-$/.exec(range ?? '')?.[1] ?? 0)
          return {
            ok: true,
            status: 206,
            headers: { get: () => null },
            body: new ReadableStream<Uint8Array>({
              start(controller) {
                controller.enqueue(data.subarray(offset))
                controller.close()
              }
            })
          }
        }
      })

      expect(calls).toBe(2)
      expect(ranges).toEqual([undefined, 'bytes=12-'])
      expect(await readFile(join(dir, 'clip.mp4'))).toEqual(data)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('tracks sanitized source URLs, validates preview MIMEs, bounds stream reads, and clears RAM preview cache', async () => {
    expect(isAllowedPreviewMime('image/jpeg', 'image')).toBe(true)
    expect(isAllowedPreviewMime('image/svg+xml', 'image')).toBe(false)
    expect(isAllowedPreviewMime('video/mp4', 'image')).toBe(false)
    expect(isAllowedPreviewMime('video/mp4', 'video')).toBe(true)
    expect(isAllowedPreviewMime('audio/mpeg', 'audio')).toBe(true)

    expect(sanitizeSourceUrl('https://x.com/alice/status/123#reply')).toBe(
      'https://x.com/alice/status/123'
    )
    expect(sanitizeSourceUrl('javascript:alert(1)')).toBeUndefined()

    const store = new ProfileMediaCaptureStore()
    store.record('x', {
      url: 'https://pbs.twimg.com/media/abc.jpg',
      headers: { 'content-type': ['image/jpeg'], 'content-length': ['80000'] },
      pageUrl: 'https://x.com/alice/status/123#top',
      referrer: 'https://x.com/'
    })
    const [item] = store.list('x')
    expect(item.pageUrl).toBe('https://x.com/alice/status/123')
    expect(item.referrer).toBe('https://x.com/')

    store.setPreview('x', item.id, 'data:image/jpeg;base64,AAA=', 120)
    expect(store.getPreview('x', item.id)).toBe('data:image/jpeg;base64,AAA=')

    // Oversized single entry is ignored instead of bloating RAM cache.
    store.setPreview('x', 'huge', 'data:image/jpeg;base64,BBB=', MAX_PREVIEW_CACHE_BYTES_PER_PROFILE + 1)
    expect(store.getPreview('x', 'huge')).toBeUndefined()

    store.clearProfile('x')
    expect(store.getPreview('x', item.id)).toBeUndefined()

    // Stream byte limit aborts when response exceeds cap even without Content-Length.
    const oversizedStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(64))
        controller.enqueue(new Uint8Array(64))
        controller.close()
      }
    })
    expect(await readResponseBytesWithLimit(oversizedStream, 100)).toBeNull()

    const withinLimitStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]))
        controller.enqueue(new Uint8Array([4, 5]))
        controller.close()
      }
    })
    expect(await readResponseBytesWithLimit(withinLimitStream, 10)).toEqual(
      Buffer.from([1, 2, 3, 4, 5])
    )
  })
})
