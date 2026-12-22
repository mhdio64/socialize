import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { UiPrefs } from '@shared/types'
import type { VaultStorageAdapter } from '../vault/vault-service'

const VAULT_FILE_NAME = 'socialize.vault'
const UI_PREFS_FILE_NAME = 'ui-prefs.json'

async function writeFileAtomic(targetPath: string, content: string): Promise<void> {
  const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tempPath, content, { encoding: 'utf8', mode: 0o600 })
  await rename(tempPath, targetPath)
}

export class FileVaultStorage implements VaultStorageAdapter {
  private readonly dirPath: string
  private readonly vaultPath: string
  private readonly uiPrefsPath: string

  constructor(dirPath: string) {
    this.dirPath = dirPath
    this.vaultPath = join(dirPath, VAULT_FILE_NAME)
    this.uiPrefsPath = join(dirPath, UI_PREFS_FILE_NAME)
  }

  private async ensureDir(): Promise<void> {
    await mkdir(this.dirPath, { recursive: true, mode: 0o700 })
  }

  async vaultExists(): Promise<boolean> {
    try {
      await readFile(this.vaultPath, 'utf8')
      return true
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return false
      }
      throw error
    }
  }

  async readVault(): Promise<string | null> {
    try {
      return await readFile(this.vaultPath, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null
      }
      throw error
    }
  }

  async writeVault(serialized: string): Promise<void> {
    await this.ensureDir()
    await writeFileAtomic(this.vaultPath, serialized)
  }

  async deleteVault(): Promise<void> {
    await rm(this.vaultPath, { force: true })
  }

  async readUiPrefs(): Promise<UiPrefs | null> {
    try {
      const raw = await readFile(this.uiPrefsPath, 'utf8')
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        const locale = (parsed as Partial<UiPrefs>).locale
        if (locale === 'fa' || locale === 'en') {
          return { locale }
        }
      }
      return null
    } catch {
      return null
    }
  }

  async writeUiPrefs(prefs: UiPrefs): Promise<void> {
    await this.ensureDir()
    await writeFileAtomic(this.uiPrefsPath, JSON.stringify(prefs))
  }
}
