export type LockReason = 'manual' | 'idle' | 'sleep' | 'quit'

export interface AutoLockControllerOptions {
  getIdleSeconds: () => number
  getIdleTimeoutMinutes: () => number
  isUnlocked: () => boolean
  onLock: (reason: LockReason) => Promise<void> | void
  pollIntervalMs?: number
  setIntervalFn?: (cb: () => void, ms: number) => ReturnType<typeof setInterval>
  clearIntervalFn?: (handle: ReturnType<typeof setInterval>) => void
}

/**
 * Coordinates automatic Strict Lock triggers from user idle time, OS
 * sleep/suspend/screen-lock signals, and manual lock shortcuts.
 */
export class AutoLockController {
  private readonly getIdleSeconds: () => number
  private readonly getIdleTimeoutMinutes: () => number
  private readonly isUnlocked: () => boolean
  private readonly onLock: (reason: LockReason) => Promise<void> | void
  private readonly pollIntervalMs: number
  private readonly setIntervalFn: (cb: () => void, ms: number) => ReturnType<typeof setInterval>
  private readonly clearIntervalFn: (handle: ReturnType<typeof setInterval>) => void

  private timer: ReturnType<typeof setInterval> | null = null
  private locking = false

  constructor(options: AutoLockControllerOptions) {
    this.getIdleSeconds = options.getIdleSeconds
    this.getIdleTimeoutMinutes = options.getIdleTimeoutMinutes
    this.isUnlocked = options.isUnlocked
    this.onLock = options.onLock
    this.pollIntervalMs = options.pollIntervalMs ?? 5_000
    this.setIntervalFn = options.setIntervalFn ?? ((cb, ms) => setInterval(cb, ms))
    this.clearIntervalFn = options.clearIntervalFn ?? ((handle) => clearInterval(handle))
  }

  start(): void {
    if (this.timer) return
    this.timer = this.setIntervalFn(() => {
      void this.checkIdle()
    }, this.pollIntervalMs)
  }

  stop(): void {
    if (!this.timer) return
    this.clearIntervalFn(this.timer)
    this.timer = null
  }

  async checkIdle(): Promise<boolean> {
    if (!this.isUnlocked() || this.locking) return false
    const timeoutMinutes = this.getIdleTimeoutMinutes()
    if (timeoutMinutes <= 0) return false
    if (this.getIdleSeconds() >= timeoutMinutes * 60) {
      await this.trigger('idle')
      return true
    }
    return false
  }

  async trigger(reason: LockReason): Promise<void> {
    if (this.locking || !this.isUnlocked()) return
    this.locking = true
    try {
      await this.onLock(reason)
    } finally {
      this.locking = false
    }
  }
}
