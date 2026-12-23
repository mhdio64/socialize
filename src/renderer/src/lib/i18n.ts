import type { AppErrorCode, Locale, PlatformId } from '@shared/types'

export interface UiCopy {
  brandName: string
  brandTagline: string
  languageLabel: string
  switchToOtherLocale: string
  themeToDark: string
  themeToLight: string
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
  retryUpdateButton: string
  downloadingUpdateLabel: (percent: number) => string
  updateReadyLabel: (version: string) => string
  restartAndInstallButton: string
  dismissButton: string
  updateVaultLockNotice: string
  updateNoReleaseYet: string
  updateCheckFailed: (status: string) => string
  updateNetworkError: string
  updateNetworkChanged: string
  updateProxyFailed: string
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
  tabSecurity: string
  tabNetwork: string
  tabBackupUpdates: string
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
  homeButton: string
  homeTitle: string
  homeSubtitle: string
  yourAccountsHeading: string
  unreadCountLabel: (count: number) => string
  navBackAria: string
  navForwardAria: string
  navReloadAria: string
  copySelectionButton: string
  pageMediaButton: string
  mediaModalTitle: string
  mediaModalDescription: string
  mediaFilterAll: string
  mediaFilterVideo: string
  mediaFilterImage: string
  mediaFilterAudio: string
  mediaEmpty: string
  mediaClearButton: string
  mediaDownloadButton: string
  mediaDownloading: string
  mediaSavedSuccess: string
  mediaDownloadFailed: string
  mediaCopyLinkButton: string
  mediaPreviewButton: string
  mediaHidePreviewButton: string
  mediaPreviewLoading: string
  mediaPreviewTooLarge: string
  mediaPreviewUnavailable: string
  mediaSourceCopyTitle: string
  mediaRelativeNow: string
  mediaRelativeSeconds: (seconds: number) => string
  mediaRelativeMinutes: (minutes: number) => string
  mediaRelativeHours: (hours: number) => string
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
  platformCategories: Record<PlatformId, string>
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
    themeToDark: 'حالت تاریک',
    themeToLight: 'حالت روشن',
    onboardingTitle: 'ساخت گاوصندوق امن',
    onboardingSubtitle:
      'یک رمز عبور اصلی تعریف کنید. تمام پروفایل‌ها و نشست‌های شما فقط روی همین دستگاه رمزنگاری می‌شوند.',
    masterPasswordLabel: 'رمز عبور اصلی',
    masterPasswordPlaceholder: 'حداقل ۸ کاراکتر',
    confirmPasswordLabel: 'تکرار رمز عبور اصلی',
    confirmPasswordPlaceholder: 'رمز عبور را دوباره وارد کنید',
    passwordHint: 'استفاده از یک عبارت عبور طولانی و منحصربه‌فرد امنیت بیشتری می‌دهد.',
    passwordStrengthLabel: 'قدرت رمز عبور',
    strengthWeak: 'ضعیف',
    strengthFair: 'متوسط',
    strengthStrong: 'قوی',
    createVaultButton: 'ایجاد گاوصندوق و دریافت کلید بازیابی',
    creatingVault: 'در حال رمزنگاری...',
    recoveryTitle: 'ذخیره کلید بازیابی',
    recoveryRotatedTitle: 'ذخیره کلید بازیابی جدید',
    recoverySubtitle:
      'این کلید فقط یک بار نمایش داده می‌شود. اگر رمز عبور اصلی را فراموش کنید، تنها راه بازگشایی همین کلید است.',
    recoveryWarning:
      'سوشالایز کاملاً لوکال و بدون سرور واسط است؛ در صورت گم کردن هر دو رمز، امکان بازیابی وجود نخواهد داشت.',
    copyRecoveryKey: 'کپی کلید بازیابی',
    copied: 'کپی شد',
    recoveryConfirmCheckbox: 'تایید می‌کنم که کلید بازیابی را در جای امنی ذخیره کرده‌ام.',
    finishSetupButton: 'تایید و ورود به برنامه',
    lockScreenTitle: 'برنامه قفل است',
    lockScreenSubtitle: 'برای بازگشایی گاوصندوق و دسترسی به اکانت‌ها، رمز عبور اصلی را وارد کنید.',
    unlockButton: 'باز کردن قفل',
    quickUnlockButton: 'بازگشایی سریع با کلید سیستم‌عامل',
    quickUnlockHeading: 'بازگشایی سریع (اختیاری)',
    quickUnlockDescription:
      'پیش‌فرض خاموش است. رمز عبور اصلی همیشه کلید اصلی می‌ماند و در تغییر رمز یا بازیابی، این توکن پاک می‌شود.',
    quickUnlockEnableButton: 'فعال‌سازی بازگشایی سریع',
    quickUnlockDisableButton: 'غیرفعال‌سازی بازگشایی سریع',
    quickUnlockUnavailable: 'کلید امن سیستم‌عامل روی این دستگاه در دسترس نیست.',
    notificationPrivacyHeading: 'اعلان‌ها و حریم خصوصی',
    notificationPrivacyToggle: 'مخفی کردن نام فرستنده و متن پیام در اعلان‌های دسکتاپ',
    backupHeading: 'پشتیبان‌گیری رمزنگاری‌شده',
    backupDescription:
      'خروجی یا بازیابی فایل پشتیبان لوکال با رمز عبور مجزا، شامل اکانت‌ها، مسیر شبکه و تنظیمات.',
    backupPassphraseLabel: 'رمز فایل پشتیبان',
    backupPassphrasePlaceholder: 'حداقل ۸ کاراکتر',
    backupIncludeSessions: 'شامل آرشیو نشست‌ها (برای همان سیستم‌عامل)',
    exportBackupButton: 'خروجی پشتیبان',
    importBackupButton: 'بازیابی پشتیبان',
    backupExportedSuccess: 'فایل پشتیبان رمزنگاری‌شده ذخیره شد.',
    backupImportedSuccess: 'فایل پشتیبان با موفقیت بازیابی شد.',
    backupSessionsNotice:
      'توجه: پس از انتقال نشست‌ها به دستگاه یا IP جدید، برخی پلتفرم‌ها ممکن است دوباره ورود یا تایید دومرحله‌ای بخواهند.',
    updatesHeading: 'به‌روزرسانی برنامه',
    checkUpdatesButton: 'بررسی آپدیت',
    checkingUpdates: 'در حال بررسی...',
    upToDateLabel: (version) => `نسخه فعلی (${version}) به‌روز است.`,
    updateAvailableLabel: (latest) => `نسخه جدید ${latest} منتشر شده است.`,
    autoCheckUpdatesToggle: 'بررسی خودکار و هشدار آپدیت جدید هنگام اجرای برنامه',
    downloadUpdateButton: 'دانلود و آپدیت',
    openReleaseButton: 'دریافت از GitHub',
    retryUpdateButton: 'تلاش مجدد',
    downloadingUpdateLabel: (percent) => `در حال دانلود آپدیت... ${percent}%`,
    updateReadyLabel: (version) => `نسخه ${version} آماده نصب است.`,
    restartAndInstallButton: 'راه‌اندازی مجدد و نصب',
    dismissButton: 'بستن',
    updateVaultLockNotice: 'قبل از نصب، گاوصندوق به‌صورت امن قفل و رمزنگاری می‌شود.',
    updateNoReleaseYet: 'هنوز نسخه منتشرشده‌ای در GitHub یافت نشد.',
    updateCheckFailed: (status) => `بررسی آپدیت ناموفق بود (${status}).`,
    updateNetworkError: 'خطای شبکه هنگام بررسی آپدیت. اتصال اینترنت را بررسی کنید.',
    updateNetworkChanged:
      'اتصال شبکه حین دانلود تغییر کرد یا قطع شد. دوباره تلاش کنید یا از GitHub دانلود کنید.',
    updateProxyFailed:
      'اتصال به پروکسی پیش‌فرض برنامه ناموفق بود. تنظیمات شبکه یا اتصال VPN را بررسی کنید.',
    unlocking: 'در حال بررسی...',
    lockNowButton: 'قفل کردن',
    showPassword: 'نمایش رمز',
    hidePassword: 'مخفی کردن رمز',
    forgotPasswordLink: 'فراموشی رمز عبور؟ بازیابی با کلید',
    recoveryUnlockTitle: 'بازیابی رمز عبور اصلی',
    recoveryUnlockSubtitle:
      'کلید بازیابی خود را وارد کنید و رمز عبور جدیدی بسازید. کلید قبلی باطل و کلید جدیدی صادر می‌شود.',
    recoveryKeyInputLabel: 'کلید بازیابی',
    recoveryKeyInputPlaceholder: 'XXXX-XXXX-XXXX-...',
    newMasterPasswordLabel: 'رمز عبور جدید',
    resetPasswordButton: 'بازنشانی رمز و صدور کلید جدید',
    backToUnlock: 'بازگشت به صفحه قفل',
    lostBothSecretsLink: 'هر دو کلید را گم کرده‌اید؟ پاکسازی کامل',
    wipeTitle: 'پاکسازی کامل گاوصندوق',
    wipeDescription:
      'این کار غیرقابل بازگشت است و تمام اکانت‌ها، تنظیمات و نشست‌های ذخیره‌شده را حذف می‌کند.',
    wipeInputLabel: 'برای تایید، عبارت WIPE را بنویسید',
    wipeInputPlaceholder: 'WIPE',
    wipeConfirmButton: 'پاکسازی و شروع مجدد',
    wipeCancelButton: 'انصراف',
    settingsButton: 'تنظیمات',
    settingsTitle: 'تنظیمات برنامه',
    settingsDescription: 'مدیریت امنیت، مسیر شبکه، پشتیبان‌گیری و آپدیت.',
    tabSecurity: 'امنیت',
    tabNetwork: 'شبکه',
    tabBackupUpdates: 'پشتیبان و آپدیت',
    autoLockHeading: 'قفل خودکار',
    autoLockLabel: 'مدت بی‌کاری تا قفل شدن خودکار',
    autoLockDisabled: 'غیرفعال',
    autoLockMinutesOption: (minutes) => `${minutes} دقیقه`,
    defaultNetworkHeading: 'مسیر شبکه پیش‌فرض',
    profileNetworkLabel: 'مسیر شبکه این اکانت',
    routeInherit: 'استفاده از پیش‌فرض کلی',
    routeSystem: 'تنظیمات سیستم (System)',
    routeDirect: 'اتصال مستقیم (Direct)',
    routeProxy: 'پروکسی اختصاصی (HTTP / SOCKS5)',
    proxyProtocolLabel: 'پروتکل',
    proxyHostLabel: 'آدرس سرور',
    proxyPortLabel: 'پورت',
    proxyUsernameLabel: 'نام کاربری',
    proxyPasswordLabel: 'رمز عبور',
    optionalPlaceholder: 'اختیاری',
    webrtcProtectionNote: 'محافظت WebRTC و حالت fail-closed فعال است',
    testConnectionButton: 'تست اتصال',
    testingConnection: 'در حال تست...',
    proxyReachable: (latencyMs) => `در دسترس (${latencyMs}ms)`,
    proxyUnreachable: 'پروکسی در دسترس نیست (ترافیک مستقیم ارسال نمی‌شود).',
    invalidProxyHost: 'فقط hostname یا IP معتبر بدون پروتکل وارد کنید.',
    invalidProxyPort: 'پورت باید عددی بین ۱ تا ۶۵۵۳۵ باشد.',
    saveRouteButton: 'ذخیره مسیر شبکه',
    routeSavedSuccess: 'مسیر شبکه پیش‌فرض ذخیره شد.',
    localeOverrideLabel: 'زبان اختیاری (Accept-Language)',
    timezoneOverrideLabel: 'منطقه زمانی اختیاری (IANA)',
    manualRegionHint: 'اختیاری؛ فقط برای هماهنگی دستی با کشور پروکسی.',
    routeChipDirect: 'Direct',
    routeChipSystem: 'System',
    routeChipProxy: 'Proxy',
    permissionsHeading: 'مجوزهای ذخیره‌شده',
    permissionAllowed: 'مجاز',
    permissionDenied: 'مسدود',
    revokeButton: 'لغو',
    permissionLabels: {
      camera: 'دوربین',
      microphone: 'میکروفون',
      screen: 'اشتراک صفحه',
      geolocation: 'موقعیت مکانی'
    },
    changePasswordHeading: 'تغییر رمز عبور اصلی',
    currentPasswordLabel: 'رمز عبور فعلی',
    changePasswordButton: 'به‌روزرسانی رمز عبور',
    passwordChangedSuccess: 'رمز عبور اصلی با موفقیت تغییر کرد.',
    dangerZoneHeading: 'منطقه خطر',
    dangerZoneDescription: 'حذف کامل گاوصندوق و بازگشت به راه‌اندازی اولیه.',
    wipeVaultButton: 'پاکسازی کامل',
    sidebarTitle: 'Socialize',
    homeButton: 'خانه',
    homeTitle: 'خانه',
    homeSubtitle: 'سریع به اکانت‌هایتان برگردید یا یک اکانت جدید اضافه کنید.',
    yourAccountsHeading: 'اکانت‌های شما',
    unreadCountLabel: (count) => `${count} خوانده‌نشده`,
    navBackAria: 'بازگشت',
    navForwardAria: 'جلو',
    navReloadAria: 'تازه‌سازی',
    copySelectionButton: 'کپی',
    pageMediaButton: 'مدیاها',
    mediaModalTitle: 'دانلود مدیاهای این صفحه',
    mediaModalDescription:
      'مدیاهای لودشده در مرور عادی همین اکانت (فقط در حافظه موقت؛ بدون تزریق اسکریپت).',
    mediaFilterAll: 'همه',
    mediaFilterVideo: 'ویدیو',
    mediaFilterImage: 'تصویر',
    mediaFilterAudio: 'صوت',
    mediaEmpty: 'هنوز مدیای مناسبی در این صفحه شناسایی نشده است. پس از اسکرول یا پخش ویدیو دوباره بررسی کنید.',
    mediaClearButton: 'پاک کردن لیست',
    mediaDownloadButton: 'ذخیره',
    mediaDownloading: 'در حال دانلود...',
    mediaSavedSuccess: 'فایل با موفقیت ذخیره شد.',
    mediaDownloadFailed: 'دانلود فایل ناموفق بود.',
    mediaCopyLinkButton: 'کپی لینک',
    mediaPreviewButton: 'پیش‌نمایش',
    mediaHidePreviewButton: 'بستن پیش‌نمایش',
    mediaPreviewLoading: 'در حال بارگذاری پیش‌نمایش...',
    mediaPreviewTooLarge: 'حجم فایل برای پیش‌نمایش زیاد است؛ از دکمه «ذخیره» استفاده کنید.',
    mediaPreviewUnavailable: 'پیش‌نمایش برای این فایل در دسترس نیست.',
    mediaSourceCopyTitle: 'کپی لینک صفحه مبدأ',
    mediaRelativeNow: 'همین الان',
    mediaRelativeSeconds: (seconds) => `${seconds} ثانیه پیش`,
    mediaRelativeMinutes: (minutes) => `${minutes} دقیقه پیش`,
    mediaRelativeHours: (hours) => `${hours} ساعت پیش`,
    sidebarAccountsHeading: 'اکانت‌ها',
    sidebarNoAccounts: 'هنوز اکانتی اضافه نشده است. برای شروع یکی از پلتفرم‌ها را انتخاب کنید.',
    sidebarSettingsHeading: 'مدیریت',
    addAccountButton: 'افزودن اکانت',
    addAccountTitle: 'افزودن اکانت جدید',
    addAccountDescription:
      'هر اکانت در نشست مرورگر کاملاً ایزوله با کوکی‌ها و حافظه جداگانه اجرا می‌شود.',
    editAccountTitle: 'ویرایش اکانت',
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
    deleteProfileTitle: 'حذف اکانت',
    deleteProfileDescription:
      'این اکانت و تمام کوکی‌ها و حافظه ایزوله آن از روی این دستگاه پاک می‌شوند.',
    deleteConfirmButton: 'حذف اکانت',
    suspendedBadge: 'معلق',
    suspendedViewTitle: 'این اکانت معلق است',
    suspendedViewSubtitle: 'نشست مرورگر این اکانت از حافظه خارج شده است. برای ادامه آن را فعال کنید.',
    resumeNowButton: 'فعال‌سازی و باز کردن',
    statusUnlocked: 'رمزنگاری‌شده و باز',
    statusLocalOnly: '۱۰۰٪ لوکال · بدون تله‌متری',
    welcomeTitle: 'یک اکانت اضافه یا انتخاب کنید',
    welcomeSubtitle:
      'هر پلتفرم در نسخه وب رسمی و نشست کاملاً ایزوله خودش باز می‌شود؛ بدون اسکریپت تزریقی یا جعل اثرانگشت.',
    supportedPlatformsHeading: 'پلتفرم‌های پشتیبانی‌شده',
    platformCategories: {
      instagram: 'شبکه اجتماعی',
      facebook: 'شبکه اجتماعی',
      whatsapp: 'پیام‌رسان',
      x: 'میکروبلاگ',
      telegram: 'پیام‌رسان',
      bale: 'پیام‌رسان داخلی',
      eitaa: 'پیام‌رسان داخلی',
      reddit: 'انجمن و گفتگو'
    },
    nextStepHint: 'قفل فوری برنامه در هر لحظه:',
    passwordMismatch: 'تکرار رمز عبور اصلی مطابقت ندارد.',
    passwordTooShort: 'رمز عبور اصلی باید حداقل ۸ کاراکتر باشد.',
    labelRequired: 'نام نمایشی اکانت الزامی است.',
    closeLabel: 'بستن',
    errors: {
      VALIDATION_ERROR: 'اطلاعات واردشده معتبر نیست.',
      INVALID_CREDENTIALS: 'رمز عبور اصلی نادرست است.',
      INVALID_RECOVERY_KEY: 'کلید بازیابی نادرست است.',
      VAULT_ALREADY_INITIALIZED: 'گاوصندوق قبلاً راه‌اندازی شده است.',
      VAULT_NOT_INITIALIZED: 'گاوصندوق هنوز راه‌اندازی نشده است.',
      VAULT_LOCKED: 'ابتدا باید قفل برنامه باز شود.',
      VAULT_CORRUPTED: 'فایل گاوصندوق معتبر نیست یا آسیب دیده است.',
      BACKUP_INVALID: 'فایل انتخاب‌شده پشتیبان معتبری نیست.',
      KEYCHAIN_UNAVAILABLE: 'کلید امن سیستم‌عامل در دسترس نیست.',
      PROFILE_NOT_FOUND: 'اکانت مورد نظر پیدا نشد.',
      INTERNAL_ERROR: 'خطای غیرمنتظره‌ای رخ داد. دوباره تلاش کنید.'
    }
  },
  en: {
    brandName: 'Socialize',
    brandTagline: 'Isolated, encrypted official web sessions',
    languageLabel: 'Interface language',
    switchToOtherLocale: 'فارسی',
    themeToDark: 'Dark mode',
    themeToLight: 'Light mode',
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
    notificationPrivacyToggle: 'Hide sender names and message previews in OS notifications',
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
    updatesHeading: 'Updates',
    checkUpdatesButton: 'Check for updates',
    checkingUpdates: 'Checking...',
    upToDateLabel: (version) => `You are up to date (v${version}).`,
    updateAvailableLabel: (latest) => `Update available: v${latest} on GitHub Releases.`,
    autoCheckUpdatesToggle: 'Automatically check & alert when a new update is available',
    downloadUpdateButton: 'Download & Update',
    openReleaseButton: 'Download from GitHub',
    retryUpdateButton: 'Retry',
    downloadingUpdateLabel: (percent) => `Downloading update... ${percent}%`,
    updateReadyLabel: (version) => `Version ${version} is ready to install.`,
    restartAndInstallButton: 'Restart & Install',
    dismissButton: 'Dismiss',
    updateVaultLockNotice: 'Your Vault will be locked and encrypted safely before restarting.',
    updateNoReleaseYet: 'No published release found yet.',
    updateCheckFailed: (status) => `Release check failed (${status}).`,
    updateNetworkError: 'Network error while checking for updates.',
    updateNetworkChanged:
      'Network connection changed during download. Retry or download from GitHub.',
    updateProxyFailed:
      'Could not connect through the configured default proxy. Check Network settings.',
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
    settingsTitle: 'Settings',
    settingsDescription: 'Manage security, Network Routes, encrypted backups, and updates.',
    tabSecurity: 'Security',
    tabNetwork: 'Network',
    tabBackupUpdates: 'Backup & Updates',
    autoLockHeading: 'Auto-Lock',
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
    localeOverrideLabel: 'Locale override (Accept-Language)',
    timezoneOverrideLabel: 'Timezone override (IANA)',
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
    homeButton: 'Home',
    homeTitle: 'Home',
    homeSubtitle: 'Jump back into your accounts or add a new isolated Platform session.',
    yourAccountsHeading: 'Your Accounts',
    unreadCountLabel: (count) => `${count} unread`,
    navBackAria: 'Back',
    navForwardAria: 'Forward',
    navReloadAria: 'Reload',
    copySelectionButton: 'Copy',
    pageMediaButton: 'Media',
    mediaModalTitle: 'Page Media Downloads',
    mediaModalDescription:
      'Media loaded during normal browsing in this profile (RAM-only; no injected scripts).',
    mediaFilterAll: 'All',
    mediaFilterVideo: 'Video',
    mediaFilterImage: 'Image',
    mediaFilterAudio: 'Audio',
    mediaEmpty: 'No media captured yet on this profile. Scroll or play a video, then reopen this list.',
    mediaClearButton: 'Clear list',
    mediaDownloadButton: 'Save',
    mediaDownloading: 'Downloading...',
    mediaSavedSuccess: 'File saved successfully.',
    mediaDownloadFailed: 'Failed to download media.',
    mediaCopyLinkButton: 'Copy link',
    mediaPreviewButton: 'Preview',
    mediaHidePreviewButton: 'Hide preview',
    mediaPreviewLoading: 'Loading preview...',
    mediaPreviewTooLarge: 'Too large to preview inline; use Save instead.',
    mediaPreviewUnavailable: 'Preview is unavailable for this item.',
    mediaSourceCopyTitle: 'Copy source page URL',
    mediaRelativeNow: 'Just now',
    mediaRelativeSeconds: (seconds) => `${seconds}s ago`,
    mediaRelativeMinutes: (minutes) => `${minutes}m ago`,
    mediaRelativeHours: (hours) => `${hours}h ago`,
    sidebarAccountsHeading: 'Accounts',
    sidebarNoAccounts: 'No accounts yet. Pick a Platform to open your first isolated session.',
    sidebarSettingsHeading: 'Manage',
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
    statusUnlocked: 'Encrypted & unlocked',
    statusLocalOnly: '100% local · Zero telemetry',
    welcomeTitle: 'Add or select an Account Profile',
    welcomeSubtitle:
      'Each Platform opens its official web app inside an isolated Chromium session with no injected scripts or random fingerprint spoofing.',
    supportedPlatformsHeading: 'Supported Platforms',
    platformCategories: {
      instagram: 'Social network',
      facebook: 'Social network',
      whatsapp: 'Messaging',
      x: 'Microblog',
      telegram: 'Messaging',
      bale: 'Messaging',
      eitaa: 'Messaging',
      reddit: 'Communities'
    },
    nextStepHint: 'Instant Strict Lock shortcut:',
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

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`
  }
  return `${Math.round(bytes)} B`
}

export function formatUpdateProgressMeta(progress: {
  transferred?: number
  total?: number
  bytesPerSecond?: number
}): string | null {
  const parts: string[] = []
  if (
    progress.transferred !== undefined &&
    progress.total !== undefined &&
    progress.total > 0
  ) {
    parts.push(`${formatBytes(progress.transferred)} / ${formatBytes(progress.total)}`)
  }
  if (progress.bytesPerSecond !== undefined && progress.bytesPerSecond > 0) {
    parts.push(`${formatBytes(progress.bytesPerSecond)}/s`)
  }
  return parts.length > 0 ? parts.join(' · ') : null
}

export function localizeUpdateError(message: string, t: UiCopy): string {
  const normalized = message.trim()
  if (/no published release found/i.test(normalized)) {
    return t.updateNoReleaseYet
  }
  if (
    /ERR_NETWORK_CHANGED|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|ERR_CONNECTION_ABORTED|ERR_TIMED_OUT|ERR_INTERNET_DISCONNECTED/i.test(
      normalized
    )
  ) {
    return t.updateNetworkChanged
  }
  if (/ERR_PROXY_CONNECTION_FAILED|ERR_TUNNEL_CONNECTION_FAILED|ERR_SOCKS_CONNECTION_FAILED/i.test(normalized)) {
    return t.updateProxyFailed
  }
  const statusMatch = /^Release check failed \((\d+)\)$/i.exec(normalized)
  if (statusMatch) {
    return t.updateCheckFailed(statusMatch[1])
  }
  if (/network error|fetch failed|enotfound|econnrefused|etimedout/i.test(normalized)) {
    return t.updateNetworkError
  }
  return normalized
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
