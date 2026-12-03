const TURKEY_TIMEZONE = 'Europe/Istanbul'

export type CountdownTone =
  | 'today'
  | 'tomorrow'
  | 'soon'
  | 'upcoming'
  | 'past'
  | 'unknown'

export interface CountdownBadge {
  label: string
  tone: CountdownTone
}

export function getIstanbulYMD(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TURKEY_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? 0)
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? 1)
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? 1)

  return { year, month, day }
}

export function toDateKey(year: number, monthIndexZeroBased: number, day: number): string {
  const m = String(monthIndexZeroBased + 1).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${year}-${m}-${d}`
}

export function getIstanbulDateKey(value: string | Date | null): string | null {
  const parsed = value instanceof Date ? value : parseDateSafe(value)
  if (!parsed) return null

  const { year, month, day } = getIstanbulYMD(parsed)
  return toDateKey(year, month - 1, day)
}

export function formatEventTimeOnly(eventDate: string | null): string | null {
  const parsed = parseDateSafe(eventDate)
  if (!parsed) return null

  const { hour, minute, isMidnight } = getIstanbulTimeHM(parsed)
  if (isMidnight) return null
  return `${hour}:${minute}`
}

export function formatDateKeyTurkish(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  if (!y || !m || !d) return dateKey
  const noonUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  }).format(noonUtc)
}

function getIstanbulDayStamp(date: Date): number {
  const { year, month, day } = getIstanbulYMD(date)
  return Date.UTC(year, month - 1, day)
}

function parseDateSafe(value: string | null): Date | null {
  if (!value) return null
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function getCalendarDayDiff(eventDate: string | null, now = new Date()): number | null {
  const parsed = parseDateSafe(eventDate)
  if (!parsed) return null

  const eventDay = getIstanbulDayStamp(parsed)
  const todayDay = getIstanbulDayStamp(now)
  return Math.round((eventDay - todayDay) / (1000 * 60 * 60 * 24))
}

/**
 * Etkinliğin "Yaklaşan Etkinlikler" sekmesine girip girmediğini belirler.
 * Türkiye takvim gününe göre bugünden itibaren (event_date >= bugün) veya tarihi henüz belirtilmemişler.
 */
export function isUpcomingEvent(eventDate: string | null, now = new Date()): boolean {
  const diff = getCalendarDayDiff(eventDate, now)
  if (diff === null) return true
  return diff >= 0
}

export function compareUpcomingDates(a: string | null, b: string | null): number {
  const dateA = parseDateSafe(a)
  const dateB = parseDateSafe(b)

  if (!dateA && !dateB) return 0
  if (!dateA) return 1
  if (!dateB) return -1

  return dateA.getTime() - dateB.getTime()
}

export function comparePastDates(a: string | null, b: string | null): number {
  const dateA = parseDateSafe(a)
  const dateB = parseDateSafe(b)

  if (!dateA && !dateB) return 0
  if (!dateA) return 1
  if (!dateB) return -1

  return dateB.getTime() - dateA.getTime()
}

function getIstanbulTimeHM(date: Date): { hour: string; minute: string; isMidnight: boolean } {
  const parts = new Intl.DateTimeFormat('tr-TR', {
    timeZone: TURKEY_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)

  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00'
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return {
    hour,
    minute,
    isMidnight: (hour === '00' || hour === '24') && minute === '00',
  }
}

/**
 * Örnek çıktı: "4 Aralık Cuma • 11:00" (saat 00:00 ise "4 Aralık Cuma")
 */
export function formatEventDateCard(eventDate: string | null): string {
  const parsed = parseDateSafe(eventDate)
  if (!parsed) return 'Tarih belirtilmemiş'

  const parts = new Intl.DateTimeFormat('tr-TR', {
    timeZone: TURKEY_TIMEZONE,
    day: 'numeric',
    month: 'long',
    weekday: 'long',
  }).formatToParts(parsed)

  const day = parts.find((p) => p.type === 'day')?.value ?? ''
  const month = parts.find((p) => p.type === 'month')?.value ?? ''
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? ''

  const dateLabel = `${day} ${month} ${weekday}`.trim()
  const { hour, minute, isMidnight } = getIstanbulTimeHM(parsed)

  if (isMidnight) {
    return dateLabel
  }

  return `${dateLabel} • ${hour}:${minute}`
}

/**
 * Örnek çıktı: "4 Aralık 2026 Cuma • 11:00"
 */
export function formatEventDateFull(eventDate: string | null): string {
  const parsed = parseDateSafe(eventDate)
  if (!parsed) return 'Tarih belirtilmemiş'

  const parts = new Intl.DateTimeFormat('tr-TR', {
    timeZone: TURKEY_TIMEZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  }).formatToParts(parsed)

  const day = parts.find((p) => p.type === 'day')?.value ?? ''
  const month = parts.find((p) => p.type === 'month')?.value ?? ''
  const year = parts.find((p) => p.type === 'year')?.value ?? ''
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? ''

  const dateLabel = `${day} ${month} ${year} ${weekday}`.trim()
  const { hour, minute, isMidnight } = getIstanbulTimeHM(parsed)

  if (isMidnight) {
    return dateLabel
  }

  return `${dateLabel} • ${hour}:${minute}`
}

export function formatPostedAt(postedAt: string | null): string | null {
  const parsed = parseDateSafe(postedAt)
  if (!parsed) return null

  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: TURKEY_TIMEZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed)
}

export function getCountdownBadge(eventDate: string | null, now = new Date()): CountdownBadge {
  const diff = getCalendarDayDiff(eventDate, now)

  if (diff === null) {
    return { label: 'Tarih Belirtilmedi', tone: 'unknown' }
  }
  if (diff === 0) {
    return { label: 'Bugün', tone: 'today' }
  }
  if (diff === 1) {
    return { label: 'Yarın', tone: 'tomorrow' }
  }
  if (diff > 1 && diff <= 7) {
    return { label: `${diff} gün kaldı`, tone: 'soon' }
  }
  if (diff > 7) {
    return { label: `${diff} gün kaldı`, tone: 'upcoming' }
  }
  if (diff === -1) {
    return { label: 'Dün', tone: 'past' }
  }
  return { label: `${Math.abs(diff)} gün önce`, tone: 'past' }
}

export function normalizeInstagramHandle(handle: string | null | undefined): string {
  if (!handle) return ''
  return handle.trim().replace(/^@+/, '')
}

export function normalizeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null
  const trimmed = url.trim()
  if (!trimmed) return null
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}
