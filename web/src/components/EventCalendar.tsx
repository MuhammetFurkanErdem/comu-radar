import { useMemo, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Radar,
  RotateCcw,
} from 'lucide-react'
import type { RadarEvent } from '../types/event'
import {
  compareUpcomingDates,
  formatDateKeyTurkish,
  formatEventTimeOnly,
  getIstanbulDateKey,
  getIstanbulYMD,
  toDateKey,
} from '../utils/date'

const TURKISH_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
] as const

const TURKISH_WEEKDAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const

interface CalendarCell {
  year: number
  month: number // 0-11
  day: number
  dateKey: string
  isCurrentMonth: boolean
}

interface EventCalendarProps {
  events: RadarEvent[]
  selectedClubName?: string | null
  loading?: boolean
  onSelectEvent: (event: RadarEvent) => void
}

function buildMonthGrid(year: number, month: number): CalendarCell[] {
  // 1'inin haftanın hangi günü olduğunu Pazartesi=0 ... Pazar=6 olarak hesapla
  const firstDayUtc = new Date(Date.UTC(year, month, 1))
  const startOffset = (firstDayUtc.getUTCDay() + 6) % 7

  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const prevMonthDate = new Date(Date.UTC(year, month, 0))
  const prevYear = prevMonthDate.getUTCFullYear()
  const prevMonth = prevMonthDate.getUTCMonth()
  const daysInPrevMonth = prevMonthDate.getUTCDate()

  const nextMonthDate = new Date(Date.UTC(year, month + 1, 1))
  const nextYear = nextMonthDate.getUTCFullYear()
  const nextMonth = nextMonthDate.getUTCMonth()

  const cells: CalendarCell[] = []

  // Önceki aydan sarkan günler
  for (let i = startOffset - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i
    cells.push({
      year: prevYear,
      month: prevMonth,
      day,
      dateKey: toDateKey(prevYear, prevMonth, day),
      isCurrentMonth: false,
    })
  }

  // Aktif ayın günleri
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      year,
      month,
      day,
      dateKey: toDateKey(year, month, day),
      isCurrentMonth: true,
    })
  }

  // Haftayı 7'ye tamamla (sonraki aydan günler)
  const remainder = cells.length % 7
  const trailingCount = remainder === 0 ? 0 : 7 - remainder
  for (let day = 1; day <= trailingCount; day++) {
    cells.push({
      year: nextYear,
      month: nextMonth,
      day,
      dateKey: toDateKey(nextYear, nextMonth, day),
      isCurrentMonth: false,
    })
  }

  return cells
}

function MiniEventThumb({ imageUrl, title }: { imageUrl: string | null; title: string }) {
  const [failed, setFailed] = useState(false)

  if (!imageUrl || failed) {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-cyan-500/25 bg-slate-900/90 text-cyan-400">
        <Radar className="h-5 w-5 opacity-80" />
      </div>
    )
  }

  return (
    <img
      src={imageUrl}
      alt={title}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-12 w-12 shrink-0 rounded-xl border border-slate-700/70 object-cover bg-slate-900"
    />
  )
}

