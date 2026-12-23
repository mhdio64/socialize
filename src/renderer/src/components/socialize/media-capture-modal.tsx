import { useEffect, useState } from 'react'
import {
  RiCheckLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiDownload2Line,
  RiEyeLine,
  RiFileCopyLine,
  RiImageLine,
  RiLinkM,
  RiMusic2Line,
  RiPlayLine,
  RiTimeLine,
  RiVideoLine
} from '@remixicon/react'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/base/modal/modal'
import { Button } from '@/components/base/buttons/button'
import { Chip } from '@/components/base/badges/chip'
import { Spinner } from '@/components/base/spinner/spinner'
import { cx } from '@/utils/cx'
import type { CapturedMediaItem, CapturedMediaKind } from '@shared/types'
import { type UiCopy, formatBytes } from '../../lib/i18n'

interface MediaCaptureModalProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  profileId: string | null
  profileLabel?: string
  t: UiCopy
}

type MediaFilter = 'all' | CapturedMediaKind

interface PreviewState {
  status: 'loading' | 'ready' | 'too-large' | 'error'
  dataUrl?: string
}

function formatSourceSummary(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl)
    const path = parsed.pathname === '/' ? '' : parsed.pathname
    const combined = `${parsed.hostname}${path}`
    return combined.length > 52 ? `${combined.slice(0, 49)}...` : combined
  } catch {
    return rawUrl.slice(0, 52)
  }
}

function formatCapturedTimestamp(capturedAt: number, now: number, t: UiCopy): {
  relative: string
  exact: string
} {
  const diffSec = Math.max(0, Math.floor((now - capturedAt) / 1000))
  let relative = t.mediaRelativeNow
  if (diffSec >= 3600) {
    relative = t.mediaRelativeHours(Math.floor(diffSec / 3600))
  } else if (diffSec >= 60) {
    relative = t.mediaRelativeMinutes(Math.floor(diffSec / 60))
  } else if (diffSec >= 5) {
    relative = t.mediaRelativeSeconds(diffSec)
  }

  const date = new Date(capturedAt)
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  const ss = String(date.getSeconds()).padStart(2, '0')
  return { relative, exact: `${hh}:${mm}:${ss}` }
}

