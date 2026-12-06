import { useSyncExternalStore } from 'react'
import { getInteractionCount, subscribeInteractions } from '~/utils/ui/interactionLock'

// Keep local pending/disabled guards; only suppress their duplicate presentation.
const inlineProgressAvailable = () => getInteractionCount() === 0
export default function useInlineProgress() {
  return useSyncExternalStore(subscribeInteractions, inlineProgressAvailable, () => true)
}
