import type { Locale } from '@shared/types'

export interface FormattedNotification {
  title: string
  body: string
}

/**
 * Extracts standard unread counters such as "(3) WhatsApp" or "[12] Telegram"
 * directly from the page title, without injecting scripts into platform DOMs.
 */
export function parseUnreadCountFromTitle(title: string): number {
  const match = title.match(/^\s*[([（](\d{1,5})[)\]）]/)
  if (!match) return 0
  const count = Number.parseInt(match[1], 10)
  return Number.isFinite(count) && count > 0 ? count : 0
}

/**
 * Formats an OS desktop notification, redacting sender names and message body
 * previews whenever Privacy Mode is enabled.
 */
export function formatNotificationPayload(options: {
  profileLabel: string
  platformName: string
  title: string
  body: string
  privacyMode: boolean
  locale: Locale
}): FormattedNotification {
  if (options.privacyMode) {
    return options.locale === 'fa'
      ? {
          title: 'پیام جدید',
          body: 'فعالیت جدیدی در یکی از اکانت‌ها دارید.'
        }
      : {
          title: 'New message',
          body: 'You have new activity in Socialize.'
        }
  }

  return {
    title: options.title
      ? `${options.profileLabel} · ${options.title}`
      : `${options.profileLabel} (${options.platformName})`,
    body: options.body || options.platformName
  }
}

export interface NotificationCoordinatorOptions {
  isUnlocked: () => boolean
  getPrivacyMode: () => boolean
  getLocale: () => Locale
  showOsNotification: (payload: FormattedNotification, profileId: string) => void
  onBadgesChanged: (counts: Record<string, number>) => void
}

/**
 * Manages unlocked-only OS notifications and sidebar unread badge totals.
 * Immediately suppresses alerts and clears unread state when Strict Lock fires.
 */
export class NotificationCoordinator {
  private readonly options: NotificationCoordinatorOptions
  private counts = new Map<string, number>()

  constructor(options: NotificationCoordinatorOptions) {
    this.options = options
  }

  updateUnreadFromTitle(profileId: string, pageTitle: string): number {
    if (!this.options.isUnlocked()) return 0
    const count = parseUnreadCountFromTitle(pageTitle)
    const previous = this.counts.get(profileId) ?? 0
    if (count === previous) return count

    if (count > 0) {
      this.counts.set(profileId, count)
    } else {
      this.counts.delete(profileId)
    }
    this.options.onBadgesChanged(this.getCounts())
    return count
  }

  notifyActivity(input: {
    profileId: string
    profileLabel: string
    platformName: string
    title: string
    body: string
  }): boolean {
    if (!this.options.isUnlocked()) return false
    const payload = formatNotificationPayload({
      profileLabel: input.profileLabel,
      platformName: input.platformName,
      title: input.title,
      body: input.body,
      privacyMode: this.options.getPrivacyMode(),
      locale: this.options.getLocale()
    })
    this.options.showOsNotification(payload, input.profileId)
    return true
  }

  getCounts(): Record<string, number> {
    if (!this.options.isUnlocked()) return {}
    const out: Record<string, number> = {}
    for (const [id, count] of this.counts.entries()) {
      out[id] = count
    }
    return out
  }

  clearProfile(profileId: string): void {
    if (this.counts.delete(profileId)) {
      this.options.onBadgesChanged(this.getCounts())
    }
  }

  clearAll(): void {
    if (this.counts.size === 0) return
    this.counts.clear()
    this.options.onBadgesChanged({})
  }
}
