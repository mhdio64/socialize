import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { argon2id } from '@noble/hashes/argon2.js'

export interface KdfParams {
  m: number
  t: number
  p: number
  dkLen: number
}

/**
 * Production Argon2id parameters aligned with OWASP recommendations
 * (64 MiB memory, 3 iterations, 1 thread, 256-bit derived key).
 */
export const DEFAULT_KDF_PARAMS: KdfParams = {
  m: 65536,
  t: 3,
  p: 1,
  dkLen: 32
}

export const MIN_KDF_MEMORY_KIB = 1024
export const MAX_KDF_MEMORY_KIB = 262_144
export const MAX_KDF_ITERATIONS = 10
export const MAX_KDF_PARALLELISM = 4

/** Rejects out-of-range Argon2id parameters to prevent OOM/CPU DoS on tampered files. */
export function validateKdfParams(params: unknown): params is KdfParams {
  if (!params || typeof params !== 'object') return false
  const p = params as Partial<KdfParams>
  return (
    typeof p.m === 'number' &&
    Number.isInteger(p.m) &&
    p.m >= MIN_KDF_MEMORY_KIB &&
    p.m <= MAX_KDF_MEMORY_KIB &&
    typeof p.t === 'number' &&
    Number.isInteger(p.t) &&
    p.t >= 1 &&
    p.t <= MAX_KDF_ITERATIONS &&
    typeof p.p === 'number' &&
    Number.isInteger(p.p) &&
    p.p >= 1 &&
    p.p <= MAX_KDF_PARALLELISM &&
    p.dkLen === 32
  )
}

export interface EncryptedBlob {
  iv: string
  tag: string
  ciphertext: string
}

export interface KeySlot {
  algorithm: 'argon2id+aes-256-gcm'
  salt: string
  params: KdfParams
  wrappedKey: EncryptedBlob
}

export interface VaultEnvelope {
  version: 1
  createdAt: number
  updatedAt: number
  slots: {
    master: KeySlot
    recovery: KeySlot
  }
  payload: EncryptedBlob
}

export const AAD_MASTER_SLOT = Buffer.from('socialize:vault:v1:slot:master', 'utf8')
export const AAD_RECOVERY_SLOT = Buffer.from('socialize:vault:v1:slot:recovery', 'utf8')
export const AAD_PAYLOAD = Buffer.from('socialize:vault:v1:payload', 'utf8')

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function encodeBase32(bytes: Uint8Array): string {
  let bits = 0
  let value = 0
  let output = ''

  for (const byte of bytes) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  }

  return output
}

/** Generates a 160-bit human-readable Recovery Key grouped as XXXX-XXXX-... */
export function generateRecoveryKey(): string {
  const raw = encodeBase32(randomBytes(20)) // 32 chars, 160 bits entropy
  return raw.match(/.{1,4}/g)?.join('-') ?? raw
}

/** Normalizes user-entered Recovery Keys by stripping separators and uppercasing. */
export function normalizeRecoveryKey(input: string): string {
  return input.replace(/[\s-]+/g, '').toUpperCase()
}

export function generateDek(): Buffer {
  return randomBytes(32)
}

export function zeroBuffer(buffer: Uint8Array | null | undefined): void {
  if (!buffer) return
  buffer.fill(0)
}

export function deriveKey(secret: string, salt: Buffer, params: KdfParams): Buffer {
  const derived = argon2id(Buffer.from(secret, 'utf8'), salt, {
    m: params.m,
    t: params.t,
    p: params.p,
    dkLen: params.dkLen
  })
  return Buffer.from(derived)
}

export function encryptAesGcm(plaintext: Buffer, key: Buffer, aad: Buffer): EncryptedBlob {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(aad)
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64')
  }
}

export function decryptAesGcm(blob: EncryptedBlob, key: Buffer, aad: Buffer): Buffer {
  const iv = Buffer.from(blob.iv, 'base64')
  const tag = Buffer.from(blob.tag, 'base64')
  const ciphertext = Buffer.from(blob.ciphertext, 'base64')

  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('Invalid AES-GCM envelope metadata')
  }

  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAAD(aad)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()])
}

export function wrapDekInSlot(
  dek: Buffer,
  secret: string,
  aad: Buffer,
  params: KdfParams = DEFAULT_KDF_PARAMS
): KeySlot {
  const salt = randomBytes(16)
  const kek = deriveKey(secret, salt, params)
  try {
    return {
      algorithm: 'argon2id+aes-256-gcm',
      salt: salt.toString('base64'),
      params: { ...params },
      wrappedKey: encryptAesGcm(dek, kek, aad)
    }
  } finally {
    zeroBuffer(kek)
  }
}

export function unwrapDekFromSlot(slot: KeySlot, secret: string, aad: Buffer): Buffer {
  if (slot.algorithm !== 'argon2id+aes-256-gcm') {
    throw new Error('Unsupported key slot algorithm')
  }
  if (!validateKdfParams(slot.params)) {
    throw new Error('Invalid key slot KDF parameters')
  }
  const salt = Buffer.from(slot.salt, 'base64')
  const kek = deriveKey(secret, salt, slot.params)
  try {
    const dek = decryptAesGcm(slot.wrappedKey, kek, aad)
    if (dek.length !== 32) {
      zeroBuffer(dek)
      throw new Error('Unwrapped DEK has invalid length')
    }
    return dek
  } finally {
    zeroBuffer(kek)
  }
}
