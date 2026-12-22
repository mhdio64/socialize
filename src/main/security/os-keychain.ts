import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export interface OsKeychainAdapter {
  isAvailable: () => Promise<boolean>
  hasStoredToken: () => Promise<boolean>
  saveToken: (dek: Buffer, promptReason?: string) => Promise<boolean>
  loadToken: (promptReason?: string) => Promise<Buffer | null>
  clearToken: () => Promise<void>
}

export interface ElectronSafeStorageDeps {
  vaultDir: string
  isEncryptionAvailable: () => boolean
  getSelectedStorageBackend?: () => string
  encryptString: (plainText: string) => Buffer
  decryptString: (encrypted: Buffer) => string
  canPromptTouchId?: () => boolean
  promptTouchId?: (reason: string) => Promise<void>
}

const TOKEN_FILE_NAME = 'quick-unlock.bin'

/**
 * Electron safeStorage-backed quick-unlock token store. On Linux, refuses the
 * insecure `basic_text` fallback backend so quick-unlock degrades cleanly back
 * to Master Password entry instead of writing an unencrypted secret.
 */
export class ElectronSafeStorageKeychain implements OsKeychainAdapter {
  private readonly tokenPath: string
  private readonly deps: ElectronSafeStorageDeps

  constructor(deps: ElectronSafeStorageDeps) {
    this.deps = deps
    this.tokenPath = join(deps.vaultDir, TOKEN_FILE_NAME)
  }

  async isAvailable(): Promise<boolean> {
    try {
      if (!this.deps.isEncryptionAvailable()) return false
      if (this.deps.getSelectedStorageBackend) {
        const backend = this.deps.getSelectedStorageBackend()
        if (backend === 'basic_text' || backend === 'unknown') {
          return false
        }
      }
      return true
    } catch {
      return false
    }
  }

  async hasStoredToken(): Promise<boolean> {
    try {
      await readFile(this.tokenPath)
      return true
    } catch {
      return false
    }
  }

  async saveToken(dek: Buffer): Promise<boolean> {
    if (!(await this.isAvailable())) return false
    try {
      const encrypted = this.deps.encryptString(dek.toString('base64'))
      const tmpPath = `${this.tokenPath}.${process.pid}.${Date.now()}.tmp`
      await writeFile(tmpPath, encrypted, { mode: 0o600 })
      await rename(tmpPath, this.tokenPath)
      return true
    } catch {
      return false
    }
  }

  async loadToken(promptReason = 'Unlock your Socialize Vault'): Promise<Buffer | null> {
    if (!(await this.isAvailable())) return null
    try {
      if (this.deps.canPromptTouchId?.() && this.deps.promptTouchId) {
        await this.deps.promptTouchId(promptReason)
      }
      const encrypted = await readFile(this.tokenPath)
      const base64 = this.deps.decryptString(encrypted)
      const dek = Buffer.from(base64, 'base64')
      if (dek.length !== 32) {
        dek.fill(0)
        return null
      }
      return dek
    } catch {
      return null
    }
  }

  async clearToken(): Promise<void> {
    await rm(this.tokenPath, { force: true })
  }
}
