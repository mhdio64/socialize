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
