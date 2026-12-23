import { lstat, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, normalize, relative, sep } from 'node:path'
import {
  type EncryptedBlob,
  decryptAesGcm,
  encryptAesGcm
} from './crypto'

const ARCHIVE_MAGIC = 'SOZARCH1\n'

const EXCLUDED_DIR_NAMES = new Set([
  'cache',
  'code cache',
  'gpucache',
  'dawncache',
  'dawnwebgpucache',
  'dawngraphitecache',
  'shadercache',
  'grshadercache',
  'blob_storage',
  'crashpad',
  'cachestorage',
  'scriptcache'
])

const EXCLUDED_FILE_NAMES = new Set(['lock', 'log', 'log.old', 'singletonlock'])

interface ArchiveEntry {
  path: string
  data: string
}

interface ArchiveManifest {
  version: 1
  entries: ArchiveEntry[]
}

/** Returns true when a session-relative path is disposable cache or lock metadata. */
export function isExcludedSessionPath(relPosixPath: string): boolean {
  const segments = relPosixPath.split('/').filter(Boolean)
  if (segments.length === 0) return true

  for (let i = 0; i < segments.length; i += 1) {
    const lower = segments[i].toLowerCase()
    if (i < segments.length - 1) {
      if (EXCLUDED_DIR_NAMES.has(lower)) return true
    } else {
      if (EXCLUDED_DIR_NAMES.has(lower) || EXCLUDED_FILE_NAMES.has(lower)) return true
    }
  }
  return false
}

function toPosixPath(pathValue: string): string {
  return pathValue.split(sep).join('/')
}

function isSafeRelativePath(relPath: string): boolean {
  if (!relPath || isAbsolute(relPath)) return false
  const normalized = normalize(relPath).split(sep).join('/')
  if (normalized.startsWith('../') || normalized === '..' || normalized.startsWith('/')) {
    return false
  }
  return true
}

/**
 * Recursively packs persistent Chromium session files into a versioned buffer,
 * skipping symlinks, lock files, and disposable HTTP/GPU/script caches.
 */
export async function packSessionDirectory(rootDir: string): Promise<Buffer> {
  const entries: ArchiveEntry[] = []

  async function walk(currentDir: string): Promise<void> {
    let dirEntries
    try {
      dirEntries = await readdir(currentDir, { withFileTypes: true })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
      throw error
    }

    for (const item of dirEntries) {
      const absPath = join(currentDir, item.name)
      const relPath = toPosixPath(relative(rootDir, absPath))
      if (isExcludedSessionPath(relPath)) continue

      let info
      try {
        info = await lstat(absPath)
      } catch (error) {
        // Chromium may rotate or delete transient journal/temp files mid-walk.
        const code = (error as NodeJS.ErrnoException).code
        if (code === 'ENOENT' || code === 'ENOTDIR') continue
        throw error
      }
      if (info.isSymbolicLink()) continue

      if (info.isDirectory()) {
        await walk(absPath)
      } else if (info.isFile()) {
        try {
          const content = await readFile(absPath)
          entries.push({
            path: relPath,
            data: content.toString('base64')
          })
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code
          if (code === 'ENOENT' || code === 'ENOTDIR') continue
          throw error
        }
      }
    }
  }

  await walk(rootDir)
  entries.sort((a, b) => a.path.localeCompare(b.path))

  const manifest: ArchiveManifest = { version: 1, entries }
  return Buffer.from(`${ARCHIVE_MAGIC}${JSON.stringify(manifest)}`, 'utf8')
}

/**
 * Unpacks a validated session archive buffer into targetDir with restrictive
 * directory (0700) and file (0600) permissions, rejecting path traversal.
 */
export async function unpackSessionDirectory(archive: Buffer, targetDir: string): Promise<void> {
  const text = archive.toString('utf8')
  if (!text.startsWith(ARCHIVE_MAGIC)) {
    throw new Error('Invalid session archive header')
  }

  const parsed: unknown = JSON.parse(text.slice(ARCHIVE_MAGIC.length))
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as Partial<ArchiveManifest>).version !== 1 ||
    !Array.isArray((parsed as Partial<ArchiveManifest>).entries)
  ) {
    throw new Error('Invalid session archive manifest')
  }

  await mkdir(targetDir, { recursive: true, mode: 0o700 })

  for (const entry of (parsed as ArchiveManifest).entries) {
    if (
      !entry ||
      typeof entry.path !== 'string' ||
      typeof entry.data !== 'string' ||
      !isSafeRelativePath(entry.path) ||
      isExcludedSessionPath(entry.path)
    ) {
      throw new Error('Unsafe entry in session archive')
    }

    const destination = join(targetDir, entry.path)
    await mkdir(dirname(destination), { recursive: true, mode: 0o700 })
    await writeFile(destination, Buffer.from(entry.data, 'base64'), { mode: 0o600 })
  }
}

function sessionAad(profileId: string): Buffer {
  return Buffer.from(`socialize:session:v1:${profileId}`, 'utf8')
}

export function encryptSessionArchive(archive: Buffer, dek: Buffer, profileId: string): EncryptedBlob {
  return encryptAesGcm(archive, dek, sessionAad(profileId))
}

export function decryptSessionArchive(blob: EncryptedBlob, dek: Buffer, profileId: string): Buffer {
  return decryptAesGcm(blob, dek, sessionAad(profileId))
}
