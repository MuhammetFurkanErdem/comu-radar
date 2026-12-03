import type { RadarEvent } from '../types/event'
import { normalizeExternalUrl, normalizeInstagramHandle } from './date'

const DEFAULT_DURATION_MS = 2 * 60 * 60 * 1000 // +2 saat

function toGoogleCalendarUtcStamp(date: Date): string {
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  const hours = String(date.getUTCHours()).padStart(2, '0')
  const minutes = String(date.getUTCMinutes()).padStart(2, '0')
  const seconds = String(date.getUTCSeconds()).padStart(2, '0')

  return `${year}${month}${day}T${hours}${minutes}${seconds}Z`
}

/**
 * Bir etkinlik için Google Takvim "Etkinlik Ekle" (TEMPLATE) bağlantısı üretir.
 * `event_date` null veya geçersizse `null` döndürür.
 */
export function buildGoogleCalendarUrl(event: RadarEvent): string | null {
  if (!event.event_date) return null

  const startDate = new Date(event.event_date)
  if (Number.isNaN(startDate.getTime())) return null

  const endDate = new Date(startDate.getTime() + DEFAULT_DURATION_MS)
  const dates = `${toGoogleCalendarUtcStamp(startDate)}/${toGoogleCalendarUtcStamp(endDate)}`

  const detailSections: string[] = []
  if (event.club?.name) {
    const handle = normalizeInstagramHandle(event.club.instagram_handle)
    detailSections.push(
      handle
        ? `Kulüp: ${event.club.name} (@${handle})`
        : `Kulüp: ${event.club.name}`
    )
  }
  if (event.description) {
    detailSections.push(event.description)
  }
  const postUrl = normalizeExternalUrl(event.post_url)
  if (postUrl) {
    detailSections.push(`Instagram Paylaşımı: ${postUrl}`)
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates,
  })

  if (detailSections.length > 0) {
    params.set('details', detailSections.join('\n\n'))
  }

  if (event.location) {
    params.set('location', event.location)
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`
}
