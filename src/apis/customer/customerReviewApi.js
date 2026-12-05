import authorizedAxios from '~/utils/http/authorizedAxios'
import { CUSTOMER_REVIEWS } from '~/utils/config/constants'
import { VIDEO_UPLOAD } from '~/utils/media/videos'

const invalid = () => new Error('customerReviews.invalidResponse')
const count = value => Number.isSafeInteger(value) && value >= 0
const score = value => Number.isInteger(value) && value >= 1 && value <= 5
const idPattern = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i
const unwrap = ({ data }) => {
  if (data?.succeeded !== true || !data.data) {
    throw invalid()
  }
  return data.data
}
const mediaIndex = (id, path, kind) => {
  if (!idPattern.test(id || '') || typeof path !== 'string' || !path.startsWith(`${CUSTOMER_REVIEWS.ENDPOINT}/${id}/${kind}/`)) {
    throw invalid()
  }
  const index = path.slice(`${CUSTOMER_REVIEWS.ENDPOINT}/${id}/${kind}/`.length)
  if (!/^(0|[1-9]\d*)$/.test(index) || !count(Number(index))) {
    throw invalid()
  }
  return Number(index)
}
const review = value => {
  if (!idPattern.test(value?.id || '') || !score(value.overallStars) || !(value.comment == null || typeof value.comment === 'string') || !Number.isFinite(Date.parse(value.publishedAt)) || !Array.isArray(value.imageUrls)) {
    throw invalid()
  }
  value.imageUrls.forEach(path => mediaIndex(value.id, path, 'images'))
  const videoUrls = value.videoUrls ?? []
  if (!Array.isArray(videoUrls) || videoUrls.length > VIDEO_UPLOAD.MAX_FILES) {
    throw invalid()
  }
  videoUrls.forEach(path => mediaIndex(value.id, path, 'videos'))
  // Only the public DTO enters the UI; never expose identity/order fields from a future response.
  return { id: value.id, overallStars: value.overallStars, comment: value.comment, publishedAt: value.publishedAt, imageUrls: value.imageUrls, videoUrls }
}
export const customerReviewApi = {
  list: async ({ page = 1, take = CUSTOMER_REVIEWS.TAKE, stars } = {}, signal) => {
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isInteger(take) || take < 1 || take > CUSTOMER_REVIEWS.MAX_TAKE || stars !== undefined && !score(stars)) {
      throw invalid()
    }
    const value = unwrap(await authorizedAxios.get(CUSTOMER_REVIEWS.ENDPOINT, { params: { page, take, ...(stars === undefined ? {} : { stars }) }, signal }))
    if (!Array.isArray(value.items) || !count(value.total) || value.page !== page || value.take !== take || value.hasMore !== (page * take < value.total)) {
      throw invalid()
    }
    return { list: value.items.map(review), total: value.total, page, take, hasMore: value.hasMore }
  },
  summary: async signal => {
    const value = unwrap(await authorizedAxios.get(`${CUSTOMER_REVIEWS.ENDPOINT}/summary`, { signal }))
    if (!count(value.total) || !(value.total === 0 ? value.averageStars === null : Number.isFinite(value.averageStars) && value.averageStars >= 1 && value.averageStars <= 5) || !Array.isArray(value.distribution) || value.distribution.length !== 5 || new Set(value.distribution.map(row => row.stars)).size !== 5 || value.distribution.some(row => !score(row.stars) || !count(row.count) || !Number.isFinite(row.rate) || row.rate < 0 || row.rate > 100) || value.distribution.reduce((sum, row) => sum + row.count, 0) !== value.total) {
      throw invalid()
    }
    return { total: value.total, averageStars: value.averageStars, distribution: value.distribution.map(({ stars, count, rate }) => ({ stars, count, rate })) }
  },
  image: async (id, path, signal) => {
    const index = mediaIndex(id, path, 'images')
    const { data } = await authorizedAxios.get(`${CUSTOMER_REVIEWS.ENDPOINT}/${id}/images/${index}`, { responseType: 'blob', signal })
    if (!(data instanceof Blob) || !data.size || data.size > CUSTOMER_REVIEWS.MAX_IMAGE_BYTES || !['image/jpeg', 'image/png', 'image/webp'].includes(data.type.split(';')[0].toLowerCase())) {
      throw invalid()
    }
    return data
  },
  // Proposed public video contract; legacy responses without videoUrls make no video requests.
  video: async (id, path, signal) => {
    const index = mediaIndex(id, path, 'videos')
    const { data } = await authorizedAxios.get(`${CUSTOMER_REVIEWS.ENDPOINT}/${id}/videos/${index}`, { responseType: 'blob', signal })
    if (!(data instanceof Blob) || !data.size || data.size > VIDEO_UPLOAD.MAX_BYTES || !['video/mp4', 'video/webm', 'video/quicktime'].includes(data.type.split(';')[0].toLowerCase())) {
      throw invalid()
    }
    return data
  }
}
