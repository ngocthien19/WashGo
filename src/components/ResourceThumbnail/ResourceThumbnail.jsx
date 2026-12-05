import { useState } from 'react'
import { Image } from 'lucide-react'
import { getImageUrl } from '~/utils/format/formats'
import { cn } from '~/lib/utils'
import { getUniqueImageUrls } from '~/utils/media/images'

export default function ResourceThumbnail({ urls = [], name, icon: Icon = Image, className, loading = 'eager' }) {
  const [failed, setFailed] = useState(null)
  const images = getUniqueImageUrls(urls)
  const url = images[0]
  const src = url ? getImageUrl(url) : null
  return (
    <span className={cn('grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-primary/10 bg-primary/5 text-primary', className)}>
      {src && failed !== src ? (
        <img
          src={src}
          alt={name}
          loading={loading}
          decoding="async"
          className="size-full object-cover"
          onError={() => setFailed(src)}
        />
      ) : (
        <Icon
          size={26}
          aria-hidden="true"
        />
      )}
    </span>
  )
}
