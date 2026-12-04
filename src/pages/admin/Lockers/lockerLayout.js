import { LOCKER_BOX_SIZES } from '~/utils/config/constants'
export const groupKey = groups => JSON.stringify((groups || []).map(group => ({ size: Number(group.size), count: Number(group.count) })).filter(group => group.count !== 0).sort((a, b) => a.size - b.size))

export const savedLayoutMatches = (saved, layout) => !layout || (
  typeof saved?.boxLayoutVersion === 'string' && !!saved.boxLayoutVersion.trim()
  && Array.isArray(saved.boxes) && saved.boxes.length === layout.length
  && new Set(saved.boxes.map(box => box.boxNumber)).size === layout.length
  && layout.every(wanted => saved.boxes.some(box => box.boxNumber === wanted.boxNumber && box.size === wanted.size && !!box.id && (!wanted.id || wanted.id === box.id)))
)

// Plans come from BE: the client never selects an existing compartment to remove.
export const validLayoutPlan = (plan, groups) => {
  if (!plan || typeof plan.boxLayoutVersion !== 'string' || !plan.boxLayoutVersion.trim()
    || !Array.isArray(plan.boxLayout) || !Array.isArray(plan.added) || !Array.isArray(plan.removed)
    || !Number.isInteger(plan.totalBoxes) || plan.totalBoxes < 1 || plan.totalBoxes > 200
    || plan.boxLayout.length !== plan.totalBoxes || !Number.isInteger(plan.keptCount) || plan.keptCount < 0) {
    return false
  }
  const layout = plan.boxLayout
  if (layout.some(box => ![LOCKER_BOX_SIZES.SMALL, LOCKER_BOX_SIZES.STANDARD, LOCKER_BOX_SIZES.LARGE].includes(box.size) || !/^[1-9][0-9]*$/.test(box.boxNumber)
    || (box.id != null && (typeof box.id !== 'string' || !box.id)))) {
    return false
  }
  const ids = layout.filter(box => box.id != null).map(box => box.id)
  return new Set(layout.map(box => Number(box.boxNumber))).size === layout.length
    && new Set(ids).size === ids.length && ids.length === plan.keptCount
    && plan.keptCount + plan.added.length === plan.totalBoxes
    && [...plan.added, ...plan.removed].every(box => typeof box.boxNumber === 'string' && /^[1-9][0-9]*$/.test(box.boxNumber) && [LOCKER_BOX_SIZES.SMALL, LOCKER_BOX_SIZES.STANDARD, LOCKER_BOX_SIZES.LARGE].includes(box.size))
    && groupKey(Object.values(LOCKER_BOX_SIZES).map(size => ({ size, count: layout.filter(box => box.size === size).length }))) === groupKey(groups)
}
