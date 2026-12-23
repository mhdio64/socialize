import { randomUUID } from 'node:crypto'
import { access, constants, mkdir, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'

const SAFE_PROFILE_ID_RE = /^[a-zA-Z0-9_-]+$/

function resolveSafeProfileDir(runDir: string, profileId: string): string {
  if (!SAFE_PROFILE_ID_RE.test(profileId)) {
    throw new Error('Unsafe profile ID')
  }
  const resolvedRunDir = resolve(runDir)
  const resolvedTarget = resolve(resolvedRunDir, profileId)
  const rel = relative(resolvedRunDir, resolvedTarget)
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error('Profile directory escapes session root')
  }
  return resolvedTarget
}
import type { EncryptedBlob } from './crypto'
import {
  decryptSessionArchive,
  encryptSessionArchive,
  packSessionDirectory,
  unpackSessionDirectory
} from './session-archive'

export interface SessionArchiveAdapter {
  sweepOrphanedDirs: () => Promise<void>
  prepareProfileDir: (profileId: string, archive: EncryptedBlob | undefined, dek: Buffer) => Promise<string>
  snapshotProfileDir?: (profileId: string, dek: Buffer) => Promise<EncryptedBlob | null>
  archiveAndWipeProfileDir: (profileId: string, dek: Buffer) => Promise<EncryptedBlob | null>
  removeProfileDir: (profileId: string) => Promise<void>
  wipeRunDir: () => Promise<void>
  getProfileDirIfPrepared: (profileId: string) => string | undefined
}

export interface SelectTempBaseDirOptions {
  platform?: NodeJS.Platform
  env?: NodeJS.ProcessEnv
  fallbackTmpDir?: string
  canAccess?: (path: string) => Promise<boolean>
}

async function defaultCanAccess(path: string): Promise<boolean> {
  try {
    await access(path, constants.W_OK | constants.R_OK)
    return true
  } catch {
    return false
  }
}

/**
 * Prefers `$XDG_RUNTIME_DIR` (typically tmpfs) on Linux when accessible so
 * unlocked session state stays off persistent disks whenever possible.
 */
export async function selectTempBaseDir(options: SelectTempBaseDirOptions = {}): Promise<string> {
  const platform = options.platform ?? process.platform
  const env = options.env ?? process.env
  const fallbackTmpDir = options.fallbackTmpDir ?? tmpdir()
  const canAccess = options.canAccess ?? defaultCanAccess

  if (platform === 'linux' && env['XDG_RUNTIME_DIR']) {
    const xdgDir = env['XDG_RUNTIME_DIR']
    if (await canAccess(xdgDir)) {
      return join(xdgDir, 'socialize-sessions')
    }
  }

  return join(fallbackTmpDir, 'socialize-sessions')
}

export class TempSessionStore implements SessionArchiveAdapter {
  private readonly baseDirPromise: Promise<string>
  private runDir: string | null = null
  private readonly profileDirs = new Map<string, string>()

  constructor(explicitBaseDir?: string) {
    this.baseDirPromise = explicitBaseDir
      ? Promise.resolve(explicitBaseDir)
      : selectTempBaseDir()
  }

  private async ensureBaseDir(): Promise<string> {
    const baseDir = await this.baseDirPromise
    await mkdir(baseDir, { recursive: true, mode: 0o700 })
    return baseDir
  }

  private async ensureRunDir(): Promise<string> {
    if (this.runDir) return this.runDir
    const baseDir = await this.ensureBaseDir()
    const runDir = join(baseDir, `run-${randomUUID()}`)
    await mkdir(runDir, { recursive: true, mode: 0o700 })
    this.runDir = runDir
    return runDir
  }

  async sweepOrphanedDirs(): Promise<void> {
    const baseDir = await this.baseDirPromise
    let entries
    try {
      entries = await readdir(baseDir, { withFileTypes: true })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
      throw error
    }

    for (const entry of entries) {
      if (this.runDir && join(baseDir, entry.name) === this.runDir) continue
      await rm(join(baseDir, entry.name), { recursive: true, force: true })
    }
  }

  async prepareProfileDir(
    profileId: string,
    archive: EncryptedBlob | undefined,
    dek: Buffer
  ): Promise<string> {
    const existing = this.profileDirs.get(profileId)
    if (existing) return existing

    const runDir = await this.ensureRunDir()
    const profileDir = resolveSafeProfileDir(runDir, profileId)
    await mkdir(profileDir, { recursive: true, mode: 0o700 })

    if (archive) {
      const packed = decryptSessionArchive(archive, dek, profileId)
      try {
        await unpackSessionDirectory(packed, profileDir)
      } finally {
        packed.fill(0)
      }
    }

    this.profileDirs.set(profileId, profileDir)
    return profileDir
  }

  /**
   * Non-destructive encrypted snapshot of an active unlocked profile directory
   * used for periodic checkpointing so sudden exits or updates never lose logins.
   */
  async snapshotProfileDir(profileId: string, dek: Buffer): Promise<EncryptedBlob | null> {
    const profileDir = this.profileDirs.get(profileId)
    if (!profileDir) return null

    const packed = await packSessionDirectory(profileDir)
    try {
      return encryptSessionArchive(packed, dek, profileId)
    } finally {
      packed.fill(0)
    }
  }

  async archiveAndWipeProfileDir(profileId: string, dek: Buffer): Promise<EncryptedBlob | null> {
    const profileDir = this.profileDirs.get(profileId)
    if (!profileDir) return null

    try {
      const packed = await packSessionDirectory(profileDir)
      try {
        return encryptSessionArchive(packed, dek, profileId)
      } finally {
        packed.fill(0)
      }
    } finally {
      await rm(profileDir, { recursive: true, force: true })
      this.profileDirs.delete(profileId)
    }
  }

  async removeProfileDir(profileId: string): Promise<void> {
    const profileDir = this.profileDirs.get(profileId)
    if (!profileDir) return
    await rm(profileDir, { recursive: true, force: true })
    this.profileDirs.delete(profileId)
  }

  async wipeRunDir(): Promise<void> {
    const dir = this.runDir
    this.profileDirs.clear()
    this.runDir = null
    if (!dir) return
    await rm(dir, { recursive: true, force: true })
  }

  getProfileDirIfPrepared(profileId: string): string | undefined {
    return this.profileDirs.get(profileId)
  }
}
