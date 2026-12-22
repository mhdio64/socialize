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
  recoveryRotatedTitle: string
  recoverySubtitle: string
  recoveryWarning: string
  copyRecoveryKey: string
  copied: string
  recoveryConfirmCheckbox: string
  finishSetupButton: string
  lockScreenTitle: string
  lockScreenSubtitle: string
  unlockButton: string
  quickUnlockButton: string
  quickUnlockHeading: string
  quickUnlockDescription: string
  quickUnlockEnableButton: string
  quickUnlockDisableButton: string
  quickUnlockUnavailable: string
  notificationPrivacyHeading: string
  notificationPrivacyToggle: string
  backupHeading: string
  backupDescription: string
  backupPassphraseLabel: string
  backupPassphrasePlaceholder: string
  backupIncludeSessions: string
  exportBackupButton: string
  importBackupButton: string
  backupExportedSuccess: string
  backupImportedSuccess: string
  backupSessionsNotice: string
  updatesHeading: string
  checkUpdatesButton: string
  checkingUpdates: string
  upToDateLabel: (version: string) => string
  updateAvailableLabel: (latest: string) => string
  autoCheckUpdatesToggle: string
  downloadUpdateButton: string
  openReleaseButton: string
  downloadingUpdateLabel: (percent: number) => string
  updateReadyLabel: (version: string) => string
  restartAndInstallButton: string
  dismissButton: string
  updateVaultLockNotice: string
  unlocking: string
  lockNowButton: string
  showPassword: string
  hidePassword: string
  forgotPasswordLink: string
  recoveryUnlockTitle: string
  recoveryUnlockSubtitle: string
  recoveryKeyInputLabel: string
  recoveryKeyInputPlaceholder: string
  newMasterPasswordLabel: string
  resetPasswordButton: string
  backToUnlock: string
  lostBothSecretsLink: string
  wipeTitle: string
  wipeDescription: string
  wipeInputLabel: string
  wipeInputPlaceholder: string
  wipeConfirmButton: string
  wipeCancelButton: string
  settingsButton: string
  settingsTitle: string
  settingsDescription: string
  autoLockHeading: string
  autoLockLabel: string
  autoLockDisabled: string
  autoLockMinutesOption: (minutes: number) => string
  defaultNetworkHeading: string
  profileNetworkLabel: string
  routeInherit: string
  routeSystem: string
  routeDirect: string
  routeProxy: string
  proxyProtocolLabel: string
  proxyHostLabel: string
  proxyPortLabel: string
  proxyUsernameLabel: string
  proxyPasswordLabel: string
  optionalPlaceholder: string
  webrtcProtectionNote: string
  testConnectionButton: string
  testingConnection: string
  proxyReachable: (latencyMs: number) => string
  proxyUnreachable: string
  invalidProxyHost: string
  invalidProxyPort: string
  saveRouteButton: string
  routeSavedSuccess: string
  localeOverrideLabel: string
  timezoneOverrideLabel: string
  manualRegionHint: string
  routeChipDirect: string
  routeChipSystem: string
  routeChipProxy: string
  permissionsHeading: string
  permissionAllowed: string
  permissionDenied: string
  revokeButton: string
  permissionLabels: {
    camera: string
    microphone: string
    screen: string
    geolocation: string
  }
  changePasswordHeading: string
  currentPasswordLabel: string
  changePasswordButton: string
  passwordChangedSuccess: string
  dangerZoneHeading: string
  dangerZoneDescription: string
  wipeVaultButton: string
  sidebarTitle: string
  sidebarAccountsHeading: string
  sidebarNoAccounts: string
  sidebarSettingsHeading: string
  addAccountButton: string
  addAccountTitle: string
  addAccountDescription: string
  editAccountTitle: string
  platformLabel: string
  accountLabelInput: string
  accountLabelPlaceholder: string
  telegramClientLabel: string
  telegramWebK: string
  telegramWebA: string
  saveButton: string
  cancelButton: string
  createAccountButton: string
  editProfileAria: string
  suspendProfileAria: string
  resumeProfileAria: string
  moveUpAria: string
  moveDownAria: string
  deleteProfileAria: string
  deleteProfileTitle: string
  deleteProfileDescription: string
  deleteConfirmButton: string
  suspendedBadge: string
  suspendedViewTitle: string
  suspendedViewSubtitle: string
  resumeNowButton: string
  statusUnlocked: string
  statusLocalOnly: string
  welcomeTitle: string
  welcomeSubtitle: string
  supportedPlatformsHeading: string
  nextStepHint: string
  passwordMismatch: string
  passwordTooShort: string
  labelRequired: string
  closeLabel: string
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
    recoveryRotatedTitle: 'ذخیره Recovery Key جدید',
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
    quickUnlockButton: 'باز کردن سریع با بیومتریک / Keychain',
    quickUnlockHeading: 'باز کردن سریع (اختیاری)',
    quickUnlockDescription:
      'پیش‌فرض خاموش است. Master Password همیشه کلید اصلی باقی می‌ماند و در تغییر رمز/بازیابی این توکن پاک می‌شود.',
    quickUnlockEnableButton: 'فعال‌سازی باز کردن سریع',
    quickUnlockDisableButton: 'غیرفعال‌سازی باز کردن سریع',
    quickUnlockUnavailable: 'Keychain امن روی این سیستم‌عامل در دسترس نیست؛ فقط Master Password استفاده می‌شود.',
    notificationPrivacyHeading: 'اعلان‌ها و حریم خصوصی',
    notificationPrivacyToggle: 'مخفی کردن نام فرستنده و متن پیام در اعلان‌های دسکتاپ (Privacy Mode)',
    backupHeading: 'پشتیبان‌گیری دستی و رمزنگاری‌شده',
    backupDescription:
      'خروجی و بازیابی فایل پشتیبان لوکال با رمز عبور مجزا (شامل Account Profileها، Network Route و تنظیمات).',
    backupPassphraseLabel: 'رمز فایل پشتیبان',
    backupPassphrasePlaceholder: 'حداقل ۸ کاراکتر',
    backupIncludeSessions: 'شامل آرشیو Sessionها (برای بازیابی روی همان سیستم‌عامل)',
    exportBackupButton: 'خروجی پشتیبان (Export)',
    importBackupButton: 'بازیابی پشتیبان (Import)',
    backupExportedSuccess: 'فایل پشتیبان رمزنگاری‌شده با موفقیت ذخیره شد.',
    backupImportedSuccess: 'فایل پشتیبان با موفقیت بازیابی شد.',
    backupSessionsNotice:
      'توجه: پس از انتقال Sessionها به دستگاه یا IP جدید، برخی پلتفرم‌ها ممکن است دوباره ورود یا 2FA بخواهند.',
    updatesHeading: 'بررسی دستی آپدیت',
    checkUpdatesButton: 'بررسی آپدیت',
    checkingUpdates: 'در حال بررسی...',
    upToDateLabel: (version) => `نسخه فعلی (${version}) به‌روز است.`,
    updateAvailableLabel: (latest) => `نسخه جدید ${latest} روی GitHub Releases موجود است.`,
    autoCheckUpdatesToggle: 'بررسی خودکار و هشدار آپدیت جدید هنگام اجرای اپ',
    downloadUpdateButton: 'دانلود و آپدیت',
    openReleaseButton: 'دریافت از GitHub',
    downloadingUpdateLabel: (percent) => `در حال دانلود آپدیت... ${percent}%`,
    updateReadyLabel: (version) => `نسخه ${version} آماده نصب است.`,
    restartAndInstallButton: 'راه‌اندازی مجدد و نصب',
    dismissButton: 'بستن',
    updateVaultLockNotice: 'قبل از نصب، Vault به‌صورت امن قفل و رمزنگاری می‌شود.',
    unlocking: 'در حال بررسی...',
    lockNowButton: 'قفل کردن',
    showPassword: 'نمایش رمز',
    hidePassword: 'مخفی کردن رمز',
    forgotPasswordLink: 'فراموشی رمز عبور؟ بازیابی با Recovery Key',
    recoveryUnlockTitle: 'بازیابی با Recovery Key',
    recoveryUnlockSubtitle:
      'Recovery Key خود را وارد کرده و یک Master Password جدید تعیین کنید. کلید بازیابی قبلی باطل و کلید جدیدی صادر می‌شود.',
    recoveryKeyInputLabel: 'Recovery Key',
    recoveryKeyInputPlaceholder: 'XXXX-XXXX-XXXX-...',
    newMasterPasswordLabel: 'Master Password جدید',
    resetPasswordButton: 'بازنشانی رمز و صدور کلید جدید',
    backToUnlock: 'بازگشت به صفحه قفل',
    lostBothSecretsLink: 'هر دو کلید را گم کرده‌اید؟ پاکسازی Vault',
    wipeTitle: 'پاکسازی کامل Vault',
    wipeDescription:
      'این عمل غیرقابل بازگشت است و تمام Account Profileها، تنظیمات و نشست‌های ذخیره‌شده را حذف می‌کند.',
    wipeInputLabel: 'برای تایید عبارت WIPE را تایپ کنید',
    wipeInputPlaceholder: 'WIPE',
    wipeConfirmButton: 'پاکسازی و شروع مجدد',
    wipeCancelButton: 'انصراف',
    settingsButton: 'تنظیمات',
    settingsTitle: 'تنظیمات امنیت و Vault',
    settingsDescription: 'تغییر Master Password یا پاکسازی کامل Vault لوکال.',
    autoLockHeading: 'قفل خودکار (Strict Lock)',
    autoLockLabel: 'مدت بی‌کاری تا قفل خودکار',
    autoLockDisabled: 'غیرفعال',
    autoLockMinutesOption: (minutes) => `${minutes} دقیقه`,
    defaultNetworkHeading: 'مسیر شبکه پیش‌فرض (Network Route)',
    profileNetworkLabel: 'مسیر شبکه این اکانت',
    routeInherit: 'ارث‌بری از پیش‌فرض کلی',
    routeSystem: 'تنظیمات سیستم (System)',
    routeDirect: 'مستقیم (Direct)',
    routeProxy: 'پروکسی اختصاصی (HTTP / SOCKS5)',
    proxyProtocolLabel: 'پروتکل',
    proxyHostLabel: 'آدرس سرور',
    proxyPortLabel: 'پورت',
    proxyUsernameLabel: 'نام کاربری',
    proxyPasswordLabel: 'رمز عبور',
    optionalPlaceholder: 'اختیاری',
    webrtcProtectionNote: 'محافظت WebRTC و حالت fail-closed فعال است',
    testConnectionButton: 'تست اتصال',
    testingConnection: 'در حال بررسی...',
    proxyReachable: (latencyMs) => `در دسترس (${latencyMs}ms)`,
    proxyUnreachable: 'پروکسی در دسترس نیست (ترافیک مستقیم ارسال نمی‌شود).',
    invalidProxyHost: 'فقط hostname یا IP معتبر بدون پروتکل وارد کنید.',
    invalidProxyPort: 'پورت باید عددی بین ۱ تا ۶۵۵۳۵ باشد.',
    saveRouteButton: 'ذخیره مسیر شبکه',
    routeSavedSuccess: 'مسیر شبکه پیش‌فرض ذخیره شد.',
    localeOverrideLabel: 'زبان اختیاری (Accept-Language)',
    timezoneOverrideLabel: 'منطقه زمانی اختیاری (IANA)',
    manualRegionHint: 'اختیاری؛ فقط در صورت نیاز برای هماهنگی دستی با کشور پروکسی.',
    routeChipDirect: 'Direct',
    routeChipSystem: 'System',
    routeChipProxy: 'Proxy',
    permissionsHeading: 'مجوزهای ذخیره‌شده این اکانت',
    permissionAllowed: 'مجاز',
    permissionDenied: 'مسدود',
    revokeButton: 'لغو مجوز',
    permissionLabels: {
      camera: 'دوربین',
      microphone: 'میکروفون',
      screen: 'اشتراک صفحه',
      geolocation: 'موقعیت مکانی'
    },
    changePasswordHeading: 'تغییر Master Password',
    currentPasswordLabel: 'Master Password فعلی',
    changePasswordButton: 'به‌روزرسانی رمز عبور',
    passwordChangedSuccess: 'Master Password با موفقیت تغییر کرد.',
    dangerZoneHeading: 'منطقه خطر',
    dangerZoneDescription: 'حذف کامل Vault و بازگشت به راه‌اندازی اولیه.',
    wipeVaultButton: 'پاکسازی کامل Vault',
    sidebarTitle: 'Socialize',
    sidebarAccountsHeading: 'Account Profileها',
    sidebarNoAccounts: 'هنوز Account Profileای اضافه نشده است.',
    sidebarSettingsHeading: 'تنظیمات',
    addAccountButton: 'افزودن اکانت',
    addAccountTitle: 'افزودن Account Profile جدید',
    addAccountDescription:
      'هر Account Profile یک نشست مرورگر کاملاً ایزوله با کوکی‌ها و حافظه جداگانه دارد.',
    editAccountTitle: 'ویرایش Account Profile',
    platformLabel: 'پلتفرم',
    accountLabelInput: 'نام نمایشی اکانت',
    accountLabelPlaceholder: 'مثلاً شخصی یا کاری',
    telegramClientLabel: 'نسخه وب تلگرام',
    telegramWebK: 'WebK (پیش‌فرض)',
    telegramWebA: 'WebA',
    saveButton: 'ذخیره تغییرات',
    cancelButton: 'انصراف',
    createAccountButton: 'ایجاد و باز کردن',
    editProfileAria: 'ویرایش اکانت',
    suspendProfileAria: 'تعلیق اکانت',
    resumeProfileAria: 'فعال‌سازی مجدد اکانت',
    moveUpAria: 'انتقال به بالا',
    moveDownAria: 'انتقال به پایین',
    deleteProfileAria: 'حذف اکانت',
    deleteProfileTitle: 'حذف Account Profile',
    deleteProfileDescription:
      'این اکانت و تمام کوکی‌ها و حافظه ایزوله آن روی این دستگاه پاک می‌شوند.',
    deleteConfirmButton: 'حذف اکانت',
    suspendedBadge: 'معلق',
    suspendedViewTitle: 'این Account Profile معلق است',
    suspendedViewSubtitle: 'نشست مرورگر این اکانت از حافظه خارج شده است. برای باز شدن دوباره آن را فعال کنید.',
    resumeNowButton: 'فعال‌سازی و باز کردن',
    statusUnlocked: 'Vault باز است',
    statusLocalOnly: '۱۰۰٪ لوکال · بدون تله‌متری',
    welcomeTitle: 'یک Account Profile اضافه کنید یا انتخاب کنید',
    welcomeSubtitle:
      'هر شبکه اجتماعی در نسخه وب رسمی و نشست کاملاً ایزوله خودش باز می‌شود، بدون اسکریپت تزریقی یا جعل تصادفی اثرانگشت.',
    supportedPlatformsHeading: 'پلتفرم‌های پشتیبانی‌شده',
    nextStepHint: 'برای قفل کردن فوری Vault از دکمه «قفل کردن» در نوار کناری استفاده کنید.',
    passwordMismatch: 'تکرار Master Password مطابقت ندارد.',
    passwordTooShort: 'Master Password باید حداقل ۸ کاراکتر باشد.',
    labelRequired: 'نام نمایشی اکانت الزامی است.',
    closeLabel: 'بستن',
    errors: {
      VALIDATION_ERROR: 'اطلاعات واردشده معتبر نیست.',
      INVALID_CREDENTIALS: 'Master Password نادرست است.',
      INVALID_RECOVERY_KEY: 'Recovery Key نادرست است.',
      VAULT_ALREADY_INITIALIZED: 'Vault قبلاً راه‌اندازی شده است.',
      VAULT_NOT_INITIALIZED: 'Vault هنوز راه‌اندازی نشده است.',
      VAULT_LOCKED: 'ابتدا باید قفل Vault باز شود.',
      VAULT_CORRUPTED: 'فایل Vault معتبر نیست یا آسیب دیده است.',
      BACKUP_INVALID: 'فایل انتخاب‌شده یک پشتیبان معتبر نیست.',
      KEYCHAIN_UNAVAILABLE: 'Keychain امن روی این سیستم‌عامل در دسترس نیست.',
      PROFILE_NOT_FOUND: 'Account Profile مورد نظر پیدا نشد.',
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
    recoveryRotatedTitle: 'Save your new Recovery Key',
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
    quickUnlockButton: 'Quick unlock with OS Keychain',
    quickUnlockHeading: 'Quick unlock (optional)',
    quickUnlockDescription:
      'Disabled by default. Master Password remains the root of trust; rotating, resetting, or wiping clears this token.',
    quickUnlockEnableButton: 'Enable quick unlock',
    quickUnlockDisableButton: 'Disable quick unlock',
    quickUnlockUnavailable: 'Secure OS keychain is unavailable here; using Master Password only.',
    notificationPrivacyHeading: 'Notifications & privacy',
    notificationPrivacyToggle: 'Hide sender names and message previews in OS notifications (Privacy Mode)',
    backupHeading: 'Encrypted local backup',
    backupDescription:
      'Export or import a passphrase-protected backup file containing Account Profiles, Network Routes, and settings.',
    backupPassphraseLabel: 'Backup passphrase',
    backupPassphrasePlaceholder: 'At least 8 characters',
    backupIncludeSessions: 'Include Session archives (same OS)',
    exportBackupButton: 'Export backup',
    importBackupButton: 'Import backup',
    backupExportedSuccess: 'Encrypted backup saved successfully.',
    backupImportedSuccess: 'Backup imported successfully.',
    backupSessionsNotice:
      'Notice: Platforms may still prompt for fresh login or 2FA after moving Session archives across devices or IPs.',
    updatesHeading: 'Manual update check',
    checkUpdatesButton: 'Check for updates',
    checkingUpdates: 'Checking...',
    upToDateLabel: (version) => `You are up to date (v${version}).`,
    updateAvailableLabel: (latest) => `Update available: v${latest} on GitHub Releases.`,
    autoCheckUpdatesToggle: 'Automatically check & alert when a new update is available',
    downloadUpdateButton: 'Download & Update',
    openReleaseButton: 'Download from GitHub',
    downloadingUpdateLabel: (percent) => `Downloading update... ${percent}%`,
    updateReadyLabel: (version) => `Version ${version} is ready to install.`,
    restartAndInstallButton: 'Restart & Install',
    dismissButton: 'Dismiss',
    updateVaultLockNotice: 'Your Vault will be locked and encrypted safely before restarting.',
    unlocking: 'Verifying...',
    lockNowButton: 'Lock Vault',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    forgotPasswordLink: 'Forgot Master Password? Use Recovery Key',
    recoveryUnlockTitle: 'Reset with Recovery Key',
    recoveryUnlockSubtitle:
      'Enter your Recovery Key and choose a new Master Password. Your old password and Recovery Key will be invalidated.',
    recoveryKeyInputLabel: 'Recovery Key',
    recoveryKeyInputPlaceholder: 'XXXX-XXXX-XXXX-...',
    newMasterPasswordLabel: 'New Master Password',
    resetPasswordButton: 'Reset Password & Rotate Key',
    backToUnlock: 'Back to Unlock',
    lostBothSecretsLink: 'Lost both secrets? Wipe Vault',
    wipeTitle: 'Wipe Vault permanently',
    wipeDescription:
      'This action is irreversible and removes all Account Profiles, settings, and stored sessions on this device.',
    wipeInputLabel: 'Type WIPE to confirm',
    wipeInputPlaceholder: 'WIPE',
    wipeConfirmButton: 'Wipe & Start Over',
    wipeCancelButton: 'Cancel',
    settingsButton: 'Settings',
    settingsTitle: 'Vault & Security Settings',
    settingsDescription: 'Change your Master Password or permanently wipe the local Vault.',
    autoLockHeading: 'Auto-Lock (Strict Lock)',
    autoLockLabel: 'Lock automatically after inactivity',
    autoLockDisabled: 'Disabled',
    autoLockMinutesOption: (minutes) => `${minutes} min`,
    defaultNetworkHeading: 'Default Network Route',
    profileNetworkLabel: 'Account Network Route',
    routeInherit: 'Inherit global default',
    routeSystem: 'System',
    routeDirect: 'Direct',
    routeProxy: 'Proxy (HTTP / SOCKS5)',
    proxyProtocolLabel: 'Protocol',
    proxyHostLabel: 'Host',
    proxyPortLabel: 'Port',
    proxyUsernameLabel: 'Username',
    proxyPasswordLabel: 'Password',
    optionalPlaceholder: 'Optional',
    webrtcProtectionNote: 'WebRTC IP-leak protection & fail-closed enabled',
    testConnectionButton: 'Test connection',
    testingConnection: 'Testing...',
    proxyReachable: (latencyMs) => `Reachable (${latencyMs}ms)`,
    proxyUnreachable: 'Proxy unreachable (fail-closed: no direct fallback).',
    invalidProxyHost: 'Enter a valid hostname or IP without protocol.',
    invalidProxyPort: 'Port must be an integer between 1 and 65535.',
    saveRouteButton: 'Save Network Route',
    routeSavedSuccess: 'Default Network Route saved.',
    localeOverrideLabel: 'Optional locale override (Accept-Language)',
    timezoneOverrideLabel: 'Optional timezone override (IANA)',
    manualRegionHint: 'Optional; only set manually to align with your proxy region.',
    routeChipDirect: 'Direct',
    routeChipSystem: 'System',
    routeChipProxy: 'Proxy',
    permissionsHeading: 'Saved permissions',
    permissionAllowed: 'Allowed',
    permissionDenied: 'Denied',
    revokeButton: 'Revoke',
    permissionLabels: {
      camera: 'Camera',
      microphone: 'Microphone',
      screen: 'Screen sharing',
      geolocation: 'Location'
    },
    changePasswordHeading: 'Change Master Password',
    currentPasswordLabel: 'Current Master Password',
    changePasswordButton: 'Update Password',
    passwordChangedSuccess: 'Master Password updated successfully.',
    dangerZoneHeading: 'Danger zone',
    dangerZoneDescription: 'Permanently delete the Vault and return to first-run onboarding.',
    wipeVaultButton: 'Wipe Vault',
    sidebarTitle: 'Socialize',
    sidebarAccountsHeading: 'Account Profiles',
    sidebarNoAccounts: 'No Account Profiles added yet.',
    sidebarSettingsHeading: 'Settings',
    addAccountButton: 'Add Account',
    addAccountTitle: 'Add Account Profile',
    addAccountDescription:
      'Each Account Profile runs in its own strictly isolated browser session with separate cookies and storage.',
    editAccountTitle: 'Edit Account Profile',
    platformLabel: 'Platform',
    accountLabelInput: 'Display label',
    accountLabelPlaceholder: 'e.g. Personal or Work',
    telegramClientLabel: 'Telegram web client',
    telegramWebK: 'WebK (default)',
    telegramWebA: 'WebA',
    saveButton: 'Save changes',
    cancelButton: 'Cancel',
    createAccountButton: 'Create & Open',
    editProfileAria: 'Edit account',
    suspendProfileAria: 'Suspend account',
    resumeProfileAria: 'Resume account',
    moveUpAria: 'Move up',
    moveDownAria: 'Move down',
    deleteProfileAria: 'Delete account',
    deleteProfileTitle: 'Delete Account Profile',
    deleteProfileDescription:
      'This removes the Account Profile and wipes its isolated session storage from this device.',
    deleteConfirmButton: 'Delete Account',
    suspendedBadge: 'Suspended',
    suspendedViewTitle: 'This Account Profile is suspended',
    suspendedViewSubtitle: 'Its browser view has been unloaded from memory. Resume it to continue.',
    resumeNowButton: 'Resume & Open',
    statusUnlocked: 'Vault unlocked',
    statusLocalOnly: '100% local · Zero telemetry',
    welcomeTitle: 'Add or select an Account Profile',
    welcomeSubtitle:
      'Each Platform opens its official web app inside an isolated Chromium session with no injected scripts or random fingerprint spoofing.',
    supportedPlatformsHeading: 'Supported Platforms',
    nextStepHint: 'Use "Lock Vault" in the sidebar at any time to clear keys from memory.',
    passwordMismatch: 'Master Passwords do not match.',
    passwordTooShort: 'Master Password must be at least 8 characters.',
    labelRequired: 'Display label is required.',
    closeLabel: 'Close',
    errors: {
      VALIDATION_ERROR: 'The submitted input is invalid.',
      INVALID_CREDENTIALS: 'Incorrect Master Password.',
      INVALID_RECOVERY_KEY: 'Incorrect Recovery Key.',
      VAULT_ALREADY_INITIALIZED: 'Vault is already initialized.',
      VAULT_NOT_INITIALIZED: 'Vault has not been initialized yet.',
      VAULT_LOCKED: 'Vault must be unlocked first.',
      VAULT_CORRUPTED: 'The Vault file is corrupted or invalid.',
      BACKUP_INVALID: 'Selected file is not a valid Socialize backup.',
      KEYCHAIN_UNAVAILABLE: 'Secure OS keychain is unavailable on this device.',
      PROFILE_NOT_FOUND: 'Account Profile not found.',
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
