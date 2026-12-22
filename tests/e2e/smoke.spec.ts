import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'

test('launches built app, initializes Vault, creates Account Profile, and locks', async () => {
  const userDataDir = await mkdtemp(join(tmpdir(), 'socialize-e2e-'))
  const packagedLinuxBinary = resolve('release/linux-unpacked/socialize')
  const electronApp = await electron.launch(
    existsSync(packagedLinuxBinary)
      ? {
          executablePath: packagedLinuxBinary,
          args: [`--user-data-dir=${userDataDir}`]
        }
      : {
          args: [resolve('out/main/index.js'), `--user-data-dir=${userDataDir}`]
        }
  )

  try {
    const window = await electronApp.firstWindow()
    await window.waitForLoadState('domcontentloaded')

    // First-run onboarding in default Persian RTL.
    await expect(window.getByText('ساخت Vault امن')).toBeVisible()
    await window.getByLabel('Master Password', { exact: true }).fill('SmokeTestPass!123')
    await window.getByLabel('تکرار Master Password', { exact: true }).fill('SmokeTestPass!123')
    await window.getByRole('button', { name: 'ایجاد Vault و تولید Recovery Key' }).click()

    // One-time Recovery Key confirmation gate.
    await expect(window.getByText('ذخیره Recovery Key')).toBeVisible()
    const finishBtn = window.getByRole('button', { name: 'تایید و ورود به اپ' })
    await expect(finishBtn).toBeDisabled()
    await window.getByText('تایید می‌کنم که Recovery Key را در جای امنی ذخیره کرده‌ام.').click()
    await expect(finishBtn).toBeEnabled()
    await finishBtn.click()

    // Unlocked BoardUI shell.
    await expect(window.getByText('یک Account Profile اضافه کنید یا انتخاب کنید')).toBeVisible()

    // Create an Account Profile via BoardUI modal.
    await window.getByRole('button', { name: 'افزودن اکانت' }).first().click()
    await window.getByLabel('نام نمایشی اکانت').fill('Smoke Telegram')
    await window.getByRole('button', { name: 'ایجاد و باز کردن' }).click()
    await expect(window.getByText('Smoke Telegram')).toBeVisible()

    // Trigger Strict Lock via button.
    await window.getByRole('button', { name: 'قفل کردن' }).click()
    await expect(window.getByText('اپ قفل است')).toBeVisible()
  } finally {
    await electronApp.close()
    await rm(userDataDir, { recursive: true, force: true })
  }
})
