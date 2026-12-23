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
    await expect(window.getByText('ساخت گاوصندوق امن')).toBeVisible()
    await window.getByLabel('رمز عبور اصلی', { exact: true }).fill('SmokeTestPass!123')
    await window.getByLabel('تکرار رمز عبور اصلی', { exact: true }).fill('SmokeTestPass!123')
    await window.getByRole('button', { name: 'ایجاد گاوصندوق و دریافت کلید بازیابی' }).click()

    // One-time Recovery Key confirmation gate.
    await expect(window.getByText('ذخیره کلید بازیابی')).toBeVisible()
    const finishBtn = window.getByRole('button', { name: 'تایید و ورود به برنامه' })
    await expect(finishBtn).toBeDisabled()
    await window.getByText('تایید می‌کنم که کلید بازیابی را در جای امنی ذخیره کرده‌ام.').click()
    await expect(finishBtn).toBeEnabled()
    await finishBtn.click()

    // Unlocked BoardUI shell.
    await expect(window.getByText('یک اکانت اضافه یا انتخاب کنید')).toBeVisible()

    // Create an Account Profile via BoardUI modal.
    await window.getByRole('button', { name: 'افزودن اکانت' }).first().click()
    await window.getByLabel('نام نمایشی اکانت').fill('Smoke Telegram')
    await window.getByRole('button', { name: 'ایجاد و باز کردن' }).click()
    await expect(window.getByRole('main').getByText('Smoke Telegram')).toBeVisible()
    await expect(window.getByRole('button', { name: 'کپی' })).toBeVisible()
    const mediaButton = window.getByRole('button', { name: 'مدیاها' })
    await expect(mediaButton).toBeVisible()

    // Open Media Capture modal and verify empty state + clean close.
    await mediaButton.click()
    await expect(window.getByText('دانلود مدیاهای این صفحه — Smoke Telegram')).toBeVisible()
    await window.getByRole('button', { name: 'بستن' }).last().click()
    await expect(window.getByText('دانلود مدیاهای این صفحه — Smoke Telegram')).toBeHidden()

    // Trigger Strict Lock via button.
    await window.getByRole('button', { name: 'قفل کردن' }).click()
    await expect(window.getByText('برنامه قفل است')).toBeVisible()
  } finally {
    await electronApp.close()
    await rm(userDataDir, { recursive: true, force: true })
  }
})
