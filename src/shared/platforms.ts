import type { PlatformId, TelegramClientVariant } from './types'

export interface PlatformDescriptor {
  id: PlatformId
  nameEn: string
  nameFa: string
  url: string
  accent: string
  telegramUrls?: Record<TelegramClientVariant, string>
}

export const SUPPORTED_PLATFORMS: readonly PlatformDescriptor[] = [
  {
    id: 'instagram',
    nameEn: 'Instagram',
    nameFa: 'اینستاگرام',
    url: 'https://www.instagram.com/',
    accent: '#E1306C'
  },
  {
    id: 'facebook',
    nameEn: 'Facebook',
    nameFa: 'فیسبوک',
    url: 'https://www.facebook.com/',
    accent: '#1877F2'
  },
  {
    id: 'whatsapp',
    nameEn: 'WhatsApp',
    nameFa: 'واتساپ',
    url: 'https://web.whatsapp.com/',
    accent: '#25D366'
  },
  {
    id: 'x',
    nameEn: 'X',
    nameFa: 'ایکس (X)',
    url: 'https://x.com/',
    accent: '#111827'
  },
  {
    id: 'telegram',
    nameEn: 'Telegram',
    nameFa: 'تلگرام',
    url: 'https://web.telegram.org/k/',
    accent: '#26A5E4',
    telegramUrls: {
      webk: 'https://web.telegram.org/k/',
      weba: 'https://web.telegram.org/a/'
    }
  },
  {
    id: 'bale',
    nameEn: 'Bale',
    nameFa: 'بله',
    url: 'https://web.bale.ai/',
    accent: '#00B894'
  },
  {
    id: 'eitaa',
    nameEn: 'Eitaa',
    nameFa: 'ایتا',
    url: 'https://web.eitaa.com/',
    accent: '#EE6C27'
  },
  {
    id: 'reddit',
    nameEn: 'Reddit',
    nameFa: 'ردیت',
    url: 'https://www.reddit.com/',
    accent: '#FF4500'
  }
] as const

export function getPlatformDescriptor(platform: PlatformId): PlatformDescriptor {
  const found = SUPPORTED_PLATFORMS.find((item) => item.id === platform)
  if (!found) {
    throw new Error(`Unsupported platform: ${platform}`)
  }
  return found
}

export function resolvePlatformUrl(
  platform: PlatformId,
  telegramVariant: TelegramClientVariant = 'webk'
): string {
  const descriptor = getPlatformDescriptor(platform)
  if (platform === 'telegram' && descriptor.telegramUrls) {
    return descriptor.telegramUrls[telegramVariant]
  }
  return descriptor.url
}
