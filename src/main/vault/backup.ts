import { randomBytes } from 'node:crypto'
import type { AccountProfile, VaultSettings } from '@shared/types'
import { accountProfileSchema, profileIdSchema, vaultSettingsSchema } from '@shared/ipc'
import {
  DEFAULT_KDF_PARAMS,
  type EncryptedBlob,
  type KdfParams,
  decryptAesGcm,
  deriveKey,
  encryptAesGcm,
  validateKdfParams,
  zeroBuffer
} from './crypto'
import { decryptSessionArchive, encryptSessionArchive } from './session-archive'

export const BACKUP_FORMAT_ID = 'socialize-vault-backup'
export const BACKUP_VERSION = 1
const AAD_BACKUP = Buffer.from('socialize:backup:v1', 'utf8')

export interface BackupEnvelope {
  format: typeof BACKUP_FORMAT_ID
  version: typeof BACKUP_VERSION
  createdAt: number
  sourcePlatform: string
  includesSessions: boolean
  algorithm: 'argon2id+aes-256-gcm'
  salt: string
  params: KdfParams
  encrypted: EncryptedBlob
}

export interface PortableBackupPayload {
  version: 1
  settings: VaultSettings
  profiles: AccountProfile[]
  /** Base64-encoded packed SOZARCH1 session archives when includesSessions is true. */
  sessions?: Record<string, string>
}

export interface DecodedBackupResult {
  settings: VaultSettings
  profiles: AccountProfile[]
  sessionArchives: Record<string, EncryptedBlob>
  includesSessions: boolean
  sourcePlatform: string
}

function isValidBackupEnvelope(value: unknown): value is BackupEnvelope {
  if (!value || typeof value !== 'object') return false
  const env = value as Partial<BackupEnvelope>
  return (
    env.format === BACKUP_FORMAT_ID &&
    env.version === BACKUP_VERSION &&
    env.algorithm === 'argon2id+aes-256-gcm' &&
    typeof env.includesSessions === 'boolean' &&
    typeof env.sourcePlatform === 'string' &&
    typeof env.salt === 'string' &&
    validateKdfParams(env.params) &&
    Boolean(env.encrypted?.iv) &&
    Boolean(env.encrypted?.tag) &&
    Boolean(env.encrypted?.ciphertext)
  )
}

export function createEncryptedBackup(options: {
  settings: VaultSettings
  profiles: AccountProfile[]
  sessionArchives: Record<string, EncryptedBlob>
  dek: Buffer
  passphrase: string
  includeSessions: boolean
  sourcePlatform?: string
  now?: number
  kdfParams?: KdfParams
}): string {
  const sessions: Record<string, string> = {}

  if (options.includeSessions) {
    for (const profile of options.profiles) {
      const encrypted = options.sessionArchives[profile.id]
      if (!encrypted) continue
      const packed = decryptSessionArchive(encrypted, options.dek, profile.id)
      try {
        sessions[profile.id] = packed.toString('base64')
      } finally {
        packed.fill(0)
      }
    }
  }

  const payload: PortableBackupPayload = {
    version: 1,
    settings: { ...options.settings },
    profiles: options.profiles.map((p) => ({ ...p })),
    ...(options.includeSessions ? { sessions } : {})
  }

  const kdfParams = options.kdfParams ?? DEFAULT_KDF_PARAMS
  const salt = randomBytes(16)
  const key = deriveKey(options.passphrase, salt, kdfParams)

  try {
    const encrypted = encryptAesGcm(
      Buffer.from(JSON.stringify(payload), 'utf8'),
      key,
      AAD_BACKUP
    )
    const envelope: BackupEnvelope = {
      format: BACKUP_FORMAT_ID,
      version: BACKUP_VERSION,
      createdAt: options.now ?? Date.now(),
      sourcePlatform: options.sourcePlatform ?? process.platform,
      includesSessions: options.includeSessions,
      algorithm: 'argon2id+aes-256-gcm',
      salt: salt.toString('base64'),
      params: { ...kdfParams },
      encrypted
    }
    return JSON.stringify(envelope)
  } finally {
    zeroBuffer(key)
  }
}

export function parseAndDecryptBackup(options: {
  serialized: string
  passphrase: string
  targetDek: Buffer
}): { ok: true; data: DecodedBackupResult } | { ok: false; reason: 'invalid_format' | 'invalid_passphrase' } {
  let parsed: unknown
  try {
    parsed = JSON.parse(options.serialized)
  } catch {
    return { ok: false, reason: 'invalid_format' }
  }

  if (!isValidBackupEnvelope(parsed)) {
    return { ok: false, reason: 'invalid_format' }
  }

  const salt = Buffer.from(parsed.salt, 'base64')
  const key = deriveKey(options.passphrase, salt, parsed.params)
  try {
    const decryptedBytes = decryptAesGcm(parsed.encrypted, key, AAD_BACKUP)
    let payload: unknown
    try {
      payload = JSON.parse(decryptedBytes.toString('utf8'))
    } finally {
      decryptedBytes.fill(0)
    }

    if (!payload || typeof payload !== 'object') {
      return { ok: false, reason: 'invalid_format' }
    }

    const rawPayload = payload as Partial<PortableBackupPayload>
    if (rawPayload.version !== 1) {
      return { ok: false, reason: 'invalid_format' }
    }

    const parsedSettings = vaultSettingsSchema.safeParse(rawPayload.settings)
    if (!parsedSettings.success || !Array.isArray(rawPayload.profiles)) {
      return { ok: false, reason: 'invalid_format' }
    }

    const validatedProfiles: AccountProfile[] = []
    const validProfileIds = new Set<string>()
    for (const rawProfile of rawPayload.profiles) {
      const parsedProfile = accountProfileSchema.safeParse(rawProfile)
      if (!parsedProfile.success || validProfileIds.has(parsedProfile.data.id)) {
        return { ok: false, reason: 'invalid_format' }
      }
      validProfileIds.add(parsedProfile.data.id)
      validatedProfiles.push(parsedProfile.data)
    }

    const sessionArchives: Record<string, EncryptedBlob> = {}
    if (rawPayload.sessions !== undefined) {
      if (!rawPayload.sessions || typeof rawPayload.sessions !== 'object' || Array.isArray(rawPayload.sessions)) {
        return { ok: false, reason: 'invalid_format' }
      }
      for (const [profileId, base64Archive] of Object.entries(rawPayload.sessions)) {
        if (
          !profileIdSchema.safeParse(profileId).success ||
          !validProfileIds.has(profileId) ||
          typeof base64Archive !== 'string'
        ) {
          return { ok: false, reason: 'invalid_format' }
        }
        const rawArchive = Buffer.from(base64Archive, 'base64')
        try {
          sessionArchives[profileId] = encryptSessionArchive(
            rawArchive,
            options.targetDek,
            profileId
          )
        } finally {
          rawArchive.fill(0)
        }
      }
    }

    return {
      ok: true,
      data: {
        settings: parsedSettings.data,
        profiles: validatedProfiles,
        sessionArchives,
        includesSessions: parsed.includesSessions && Object.keys(sessionArchives).length > 0,
        sourcePlatform: parsed.sourcePlatform
      }
    }
  } catch {
    return { ok: false, reason: 'invalid_passphrase' }
  } finally {
    zeroBuffer(key)
  }
}