export function MediaCaptureModal({
  isOpen,
  onOpenChange,
  profileId,
  profileLabel,
  t
}: MediaCaptureModalProps) {
  const [items, setItems] = useState<CapturedMediaItem[]>([])
  const [filter, setFilter] = useState<MediaFilter>('all')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [copiedSourceId, setCopiedSourceId] = useState<string | null>(null)
  const [previews, setPreviews] = useState<Record<string, PreviewState>>({})
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [nowTs, setNowTs] = useState<number>(() => Date.now())
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    if (!isOpen || !profileId) {
      setPreviews({})
      setExpandedId(null)
      return
    }
    let cancelled = false
    setFilter('all')
    setStatus(null)
    setBusyId(null)
    setPreviews({})
    setExpandedId(null)
    setNowTs(Date.now())

    void window.socialize.listCapturedMedia(profileId).then(async (res) => {
      if (cancelled || !res.ok) return
      const loaded = res.data
      setItems(loaded)

      // Auto-fetch image thumbnails through the Account Profile's isolated session
      // with bounded concurrency so we never burst CDN requests.
      const images = loaded.filter((item) => item.kind === 'image')
      const queue = [...images]
      const workerCount = Math.min(3, queue.length)
      const workers = Array.from({ length: workerCount }, async () => {
        while (!cancelled && queue.length > 0) {
          const item = queue.shift()
          if (!item) break
          setPreviews((prev) => ({
            ...prev,
            [item.id]: { status: 'loading' }
          }))
          const previewRes = await window.socialize.getCapturedMediaPreview(profileId, item.id)
          if (cancelled) return
          if (previewRes.ok && previewRes.data.available && previewRes.data.dataUrl) {
            setPreviews((prev) => ({
              ...prev,
              [item.id]: { status: 'ready', dataUrl: previewRes.data.dataUrl }
            }))
          } else if (previewRes.ok && previewRes.data.reason === 'too-large') {
            setPreviews((prev) => ({
              ...prev,
              [item.id]: { status: 'too-large' }
            }))
          } else {
            setPreviews((prev) => ({
              ...prev,
              [item.id]: { status: 'error' }
            }))
          }
        }
      })
      await Promise.all(workers)
    })

    return () => {
      cancelled = true
    }
  }, [isOpen, profileId])

  const filtered = filter === 'all' ? items : items.filter((item) => item.kind === filter)

  const handleDownload = async (item: CapturedMediaItem) => {
    if (!profileId) return
    setBusyId(item.id)
    setStatus(null)
    try {
      const res = await window.socialize.downloadCapturedMedia(profileId, item.id)
      if (!res.ok) {
        setStatus({ kind: 'error', text: t.mediaDownloadFailed })
      } else if (res.data.saved) {
        setStatus({ kind: 'success', text: t.mediaSavedSuccess })
      }
    } finally {
      setBusyId(null)
    }
  }

  const handleTogglePreview = async (item: CapturedMediaItem) => {
    if (!profileId) return
    if (expandedId === item.id) {
      setExpandedId(null)
      return
    }
    setExpandedId(item.id)
    const current = previews[item.id]
    if (current?.status === 'ready' || current?.status === 'loading') return

    setPreviews((prev) => ({
      ...prev,
      [item.id]: { status: 'loading' }
    }))
    const res = await window.socialize.getCapturedMediaPreview(profileId, item.id)
    if (res.ok && res.data.available && res.data.dataUrl) {
      setPreviews((prev) => ({
        ...prev,
        [item.id]: { status: 'ready', dataUrl: res.data.dataUrl }
      }))
    } else if (res.ok && res.data.reason === 'too-large') {
      setPreviews((prev) => ({
        ...prev,
        [item.id]: { status: 'too-large' }
      }))
    } else {
      setPreviews((prev) => ({
        ...prev,
        [item.id]: { status: 'error' }
      }))
    }
  }

  const handleCopyText = async (
    value: string,
    id: string,
    setter: (next: string | null) => void
  ) => {
    try {
      await navigator.clipboard.writeText(value)
      setter(id)
      setTimeout(() => {
        setter(null)
      }, 1500)
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  }

  const handleClear = async () => {
    if (!profileId) return
    const res = await window.socialize.clearCapturedMedia(profileId)
    if (res.ok) {
      setItems([])
      setPreviews({})
      setExpandedId(null)
      setStatus(null)
    }
  }

  const filters: Array<{ id: MediaFilter; label: string }> = [
    { id: 'all', label: t.mediaFilterAll },
    { id: 'video', label: t.mediaFilterVideo },
    { id: 'image', label: t.mediaFilterImage },
    { id: 'audio', label: t.mediaFilterAudio }
  ]

  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange} size="xl">
      <ModalHeader
        title={profileLabel ? `${t.mediaModalTitle} — ${profileLabel}` : t.mediaModalTitle}
        description={t.mediaModalDescription}
        icon={RiDownload2Line}
        closeLabel={t.closeLabel}
      />
      <ModalBody className="flex flex-col gap-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {filters.map((entry) => {
            const count =
              entry.id === 'all'
                ? items.length
                : items.filter((item) => item.kind === entry.id).length
            const active = filter === entry.id
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setFilter(entry.id)}
                className={cx(
                  'flex items-center gap-1.5 rounded-full border px-3 py-1 text-caption-1-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer',
                  active
                    ? 'border-accent-500/40 bg-accent-500/10 text-text-primary'
                    : 'border-separator-border bg-background-secondary-default text-text-secondary hover:text-text-primary'
                )}
              >
                <span>{entry.label}</span>
                <span className="tabular-nums text-text-tertiary">{count}</span>
              </button>
            )
          })}
        </div>

        {status && (
          <p
            role={status.kind === 'error' ? 'alert' : 'status'}
            className={cx(
              'rounded-xl border border-separator-border px-3 py-2 text-body-2-medium',
              status.kind === 'error'
                ? 'bg-notification-error-background/40 text-text-error-primary'
                : 'bg-status-lime-background/60 text-status-lime-text'
            )}
          >
            {status.text}
          </p>
        )}

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-separator-border bg-background-secondary-default p-6 text-center text-body-2-regular text-text-secondary">
            {t.mediaEmpty}
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {filtered.map((item) => {
              const Icon =
                item.kind === 'video'
                  ? RiVideoLine
                  : item.kind === 'audio'
                    ? RiMusic2Line
                    : RiImageLine
              const isBusy = busyId === item.id
              const preview = previews[item.id]
              const isExpanded = expandedId === item.id
              const sourceUrl = item.pageUrl || item.referrer
              const timestamp = formatCapturedTimestamp(item.capturedAt, nowTs, t)

              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-2xl border border-separator-border bg-background-secondary-default p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-nowrap">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleTogglePreview(item)}
                        aria-label={isExpanded ? t.mediaHidePreviewButton : t.mediaPreviewButton}
                        className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-separator-border bg-background-primary-default text-foreground-icon-secondary transition-opacity hover:opacity-90 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer"
                      >
                        {item.kind === 'image' && preview?.status === 'ready' && preview.dataUrl ? (
                          <img
                            src={preview.dataUrl}
                            alt={item.filename}
                            className="size-full object-cover"
                          />
                        ) : item.kind === 'image' && preview?.status === 'loading' ? (
                          <Spinner className="size-4 text-accent-500" />
                        ) : (
                          <Icon className="size-6" aria-hidden />
                        )}
                      </button>

                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <p className="truncate text-body-2-medium text-text-primary">
                          <bdi dir="ltr">{item.filename}</bdi>
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-caption-1-medium text-text-tertiary">
                          <Chip variant="caption" color="soft" className="px-1.5 py-0">
                            <bdi dir="ltr">{item.mimeType}</bdi>
                          </Chip>
                          <bdi dir="ltr" className="tabular-nums">
                            {formatBytes(item.contentLength)}
                          </bdi>
                          <span className="inline-flex items-center gap-1">
                            <RiTimeLine className="size-3.5 shrink-0" aria-hidden />
                            <span>{timestamp.relative}</span>
                            <bdi dir="ltr" className="tabular-nums">
                              ({timestamp.exact})
                            </bdi>
                          </span>
                        </div>
                        {sourceUrl && (
                          <button
                            type="button"
                            title={t.mediaSourceCopyTitle}
                            onClick={() => void handleCopyText(sourceUrl, item.id, setCopiedSourceId)}
                            className="inline-flex w-fit max-w-full items-center gap-1 rounded-md text-caption-1-medium text-text-secondary transition-colors hover:text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer"
                          >
                            {copiedSourceId === item.id ? (
                              <RiCheckLine className="size-3.5 shrink-0 text-status-lime-text" aria-hidden />
                            ) : (
                              <RiLinkM className="size-3.5 shrink-0" aria-hidden />
                            )}
                            <span className="truncate">
                              <bdi dir="ltr">{formatSourceSummary(sourceUrl)}</bdi>
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        leadingIcon={
                          isExpanded
                            ? RiCloseLine
                            : item.kind === 'image'
                              ? RiEyeLine
                              : RiPlayLine
                        }
                        onClick={() => void handleTogglePreview(item)}
                      >
                        {isExpanded ? t.mediaHidePreviewButton : t.mediaPreviewButton}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        leadingIcon={copiedId === item.id ? RiCheckLine : RiFileCopyLine}
                        onClick={() => void handleCopyText(item.url, item.id, setCopiedId)}
                      >
                        {copiedId === item.id ? t.copied : t.mediaCopyLinkButton}
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="xs"
                        leadingIcon={RiDownload2Line}
                        disabled={isBusy}
                        onClick={() => void handleDownload(item)}
                      >
                        {isBusy ? t.mediaDownloading : t.mediaDownloadButton}
                      </Button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="overflow-hidden rounded-xl border border-separator-border bg-background-primary-default p-2">
                      {preview?.status === 'loading' ? (
                        <div className="flex items-center justify-center gap-2 py-6 text-body-2-regular text-text-secondary">
                          <Spinner className="size-4 text-accent-500" />
                          <span>{t.mediaPreviewLoading}</span>
                        </div>
                      ) : preview?.status === 'ready' && preview.dataUrl ? (
                        item.kind === 'image' ? (
                          <img
                            src={preview.dataUrl}
                            alt={item.filename}
                            className="mx-auto max-h-72 rounded-lg object-contain"
                          />
                        ) : item.kind === 'video' ? (
                          <video
                            src={preview.dataUrl}
                            controls
                            playsInline
                            className="mx-auto max-h-64 w-full rounded-lg bg-background-tertiary-default"
                          />
                        ) : (
                          <audio src={preview.dataUrl} controls className="w-full" />
                        )
                      ) : (
                        <p className="py-4 text-center text-body-2-regular text-text-secondary">
                          {preview?.status === 'too-large'
                            ? t.mediaPreviewTooLarge
                            : t.mediaPreviewUnavailable}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </ModalBody>
      <ModalFooter className="border-t border-separator-border pt-3 sm:justify-between">
        <Button
          type="button"
          variant="secondary"
          leadingIcon={RiDeleteBinLine}
          disabled={items.length === 0}
          onClick={() => void handleClear()}
        >
          {t.mediaClearButton}
        </Button>
        <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
          {t.closeLabel}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
