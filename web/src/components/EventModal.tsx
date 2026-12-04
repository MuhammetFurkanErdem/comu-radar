import { useEffect, useState } from 'react'
import {
  Calendar,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Instagram,
  MapPin,
  Ticket,
  X,
} from 'lucide-react'
import type { RadarEvent } from '../types/event'
import { buildGoogleCalendarUrl } from '../utils/calendar'
import {
  formatEventDateFull,
  formatPostedAt,
  getCountdownBadge,
  normalizeExternalUrl,
  normalizeInstagramHandle,
} from '../utils/date'
import { CountdownPill } from './CountdownPill'
import { EventPoster } from './EventPoster'

interface EventModalProps {
  event: RadarEvent | null
  onClose: () => void
}

export function EventModal({ event, onClose }: EventModalProps) {
  const [showRawCaption, setShowRawCaption] = useState(false)

  useEffect(() => {
    setShowRawCaption(false)
  }, [event?.id])

  useEffect(() => {
    if (!event) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [event, onClose])

  if (!event) return null

  const badge = getCountdownBadge(event.event_date)
  const fullDate = formatEventDateFull(event.event_date)
  const postedAtFormatted = formatPostedAt(event.posted_at)
  const handle = normalizeInstagramHandle(event.club?.instagram_handle)
  const clubProfileUrl = handle ? `https://www.instagram.com/${handle}/` : null
  const postUrl = normalizeExternalUrl(event.post_url)
  const registrationUrl = normalizeExternalUrl(event.registration_url)
  const googleCalendarUrl = buildGoogleCalendarUrl(event)

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-b-0 border-slate-700/80 bg-[#0c1322] shadow-2xl shadow-black/70 sm:rounded-3xl sm:border-b"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobilde Bottom-Sheet tutamacı + sabit kapatma çubuğu */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800/80 bg-[#0c1322]/95 px-4 py-2.5 lg:hidden">
          <div className="w-10" aria-hidden="true" />
          <span className="h-1.5 w-11 rounded-full bg-slate-700/90" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Modalı kapat"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-700/80 bg-slate-900/90 text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Masaüstünde sabit kapatma butonu */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Modalı kapat"
          className="absolute right-4 top-4 z-20 hidden h-10 w-10 items-center justify-center rounded-full border border-slate-700/80 bg-slate-900/90 text-slate-300 backdrop-blur-md transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-white lg:flex"
        >
          <X className="h-4 w-4" />
        </button>

        {/* İçerik alanı: mobilde tek parça rahat kaydırılır, masaüstünde 2 kolon */}
        <div className="flex flex-1 flex-col overflow-y-auto overscroll-contain lg:grid lg:grid-cols-12 lg:overflow-hidden">
          {/* Sol: Büyük Afiş Görünümü */}
          <div className="relative flex aspect-[4/3] w-full shrink-0 items-center justify-center border-b border-slate-800/80 bg-[#070b14] sm:aspect-[16/10] lg:col-span-6 lg:aspect-auto lg:min-h-[480px] lg:border-b-0 lg:border-r">
            <EventPoster
              imageUrl={event.image_url}
              title={event.title}
              clubName={event.club?.name}
              variant="modal"
            />
            <div className="absolute left-3.5 top-3.5 z-10 sm:left-4 sm:top-4">
              <CountdownPill badge={badge} />
            </div>
          </div>

          {/* Sağ: Tam Detaylar */}
          <div
            className="flex flex-col p-4 sm:p-7 lg:col-span-6 lg:max-h-[90dvh] lg:overflow-y-auto"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))' }}
          >
            {/* Kulüp */}
            {event.club && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs lg:pr-10">
                <span className="font-semibold text-cyan-300">
                  {event.club.name}
                </span>
                {handle && clubProfileUrl && (
                  <a
                    href={clubProfileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700/70 bg-slate-800/70 px-2 py-0.5 font-medium text-slate-300 transition-colors hover:border-cyan-500/40 hover:text-cyan-300"
                  >
                    <Instagram className="h-3 w-3 text-pink-400" />
                    <span>@{handle}</span>
                  </a>
                )}
              </div>
            )}

            {/* Başlık */}
            <h2
              id="event-modal-title"
              className="font-display mb-4 text-lg font-bold leading-snug text-white sm:text-2xl lg:pr-8"
            >
              {event.title}
            </h2>

            {/* Meta Bilgi Kartı */}
            <div className="mb-5 space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5 text-sm sm:p-4">
              <div className="flex items-start gap-3">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                <div>
                  <p className="text-xs font-medium text-slate-400">Tarih &amp; Saat</p>
                  <p className="font-semibold tabular-nums text-slate-100">{fullDate}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <p className="text-xs font-medium text-slate-400">Konum</p>
                  <p className="font-medium text-slate-100">
                    {event.location || 'Konum belirtilmemiş'}
                  </p>
                </div>
              </div>

              {postedAtFormatted && (
                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <p className="text-xs font-medium text-slate-400">Duyuru Tarihi</p>
                    <p className="text-slate-300">{postedAtFormatted}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Tam Açıklama */}
            <div className="mb-5 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Etkinlik Özeti
              </h3>
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-200">
                {event.description || 'Bu etkinlik için özet açıklama bulunmuyor.'}
              </p>
            </div>

            {/* Orijinal Instagram Açıklaması (İsteğe bağlı açılır) */}
            {event.raw_caption && (
              <div className="mb-6 rounded-xl border border-slate-800/90 bg-slate-900/40">
                <button
                  type="button"
                  onClick={() => setShowRawCaption((prev) => !prev)}
                  className="flex min-h-[42px] w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-300 transition-colors hover:text-white"
                >
                  <span>Orijinal Instagram Metnini {showRawCaption ? 'Gizle' : 'Göster'}</span>
                  {showRawCaption ? (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  )}
                </button>
                {showRawCaption && (
                  <div className="border-t border-slate-800/80 px-4 py-3 text-xs leading-relaxed whitespace-pre-line text-slate-400">
                    {event.raw_caption}
                  </div>
                )}
              </div>
            )}

            {/* Alt Aksiyon Butonları */}
            <div className="mt-auto flex flex-wrap gap-2.5 border-t border-slate-800/80 pt-4">
              {registrationUrl && (
                <a
                  href={registrationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] min-w-[135px] flex-1 basis-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-950/40 transition-all hover:from-cyan-400 hover:to-sky-400 sm:basis-auto"
                >
                  <Ticket className="h-4 w-4 shrink-0" />
                  <span>Kayıt Ol</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" />
                </a>
              )}

              {googleCalendarUrl && (
                <a
                  href={googleCalendarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] min-w-[140px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-200 transition-colors hover:border-emerald-400/70 hover:bg-emerald-500/25 hover:text-emerald-100"
                >
                  <CalendarPlus className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Takvime Ekle</span>
                </a>
              )}

              {postUrl && (
                <a
                  href={postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] min-w-[145px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:border-slate-600 hover:bg-slate-800"
                >
                  <Instagram className="h-4 w-4 shrink-0 text-pink-400" />
                  <span>Instagram&apos;da Gör</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
