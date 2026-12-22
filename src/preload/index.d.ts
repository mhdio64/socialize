import type { SocializeBridge } from '@shared/types'

declare global {
  interface Window {
    socialize: SocializeBridge
  }
}

export {}
