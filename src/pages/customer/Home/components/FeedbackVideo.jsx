import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Play } from 'lucide-react'
import { customerReviewApi } from '~/apis/customer/customerReviewApi'
import { Button } from '~/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '~/components/ui/dialog'
import ResourceFeedback from '~/components/ResourceFeedback/ResourceFeedback'
import { getApiError } from '~/utils/http/apiError'

export default function FeedbackVideo({ reviewId, path, index }) {
  const { t } = useTranslation()
  const button = useRef(null)
  const [visible, setVisible] = useState(false)
  const [open, setOpen] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)
  const [playbackError, setPlaybackError] = useState(false)
  const label = t('customerReviews.video', { number: index + 1 })
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setVisible(true)
        observer.disconnect()
      }
    }, { rootMargin: '120px' })
    observer.observe(button.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!visible) {
      return
    }
    const controller = new AbortController()
    let source
    customerReviewApi.video(reviewId, path, controller.signal).then(blob => {
      if (!controller.signal.aborted) {
        source = URL.createObjectURL(blob)
        setResult({ source })
      }
    }).catch(error => {
      if (!controller.signal.aborted) {
        setResult({ error: getApiError(error) })
      }
    })
    return () => {
      controller.abort()
      if (source) {
        URL.revokeObjectURL(source)
      }
    }
  }, [visible, reviewId, path, attempt])
  const retry = () => {
    setResult(null)
    setPlaybackError(false)
    setAttempt(value => value + 1)
  }
  return (
    <>
      <Button
        ref={button}
        variant="outline"
        className="relative size-16 shrink-0 overflow-hidden rounded-xl border-primary/20 bg-primary/10 p-0 text-primary"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => {
          setVisible(true)
          setPlaybackError(false)
          setOpen(true)
        }}
      >
        {result?.source && (
          <video
            src={result.source}
            muted
            playsInline
            preload="auto"
            aria-hidden="true"
            tabIndex={-1}
            className="pointer-events-none absolute inset-0 size-full object-cover"
            onLoadedMetadata={event => {
              const video = event.currentTarget
              if (Number.isFinite(video.duration) && video.duration > 0) {
                video.currentTime = Math.min(.05, video.duration / 2)
              }
            }}
          />
        )}
        <span className="pointer-events-none relative grid size-8 place-items-center rounded-full bg-black/50 text-white shadow-sm">
          <Play
            className="size-5 fill-current"
            aria-hidden="true"
          />
        </span>
      </Button>
      {open && (
        <Dialog
          open
          onOpenChange={setOpen}
        >
          <DialogContent
            closeLabel="common.close"
            className="max-w-3xl"
          >
            <DialogHeader>
              <DialogTitle>
                {label}
              </DialogTitle>
            </DialogHeader>
            <div className="mt-4">
              {!result || result.error || playbackError ? (
                <ResourceFeedback
                  loading={!result}
                  error={playbackError ? 'customerReviews.videoUnavailable' : result?.error}
                  retry={retry}
                />
              ) : (
                <video
                  src={result.source}
                  controls
                  autoPlay
                  playsInline
                  aria-label={label}
                  className="max-h-[65dvh] w-full rounded-xl bg-black object-contain"
                  onError={() => setPlaybackError(true)}
                />
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
