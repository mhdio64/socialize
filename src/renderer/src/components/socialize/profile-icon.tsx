import {
  RiChat3Line,
  RiFacebookCircleLine,
  RiInstagramLine,
  RiRedditLine,
  RiSendPlaneLine,
  RiTelegram2Line,
  RiTwitterXLine,
  RiWhatsappLine
} from '@remixicon/react'
import type { PlatformId } from '@shared/types'
import { cx } from '@/utils/cx'

const ICON_MAP = {
  instagram: RiInstagramLine,
  facebook: RiFacebookCircleLine,
  whatsapp: RiWhatsappLine,
  x: RiTwitterXLine,
  telegram: RiTelegram2Line,
  bale: RiChat3Line,
  eitaa: RiSendPlaneLine,
  reddit: RiRedditLine
} as const

// Semantic BoardUI status ramps keep light and dark modes automatically balanced.
export const PLATFORM_TONE_CLASSES: Record<PlatformId, string> = {
  instagram: 'bg-status-rose-background text-status-rose-text',
  facebook: 'bg-status-blue-background text-status-blue-text',
  whatsapp: 'bg-status-lime-background text-status-lime-text',
  x: 'bg-background-tertiary-default text-text-primary',
  telegram: 'bg-status-cyan-background text-status-cyan-text',
  bale: 'bg-status-cyan-background text-status-cyan-text',
  eitaa: 'bg-status-orange-background text-status-orange-text',
  reddit: 'bg-status-orange-background text-status-orange-text'
}

export function PlatformIcon({
  platform,
  className
}: {
  platform: PlatformId
  className?: string
}) {
  const Icon = ICON_MAP[platform]
  return <Icon className={cx('size-4', className)} aria-hidden />
}

export function PlatformBadge({
  platform,
  size = 'md'
}: {
  platform: PlatformId
  size?: 'sm' | 'md'
}) {
  return (
    <span
      className={cx(
        'flex shrink-0 items-center justify-center rounded-xl',
        size === 'sm' ? 'size-8' : 'size-10',
        PLATFORM_TONE_CLASSES[platform]
      )}
    >
      <PlatformIcon platform={platform} className={size === 'sm' ? 'size-4' : 'size-5'} />
    </span>
  )
}
