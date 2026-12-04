import { Calendar, CalendarPlus, ExternalLink, Instagram, MapPin, Ticket } from 'lucide-react'
import type { RadarEvent } from '../types/event'
import { buildGoogleCalendarUrl } from '../utils/calendar'
import {
  formatEventDateCard,
  getCountdownBadge,
  normalizeExternalUrl,
  normalizeInstagramHandle,
} from '../utils/date'
import { CountdownPill } from './CountdownPill'
import { EventPoster } from './EventPoster'

interface EventCardProps {
  event: RadarEvent
  onSelect: (event: RadarEvent) => void
}

export function EventCard({ event, onSelect }: EventCardProps) {
  const badge = getCountdownBadge(event.event_date)
  const formattedDate = formatEventDateCard(event.event_date)
  const handle = normalizeInstagramHandle(event.club?.instagram_handle)
  const clubProfileUrl = handle ? `https://www.instagram.com/${handle}/` : null
  const postUrl = normalizeExternalUrl(event.post_url)
  const registrationUrl = normalizeExternalUrl(event.registration_url)
  const googleCalendarUrl = buildGoogleCalendarUrl(event)

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelect(event)
    }
  }

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onSelect(event)}
      onKeyDown={handleKeyDown}
      className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0d1424]/90 shadow-lg shadow-black/30 transition-all duration-300 hover:-translate-y-1 hover:border-cyan-500/40 hover:shadow-xl hover:shadow-cyan-950/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
    >
      {/* Afiş ve Geri Sayım Rozeti */}
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-slate-800/80 bg-[#0a101d]">
        <EventPoster
          imageUrl={event.image_url}
          title={event.title}
          clubName={event.club?.name}
          variant="card"
        />

        {/* Alt karartma geçişi */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0d1424]/90 via-[#0d1424]/30 to-transparent" />

        {/* Dinamik geri sayım rozeti */}
        <div className="absolute left-3 top-3 z-10">
          <CountdownPill badge={badge} />
        </div>
      </div>

      {/* İçerik */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        {/* Kulüp Bilgisi */}
        {event.club && (
          <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="font-semibold text-cyan-300/95">
              {event.club.name}
            </span>
            {handle && clubProfileUrl && (
              <a
                href={clubProfileUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 rounded-md bg-slate-800/80 px-1.5 py-0.5 font-medium text-slate-400 transition-colors hover:bg-slate-800 hover:text-cyan-300"
              >
                <span>@{handle}</span>
              </a>
            )}
          </div>
        )}

        {/* Başlık */}
        <h3 className="font-display mb-2.5 line-clamp-2 text-base font-bold leading-snug text-slate-50 transition-colors group-hover:text-cyan-200 sm:mb-3 sm:text-lg">
          {event.title}
        </h3>

        {/* Tarih & Konum */}
        <div className="mb-3 space-y-1.5 text-xs text-slate-300 sm:mb-3.5 sm:space-y-2 sm:text-sm">
          <div className="flex items-start gap-2">
            <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400/90" />
            <span className="font-medium tabular-nums text-slate-200">
              {formattedDate}
            </span>
          </div>

          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400/85" />
            <span className="line-clamp-1 text-slate-400">
              {event.location || 'Konum belirtilmemiş'}
            </span>
          </div>
        </div>

        {/* 2 satırla sınırlı açıklama */}
        {event.description && (
          <p className="mb-4 line-clamp-2 text-xs leading-relaxed text-slate-400 sm:mb-5 sm:text-sm">
            {event.description}
          </p>
        )}

        {/* Alt Aksiyon Butonları (mobilde min 40px dokunma hedefi) */}
        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3.5 sm:pt-4">
          {postUrl && (
            <a
              href={postUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex min-h-[40px] flex-1 basis-[calc(50%-0.25rem)] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-700/80 bg-slate-800/60 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-white sm:basis-auto"
            >
              <Instagram className="h-3.5 w-3.5 shrink-0 text-pink-400" />
              <span>Instagram&apos;da Gör</span>
            </a>
          )}

          {googleCalendarUrl && (
            <a
              href={googleCalendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex min-h-[40px] flex-1 basis-[calc(50%-0.25rem)] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:border-emerald-400/60 hover:bg-emerald-500/20 hover:text-emerald-100 sm:basis-auto"
            >
              <CalendarPlus className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Takvime Ekle</span>
            </a>
          )}

          {registrationUrl && (
            <a
              href={registrationUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex min-h-[40px] flex-1 basis-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 shadow-md shadow-cyan-950/40 transition-all hover:from-cyan-400 hover:to-sky-400 sm:basis-auto"
            >
              <Ticket className="h-3.5 w-3.5 shrink-0" />
              <span>Kayıt Ol</span>
              <ExternalLink className="h-3 w-3 shrink-0 opacity-80" />
            </a>
          )}
        </div>
      </div>
    </article>
  )
}
