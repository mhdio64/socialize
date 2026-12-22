import type { AppErrorCode, Locale } from '@shared/types'

export interface UiCopy {
  brandName: string
  brandTagline: string
  languageLabel: string
  switchToOtherLocale: string
  onboardingTitle: string
  onboardingSubtitle: string
  masterPasswordLabel: string
  masterPasswordPlaceholder: string
  confirmPasswordLabel: string
  confirmPasswordPlaceholder: string
  passwordHint: string
  passwordStrengthLabel: string
  strengthWeak: string
  strengthFair: string
  strengthStrong: string
  createVaultButton: string
  creatingVault: string
  recoveryTitle: string
  recoverySubtitle: string
  recoveryWarning: string
  copyRecoveryKey: string
  copied: string
  recoveryConfirmCheckbox: string
  finishSetupButton: string
  lockScreenTitle: string
  lockScreenSubtitle: string
  unlockButton: string
  unlocking: string
  lockNowButton: string
  showPassword: string
  hidePassword: string
  sidebarTitle: string
  sidebarAccountsHeading: string
  sidebarNoAccounts: string
  sidebarSettingsHeading: string
  statusUnlocked: string
  statusLocalOnly: string
  welcomeTitle: string
  welcomeSubtitle: string
  supportedPlatformsHeading: string
  nextStepHint: string
  passwordMismatch: string
  passwordTooShort: string
  errors: Record<AppErrorCode, string>
}

