import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Play } from 'lucide-react'
import { customerReviewApi } from '~/apis/customer/customerReviewApi'
import { Button } from '~/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '~/components/ui/dialog'
import ResourceFeedback from '~/components/ResourceFeedback/ResourceFeedback'
import { getApiError } from '~/utils/http/apiError'

function VideoPlayer({ reviewId, path, label, onRetry }) {
  const [result, setResult] = useState(null)
  useEffect(() => {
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
  }, [reviewId, path])
  return !result || result.error ? (
    <ResourceFeedback
      loading={!result}
      error={result?.error}
      retry={onRetry}
    />
  ) : (
    <video
      src={result.source}
      controls
      autoPlay
      playsInline
      aria-label={label}
      className="max-h-[65dvh] w-full rounded-xl bg-black object-contain"
      onError={() => setResult({ error: 'customerReviews.videoUnavailable' })}
    />
  )
}

export default function FeedbackVideo({ reviewId, path, index }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const label = t('customerReviews.video', { number: index + 1 })
  return (
    <>
      <Button
        variant="outline"
        className="size-16 shrink-0 rounded-xl border-primary/20 bg-primary/10 p-0 text-primary"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Play
          className="size-7 fill-current"
          aria-hidden="true"
        />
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
              <VideoPlayer
                key={attempt}
                reviewId={reviewId}
                path={path}
                label={label}
                onRetry={() => setAttempt(value => value + 1)}
              />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
