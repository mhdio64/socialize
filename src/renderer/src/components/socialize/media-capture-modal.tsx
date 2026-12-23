import { useEffect, useState } from 'react'
import {
  RiCheckLine,
  RiDeleteBinLine,
  RiDownload2Line,
  RiFileCopyLine,
  RiImageLine,
  RiMusic2Line,
  RiVideoLine
} from '@remixicon/react'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/base/modal/modal'
import { Button } from '@/components/base/buttons/button'
import { Chip } from '@/components/base/badges/chip'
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
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    if (!isOpen || !profileId) return
    setFilter('all')
    setStatus(null)
    setBusyId(null)
    void window.socialize.listCapturedMedia(profileId).then((res) => {
      if (res.ok) setItems(res.data)
    })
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

  const handleCopyLink = async (item: CapturedMediaItem) => {
    try {
      await navigator.clipboard.writeText(item.url)
      setCopiedId(item.id)
      setTimeout(() => {
        setCopiedId((current) => (current === item.id ? null : current))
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
    <Modal isOpen={isOpen} onOpenChange={onOpenChange} size="lg">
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
          <div className="flex flex-col gap-2">
            {filtered.map((item) => {
              const Icon =
                item.kind === 'video'
                  ? RiVideoLine
                  : item.kind === 'audio'
                    ? RiMusic2Line
                    : RiImageLine
              const isBusy = busyId === item.id
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-separator-border bg-background-secondary-default p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-background-primary-default text-foreground-icon-secondary">
                      <Icon className="size-4.5" aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-body-2-medium text-text-primary">
                        <bdi dir="ltr">{item.filename}</bdi>
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-caption-1-medium text-text-tertiary">
                        <Chip variant="caption" color="soft" className="px-1.5 py-0">
                          <bdi dir="ltr">{item.mimeType}</bdi>
                        </Chip>
                        <bdi dir="ltr" className="tabular-nums">
                          {formatBytes(item.contentLength)}
                        </bdi>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      leadingIcon={copiedId === item.id ? RiCheckLine : RiFileCopyLine}
                      onClick={() => void handleCopyLink(item)}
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
