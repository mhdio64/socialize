import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  downloadDebResumable,
  parseLatestLinuxDebEntry,
  type ResumableFetchResponse
} from '../../src/main/updates/resumable-deb-updater'

function makeChunkStream(
  chunks: Uint8Array[],
  failAfterChunks?: number
): ReadableStream<Uint8Array> {
  let index = 0
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (failAfterChunks !== undefined && index >= failAfterChunks) {
        controller.error(new Error('net::ERR_NETWORK_CHANGED'))
        return
      }
      if (index >= chunks.length) {
        controller.close()
        return
      }
      controller.enqueue(chunks[index])
      index += 1
    }
  })
}

function mockResponse(status: number, body: ReadableStream<Uint8Array> | null): ResumableFetchResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    body
  }
}

describe('Resumable Linux .deb updater', () => {
  it('parses latest-linux.yml .deb metadata and rejects unsafe filenames', () => {
    const valid = [
      'version: 0.1.8',
      'files:',
      '  - url: Socialize-0.1.8.AppImage',
      '    sha512: AAA=',
      '    size: 1200',
      '  - url: socialize_0.1.8_amd64.deb',
      '    sha512: BBB=',
      '    size: 980',
      "releaseDate: '2026-12-23T00:00:00.000Z'"
    ].join('\n')

    expect(parseLatestLinuxDebEntry(valid)).toEqual({
      version: '0.1.8',
      filename: 'socialize_0.1.8_amd64.deb',
      sha512: 'BBB=',
      size: 980
    })

    const traversal = valid.replace('socialize_0.1.8_amd64.deb', '../evil.deb')
    expect(parseLatestLinuxDebEntry(traversal)).toBeNull()
  })

  it('resumes from the exact last received byte after net::ERR_NETWORK_CHANGED and verifies SHA-512', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'socialize-resumable-'))
    try {
      const payload = Buffer.from('0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ')
      const sha512 = createHash('sha512').update(payload).digest('base64')
      const rangeHeaders: Array<string | undefined> = []
      const percents: number[] = []
      let callCount = 0

      const filePath = await downloadDebResumable({
        asset: {
          version: '0.1.8',
          filename: 'socialize_0.1.8_amd64.deb',
          sha512,
          size: payload.length
        },
        downloadUrl: 'https://github.com/mhdio64/socialize/releases/download/v0.1.8/socialize_0.1.8_amd64.deb',
        cacheDir: dir,
        retryDelayMs: 0,
        maxRetries: 4,
        onProgress: (p) => percents.push(p.percent),
        fetchFn: async (_url, init) => {
          callCount += 1
          const range = init?.headers?.Range
          rangeHeaders.push(range)
          if (callCount === 1) {
            // Send first 20 bytes, then drop with ERR_NETWORK_CHANGED.
            return mockResponse(200, makeChunkStream([payload.subarray(0, 20)], 1))
          }
          const match = /^bytes=(\d+)-$/.exec(range ?? '')
          const offset = match ? Number(match[1]) : 0
          return mockResponse(206, makeChunkStream([payload.subarray(offset)]))
        }
      })

      expect(callCount).toBe(2)
      expect(rangeHeaders).toEqual([undefined, 'bytes=20-'])
      expect(await readFile(filePath)).toEqual(payload)
      expect(percents[percents.length - 1]).toBe(100)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('deletes the .part file and fails closed on SHA-512 mismatch', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'socialize-badhash-'))
    try {
      const payload = Buffer.from('corrupted-binary-payload')
      await expect(
        downloadDebResumable({
          asset: {
            version: '0.1.8',
            filename: 'socialize_0.1.8_amd64.deb',
            sha512: Buffer.alloc(64, 0xaa).toString('base64'),
            size: payload.length
          },
          downloadUrl: 'https://example.com/socialize_0.1.8_amd64.deb',
          cacheDir: dir,
          retryDelayMs: 0,
          maxRetries: 0,
          onProgress: () => undefined,
          fetchFn: async () => mockResponse(200, makeChunkStream([payload]))
        })
      ).rejects.toThrow('SHA-512')

      await expect(stat(join(dir, 'socialize_0.1.8_amd64.deb.part'))).rejects.toThrow()
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
