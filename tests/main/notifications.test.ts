import { describe, expect, it, vi } from 'vitest'
import {
  NotificationCoordinator,
  formatNotificationPayload,
  parseUnreadCountFromTitle
} from '../../src/main/notifications/notification-manager'

describe('NotificationCoordinator & Privacy Mode', () => {
  it('parses unread counts from official web page titles', () => {
    expect(parseUnreadCountFromTitle('(3) WhatsApp')).toBe(3)
    expect(parseUnreadCountFromTitle('[12] Telegram')).toBe(12)
    expect(parseUnreadCountFromTitle('Instagram')).toBe(0)
    expect(parseUnreadCountFromTitle('')).toBe(0)
  })

  it('redacts sender names and message bodies in Privacy Mode', () => {
    expect(
      formatNotificationPayload({
        profileLabel: 'Personal WA',
        platformName: 'WhatsApp',
        title: 'Ali',
        body: 'Meet me at 5pm',
        privacyMode: true,
        locale: 'en'
      })
    ).toEqual({
      title: 'New message',
      body: 'You have new activity in Socialize.'
    })

    expect(
      formatNotificationPayload({
        profileLabel: 'Personal WA',
        platformName: 'WhatsApp',
        title: 'Ali',
        body: 'Meet me at 5pm',
        privacyMode: false,
        locale: 'en'
      })
    ).toEqual({
      title: 'Personal WA · Ali',
      body: 'Meet me at 5pm'
    })
  })

  it('pauses notifications and clears unread badges immediately on Strict Lock', () => {
    let unlocked = true
    let privacyMode = true
    const osNotify = vi.fn()
    const badgeUpdate = vi.fn()

    const coordinator = new NotificationCoordinator({
      isUnlocked: () => unlocked,
      getPrivacyMode: () => privacyMode,
      getLocale: () => 'en',
      showOsNotification: osNotify,
      onBadgesChanged: badgeUpdate
    })

    expect(coordinator.updateUnreadFromTitle('p1', '(4) Telegram')).toBe(4)
    expect(coordinator.getCounts()).toEqual({ p1: 4 })
    expect(badgeUpdate).toHaveBeenLastCalledWith({ p1: 4 })

    expect(
      coordinator.notifyActivity({
        profileId: 'p1',
        profileLabel: 'Main TG',
        platformName: 'Telegram',
        title: 'Secret Sender',
        body: 'Secret Text'
      })
    ).toBe(true)
    expect(osNotify).toHaveBeenLastCalledWith(
      { title: 'New message', body: 'You have new activity in Socialize.' },
      'p1'
    )

    // Strict Lock clears badges and blocks all notifications.
    unlocked = false
    coordinator.clearAll()
    expect(coordinator.getCounts()).toEqual({})
    expect(badgeUpdate).toHaveBeenLastCalledWith({})
    expect(coordinator.updateUnreadFromTitle('p1', '(9) Telegram')).toBe(0)
    expect(
      coordinator.notifyActivity({
        profileId: 'p1',
        profileLabel: 'Main TG',
        platformName: 'Telegram',
        title: 'Secret Sender',
        body: 'Secret Text'
      })
    ).toBe(false)
    expect(osNotify).toHaveBeenCalledTimes(1)
  })
})