export function EventCalendar({
  events,
  selectedClubName,
  loading = false,
  onSelectEvent,
}: EventCalendarProps) {
  const todayInfo = useMemo(() => {
    const now = new Date()
    const { year, month, day } = getIstanbulYMD(now)
    return {
      year,
      monthIndex: month - 1,
      day,
      dateKey: toDateKey(year, month - 1, day),
    }
  }, [])

  const [viewYear, setViewYear] = useState(todayInfo.year)
  const [viewMonth, setViewMonth] = useState(todayInfo.monthIndex)
  const [selectedDateKey, setSelectedDateKey] = useState(todayInfo.dateKey)

  // Etkinlikleri Türkiye takvim gününe (YYYY-MM-DD) göre grupla
  const eventsByDateKey = useMemo(() => {
    const grouped = new Map<string, RadarEvent[]>()

    for (const event of events) {
      const key = getIstanbulDateKey(event.event_date)
      if (!key) continue
      const existing = grouped.get(key)
      if (existing) {
        existing.push(event)
      } else {
        grouped.set(key, [event])
      }
    }

    for (const list of grouped.values()) {
      list.sort((a, b) => compareUpcomingDates(a.event_date, b.event_date))
    }

    return grouped
  }, [events])

  const cells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  )

  // Görüntülenen aydaki etkinlikli günler ve toplam etkinlik sayısı
  const currentMonthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`

  const currentMonthEventDays = useMemo(() => {
    const days: Array<{ dateKey: string; day: number; count: number }> = []
    for (const [key, list] of eventsByDateKey.entries()) {
      if (key.startsWith(currentMonthPrefix)) {
        const day = Number(key.slice(-2))
        days.push({ dateKey: key, day, count: list.length })
      }
    }
    return days.sort((a, b) => a.day - b.day)
  }, [eventsByDateKey, currentMonthPrefix])

  const currentMonthTotalEvents = useMemo(
    () => currentMonthEventDays.reduce((sum, item) => sum + item.count, 0),
    [currentMonthEventDays]
  )

  const selectedDayEvents = eventsByDateKey.get(selectedDateKey) ?? []
  const isViewingCurrentMonth =
    viewYear === todayInfo.year && viewMonth === todayInfo.monthIndex

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const handleGoToday = () => {
    setViewYear(todayInfo.year)
    setViewMonth(todayInfo.monthIndex)
    setSelectedDateKey(todayInfo.dateKey)
  }

  const handleSelectCell = (cell: CalendarCell) => {
    setSelectedDateKey(cell.dateKey)
    if (!cell.isCurrentMonth) {
      setViewYear(cell.year)
      setViewMonth(cell.month)
    }
  }

  return (
    <section
      aria-labelledby="event-calendar-heading"
      className="mt-12 border-t border-slate-800/80 pt-10"
    >
      {/* Bölüm Başlığı */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 shadow-lg shadow-cyan-950/40">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2
                id="event-calendar-heading"
                className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl"
              >
                Etkinlik Takvimi
              </h2>
              {selectedClubName && (
                <span className="inline-flex items-center rounded-full border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-200">
                  {selectedClubName}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-400">
              Aylık kampüs programını görüntüle; işaretli günlere tıklayarak o günün etkinliklerini incele.
            </p>
          </div>
        </div>

        {!loading && (
          <div className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-800 bg-[#0c1322]/90 px-3.5 py-2 text-xs text-slate-300 sm:self-auto">
            <span className="h-2 w-2 rounded-full bg-cyan-400" />
            <span>
              {TURKISH_MONTHS[viewMonth]} ayında{' '}
              <strong className="font-semibold tabular-nums text-white">
                {currentMonthTotalEvents}
              </strong>{' '}
              etkinlik
            </span>
          </div>
        )}
      </div>

      {/* Takvim Kartı + Seçili Gün Paneli */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 rounded-3xl border border-slate-800/90 bg-[#0c1322]/85 p-5 lg:grid-cols-12 sm:p-6">
          <div className="space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between">
              <div className="h-7 w-40 animate-pulse rounded-lg bg-slate-800" />
              <div className="h-9 w-36 animate-pulse rounded-xl bg-slate-800" />
            </div>
            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: 35 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-14 animate-pulse rounded-xl bg-slate-800/60 sm:h-16"
                />
              ))}
            </div>
          </div>
          <div className="space-y-3 border-t border-slate-800/80 pt-5 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <div className="h-6 w-48 animate-pulse rounded-lg bg-slate-800" />
            <div className="h-20 animate-pulse rounded-2xl bg-slate-800/60" />
            <div className="h-20 animate-pulse rounded-2xl bg-slate-800/40" />
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0c1322]/85 shadow-xl shadow-black/30 backdrop-blur-md sm:rounded-3xl lg:grid lg:grid-cols-12">
          {/* Sol: Aylık Takvim */}
          <div className="min-w-0 p-3 sm:p-6 lg:col-span-7">
            {/* Ay Kontrol Çubuğu */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 sm:mb-5 sm:gap-3">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Önceki ay"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#070b14]/90 text-slate-300 transition-colors hover:border-cyan-500/40 hover:bg-slate-800/80 hover:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <h3 className="font-display min-w-[126px] text-center text-sm font-bold text-white sm:min-w-[155px] sm:text-lg">
                  {TURKISH_MONTHS[viewMonth]} {viewYear}
                </h3>

                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Sonraki ay"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#070b14]/90 text-slate-300 transition-colors hover:border-cyan-500/40 hover:bg-slate-800/80 hover:text-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleGoToday}
                disabled={isViewingCurrentMonth && selectedDateKey === todayInfo.dateKey}
                className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-700/80 bg-slate-800/70 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-emerald-400/50 hover:bg-emerald-500/15 hover:text-emerald-200 disabled:cursor-default disabled:opacity-45 sm:px-3 sm:py-2"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Bugüne Dön</span>
              </button>
            </div>

            {/* Haftanın Günleri (Pzt - Paz) */}
            <div className="mb-1.5 grid grid-cols-7 gap-1 text-center sm:mb-2 sm:gap-2">
              {TURKISH_WEEKDAYS_SHORT.map((dayName, idx) => (
                <div
                  key={dayName}
                  className={`py-1 text-[10px] font-semibold uppercase tracking-wide sm:py-1.5 sm:text-xs sm:tracking-wider ${
                    idx >= 5 ? 'text-cyan-400/70' : 'text-slate-400'
                  }`}
                >
                  {dayName}
                </div>
              ))}
            </div>

            {/* Gün Hücreleri (360px ekranlarda taşmayacak kompakt yapı) */}
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {cells.map((cell) => {
                const dayEvents = eventsByDateKey.get(cell.dateKey) ?? []
                const eventCount = dayEvents.length
                const isToday = cell.dateKey === todayInfo.dateKey
                const isSelected = cell.dateKey === selectedDateKey
                const isPastDay = cell.dateKey < todayInfo.dateKey

                let cellStyle =
                  'border-slate-800/70 bg-[#070b14]/60 text-slate-300 hover:border-slate-700 hover:bg-slate-800/50'

                if (!cell.isCurrentMonth) {
                  cellStyle =
                    'border-slate-900/60 bg-[#070b14]/30 text-slate-600 hover:border-slate-800 hover:text-slate-400'
                }

                if (eventCount > 0 && cell.isCurrentMonth) {
                  cellStyle = isPastDay
                    ? 'border-slate-700/80 bg-slate-800/45 text-slate-200 hover:border-cyan-500/40 hover:bg-slate-800/80'
                    : 'border-cyan-500/35 bg-cyan-500/[0.08] text-slate-100 hover:border-cyan-400/65 hover:bg-cyan-500/15'
                }

                if (isToday && !isSelected) {
                  cellStyle =
                    'border-emerald-400/65 bg-emerald-500/12 text-emerald-100 ring-1 ring-emerald-400/30 hover:bg-emerald-500/20'
                }

                if (isSelected) {
                  cellStyle =
                    'border-cyan-400 bg-cyan-500/22 text-white ring-1 ring-cyan-400/50 shadow-md shadow-cyan-950/60'
                }

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => handleSelectCell(cell)}
                    aria-label={`${formatDateKeyTurkish(cell.dateKey)}${
                      eventCount > 0 ? `, ${eventCount} etkinlik` : ''
                    }`}
                    aria-pressed={isSelected}
                    className={`relative flex min-h-[48px] min-w-0 flex-col justify-between overflow-hidden rounded-lg border p-1 text-left transition-all sm:min-h-[68px] sm:rounded-xl sm:p-2 ${cellStyle}`}
                  >
                    <div className="flex items-center justify-between gap-0.5">
                      <span
                        className={`text-[11px] font-semibold leading-none tabular-nums sm:text-sm ${
                          isToday && !isSelected ? 'text-emerald-300' : ''
                        }`}
                      >
                        {cell.day}
                      </span>

                      {isToday && (
                        <span
                          title="Bugün"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                        />
                      )}
                    </div>

                    {eventCount > 0 && (
                      <div className="mt-auto flex items-center pt-1">
                        <span
                          className={`inline-flex max-w-full items-center gap-0.5 rounded-full px-1 py-0.5 text-[9px] font-bold leading-none tabular-nums sm:gap-1 sm:px-2 sm:text-[10px] ${
                            isSelected
                              ? 'bg-cyan-400 text-slate-950'
                              : isPastDay
                                ? 'bg-slate-700/90 text-slate-200'
                                : 'bg-cyan-500/25 text-cyan-200 ring-1 ring-cyan-400/40'
                          }`}
                        >
                          <span
                            className={`h-1 w-1 shrink-0 rounded-full sm:h-1.5 sm:w-1.5 ${
                              isSelected
                                ? 'bg-slate-950'
                                : isPastDay
                                  ? 'bg-slate-400'
                                  : 'bg-cyan-300'
                            }`}
                          />
                          <span>{eventCount}</span>
                        </span>
                      </div>
                    )}
                  </button>
                )
              })}
            </div>

            {/* Açıklama (Legend) */}
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-800/70 pt-3.5 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-emerald-400 bg-emerald-400/30" />
                <span>Bugün</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" />
                <span>Etkinlik olan gün</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-cyan-400 bg-cyan-500/30" />
                <span>Seçili gün</span>
              </span>
            </div>
          </div>

          {/* Sağ (Mobilde Alt): Seçili Günün Etkinlikleri */}
          <div className="flex flex-col border-t border-slate-800/80 bg-[#090f1c]/90 p-4 sm:p-6 lg:col-span-5 lg:border-l lg:border-t-0">
            <div className="mb-4 flex items-start justify-between gap-2 border-b border-slate-800/80 pb-3.5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-display text-sm font-bold text-white sm:text-base">
                    {formatDateKeyTurkish(selectedDateKey)}
                  </h4>
                  {selectedDateKey === todayInfo.dateKey && (
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      Bugün
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  {selectedDayEvents.length > 0
                    ? `${selectedDayEvents.length} etkinlik listeleniyor`
                    : 'Seçili günde etkinlik kaydı yok'}
                </p>
              </div>
            </div>

            {selectedDayEvents.length > 0 ? (
              <div className="flex max-h-[420px] flex-col gap-3 overflow-y-auto pr-1">
                {selectedDayEvents.map((event) => {
                  const timeLabel = formatEventTimeOnly(event.event_date)
                  return (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => onSelectEvent(event)}
                      className="group flex w-full items-start gap-3 rounded-2xl border border-slate-800/90 bg-[#0d1527]/90 p-3 text-left transition-all hover:border-cyan-500/45 hover:bg-[#111c33] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
                    >
                      <MiniEventThumb
                        imageUrl={event.image_url}
                        title={event.title}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 px-1.5 py-0.5 font-semibold tabular-nums text-cyan-200">
                            <Clock className="h-3 w-3" />
                            <span>{timeLabel ?? 'Saat belirsiz'}</span>
                          </span>
                          {event.club && (
                            <span className="truncate font-medium text-slate-400">
                              {event.club.name}
                            </span>
                          )}
                        </div>

                        <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-100 transition-colors group-hover:text-cyan-200">
                          {event.title}
                        </p>

                        {event.location && (
                          <p className="mt-1 flex items-center gap-1 truncate text-xs text-slate-400">
                            <MapPin className="h-3 w-3 shrink-0 text-emerald-400/80" />
                            <span className="truncate">{event.location}</span>
                          </p>
                        )}
                      </div>

                      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-cyan-300" />
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800/90 bg-[#070b14]/50 px-5 py-10 text-center">
                <CalendarDays className="mb-3 h-8 w-8 text-slate-600" />
                <p className="text-sm font-semibold text-slate-300">
                  Bu tarihte etkinlik görünmüyor
                </p>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  Detaylarını görmek için takvimde sayı rozeti bulunan günlerden birini seçebilirsin.
                </p>

                {currentMonthEventDays.length > 0 && (
                  <div className="mt-5 w-full">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {TURKISH_MONTHS[viewMonth]} Ayındaki Etkinlik Günleri
                    </p>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {currentMonthEventDays.slice(0, 6).map((item) => (
                        <button
                          key={item.dateKey}
                          type="button"
                          onClick={() => setSelectedDateKey(item.dateKey)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-200 transition-colors hover:border-cyan-400 hover:bg-cyan-500/20"
                        >
                          <span>
                            {item.day} {TURKISH_MONTHS[viewMonth]}
                          </span>
                          <span className="rounded-full bg-cyan-500/25 px-1.5 text-[10px] font-bold tabular-nums">
                            {item.count}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
