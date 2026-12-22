/**
 * Strips only the `Electron/<version>` and app-name tokens from Chromium's
 * genuine User-Agent string so embedded sessions present as standard desktop
 * Chrome without randomized or mismatched OS/version spoofing.
 */
export function sanitizeUserAgent(rawUserAgent: string, appName = 'Socialize'): string {
  const escapedApp = appName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const cleaned = rawUserAgent
    .replace(/\s*Electron\/[^\s]+/gi, '')
    .replace(new RegExp(`\\s*${escapedApp}\\/[^\\s]+`, 'gi'), '')
    .replace(/\s{2,}/g, ' ')
    .trim()

  return cleaned
}