export const COPY: Record<Locale, UiCopy> = {
  fa: {
    brandName: 'سوشالایز',
    brandTagline: 'نشست‌های ایزوله و رمزنگاری‌شده شبکه‌های اجتماعی',
    languageLabel: 'زبان رابط کاربری',
    switchToOtherLocale: 'English',
    onboardingTitle: 'ساخت Vault امن',
    onboardingSubtitle:
      'یک Master Password سراسری تعریف کنید. تمام تنظیمات و نشست‌های شما به‌صورت لوکال روی دستگاه رمزنگاری می‌شوند.',
    masterPasswordLabel: 'Master Password',
    masterPasswordPlaceholder: 'حداقل ۸ کاراکتر',
    confirmPasswordLabel: 'تکرار Master Password',
    confirmPasswordPlaceholder: 'رمز عبور را دوباره وارد کنید',
    passwordHint: 'توصیه می‌شود از یک عبارت عبور طولانی و منحصربه‌فرد استفاده کنید.',
    passwordStrengthLabel: 'قدرت رمز',
    strengthWeak: 'ضعیف',
    strengthFair: 'متوسط',
    strengthStrong: 'قوی',
    createVaultButton: 'ایجاد Vault و تولید Recovery Key',
    creatingVault: 'در حال رمزنگاری...',
    recoveryTitle: 'ذخیره Recovery Key',
    recoverySubtitle:
      'این کلید فقط یک بار نمایش داده می‌شود. اگر Master Password را فراموش کنید، تنها راه بازیابی Vault همین کلید است.',
    recoveryWarning:
      'این پروژه کاملاً لوکال و Zero-Knowledge است؛ در صورت گم کردن هر دو کلید، امکان بازیابی وجود ندارد.',
    copyRecoveryKey: 'کپی Recovery Key',
    copied: 'کپی شد',
    recoveryConfirmCheckbox: 'تایید می‌کنم که Recovery Key را در جای امنی ذخیره کرده‌ام.',
    finishSetupButton: 'تایید و ورود به اپ',
    lockScreenTitle: 'اپ قفل است',
    lockScreenSubtitle: 'برای باز کردن Vault و دسترسی به نشست‌ها، Master Password خود را وارد کنید.',
    unlockButton: 'باز کردن قفل',
    unlocking: 'در حال بررسی...',
    lockNowButton: 'قفل کردن',
    showPassword: 'نمایش رمز',
    hidePassword: 'مخفی کردن رمز',
    sidebarTitle: 'Socialize',
    sidebarAccountsHeading: 'Account Profileها',
    sidebarNoAccounts: 'هنوز Account Profileای اضافه نشده است.',
    sidebarSettingsHeading: 'تنظیمات',
    statusUnlocked: 'Vault باز است',
    statusLocalOnly: '۱۰۰٪ لوکال · بدون تله‌متری',
    welcomeTitle: 'Vault شما آماده و رمزنگاری شده است',
    welcomeSubtitle:
      'در این مرحله شل دسکتاپ امن (BoardUI)، رمزنگاری لوکال و تغییر جهت فارسی/انگلیسی فعال است. در گام بعدی افزودن و جابه‌جایی Account Profileهای ایزوله اضافه می‌شود.',
    supportedPlatformsHeading: 'پلتفرم‌های پشتیبانی‌شده',
    nextStepHint: 'برای قفل کردن فوری Vault از دکمه «قفل کردن» در نوار کناری استفاده کنید.',
    passwordMismatch: 'تکرار Master Password مطابقت ندارد.',
    passwordTooShort: 'Master Password باید حداقل ۸ کاراکتر باشد.',
    errors: {
      VALIDATION_ERROR: 'اطلاعات واردشده معتبر نیست.',
      INVALID_CREDENTIALS: 'Master Password نادرست است.',
      VAULT_ALREADY_INITIALIZED: 'Vault قبلاً راه‌اندازی شده است.',
      VAULT_NOT_INITIALIZED: 'Vault هنوز راه‌اندازی نشده است.',
      VAULT_LOCKED: 'ابتدا باید قفل Vault باز شود.',
      VAULT_CORRUPTED: 'فایل Vault معتبر نیست یا آسیب دیده است.',
      INTERNAL_ERROR: 'خطای غیرمنتظره‌ای رخ داد. دوباره تلاش کنید.'
    }
  },
  en: {
    brandName: 'Socialize',
    brandTagline: 'Isolated, encrypted official web sessions',
    languageLabel: 'Interface language',
    switchToOtherLocale: 'فارسی',
    onboardingTitle: 'Create your encrypted Vault',
    onboardingSubtitle:
      'Set a Master Password to protect your local Vault, settings, and isolated Platform sessions on this device.',
    masterPasswordLabel: 'Master Password',
    masterPasswordPlaceholder: 'At least 8 characters',
    confirmPasswordLabel: 'Confirm Master Password',
    confirmPasswordPlaceholder: 'Re-enter your Master Password',
    passwordHint: 'A long, unique passphrase gives the strongest protection.',
    passwordStrengthLabel: 'Password strength',
    strengthWeak: 'Weak',
    strengthFair: 'Fair',
    strengthStrong: 'Strong',
    createVaultButton: 'Create Vault & Generate Recovery Key',
    creatingVault: 'Encrypting Vault...',
    recoveryTitle: 'Save your Recovery Key',
    recoverySubtitle:
      'This key is shown only once. If you forget your Master Password, it is the only way to unlock your Vault.',
    recoveryWarning:
      'Socialize is strictly zero-knowledge and local-only. Losing both secrets permanently forfeits Vault access.',
    copyRecoveryKey: 'Copy Recovery Key',
    copied: 'Copied',
    recoveryConfirmCheckbox: 'I confirm that I have saved this Recovery Key somewhere safe.',
    finishSetupButton: 'Confirm & Unlock App',
    lockScreenTitle: 'Vault is locked',
    lockScreenSubtitle: 'Enter your Master Password to decrypt the Vault and continue.',
    unlockButton: 'Unlock',
    unlocking: 'Verifying...',
    lockNowButton: 'Lock Vault',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    sidebarTitle: 'Socialize',
    sidebarAccountsHeading: 'Account Profiles',
    sidebarNoAccounts: 'No Account Profiles added yet.',
    sidebarSettingsHeading: 'Settings',
    statusUnlocked: 'Vault unlocked',
    statusLocalOnly: '100% local · Zero telemetry',
    welcomeTitle: 'Your Vault is initialized and encrypted',
    welcomeSubtitle:
      'The hardened BoardUI desktop shell, local Vault encryption, and RTL/LTR switching are active. Isolated Account Profile management lands in the next step.',
    supportedPlatformsHeading: 'Supported Platforms',
    nextStepHint: 'Use "Lock Vault" in the sidebar at any time to clear keys from memory.',
    passwordMismatch: 'Master Passwords do not match.',
    passwordTooShort: 'Master Password must be at least 8 characters.',
    errors: {
      VALIDATION_ERROR: 'The submitted input is invalid.',
      INVALID_CREDENTIALS: 'Incorrect Master Password.',
      VAULT_ALREADY_INITIALIZED: 'Vault is already initialized.',
      VAULT_NOT_INITIALIZED: 'Vault has not been initialized yet.',
      VAULT_LOCKED: 'Vault must be unlocked first.',
      VAULT_CORRUPTED: 'The Vault file is corrupted or invalid.',
      INTERNAL_ERROR: 'An unexpected error occurred. Please try again.'
    }
  }
}

export function getPasswordStrength(password: string): 'weak' | 'fair' | 'strong' {
  if (password.length < 8) return 'weak'
  let score = 0
  if (password.length >= 12) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^a-zA-Z0-9]/.test(password)) score += 1
  if (score >= 3) return 'strong'
  if (score >= 1) return 'fair'
  return 'weak'
}
