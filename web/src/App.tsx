import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  CalendarClock,
  Download,
  Filter,
  History,
  Radar,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { EventCalendar } from './components/EventCalendar'
import { EventCard } from './components/EventCard'
import { EventsGridSkeleton } from './components/EventCardSkeleton'
import { EventModal } from './components/EventModal'
import { PwaInstallBanner } from './components/PwaInstallBanner'
import { usePwaInstall } from './hooks/usePwaInstall'
import { fetchClubs, fetchEventsWithClubs } from './lib/supabase'
import type { Club, EventTab, RadarEvent } from './types/event'
import {
  comparePastDates,
  compareUpcomingDates,
  isUpcomingEvent,
} from './utils/date'

export default function App() {
  const [events, setEvents] = useState<RadarEvent[]>([])
  const [clubs, setClubs] = useState<Club[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<EventTab>('upcoming')
  const [selectedClubId, setSelectedClubId] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedEvent, setSelectedEvent] = useState<RadarEvent | null>(null)

  const pwa = usePwaInstall()

  const loadData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)

      const [eventsData, clubsData] = await Promise.all([
        fetchEventsWithClubs(),
        fetchClubs(),
      ])

      setEvents(eventsData)
      setClubs(clubsData)
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Veriler yüklenirken beklenmeyen bir hata oluştu.'
      setError(message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadData(false)
  }, [loadData])

  // Kulüp bazlı etkinlik sayıları
  const eventCountByClub = useMemo(() => {
    const counts = new Map<string, number>()
    for (const ev of events) {
      counts.set(ev.club_id, (counts.get(ev.club_id) ?? 0) + 1)
    }
    return counts
  }, [events])

  // Veritabanındaki kulüpler + event join'den gelebilecek kulüpleri tekilleştir
  const clubOptions = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; handle: string; eventCount: number }
    >()
    for (const club of clubs) {
      map.set(club.id, {
        id: club.id,
        name: club.name,
        handle: club.instagram_handle,
        eventCount: eventCountByClub.get(club.id) ?? 0,
      })
    }
    for (const ev of events) {
      if (ev.club && !map.has(ev.club_id)) {
        map.set(ev.club_id, {
          id: ev.club_id,
          name: ev.club.name,
          handle: ev.club.instagram_handle,
          eventCount: eventCountByClub.get(ev.club_id) ?? 0,
        })
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'tr')
    )
  }, [clubs, events, eventCountByClub])

  // Hızlı filtre barında yalnızca etkinliği olan (popüler) kulüpleri tek satırda göster
  const quickFilterClubs = useMemo(() => {
    const withEvents = clubOptions
      .filter((club) => club.eventCount > 0)
      .sort((a, b) => {
        if (b.eventCount !== a.eventCount) return b.eventCount - a.eventCount
        return a.name.localeCompare(b.name, 'tr')
      })
      .slice(0, 12)

    if (
      selectedClubId !== 'all' &&
      !withEvents.some((club) => club.id === selectedClubId)
    ) {
      const selected = clubOptions.find((club) => club.id === selectedClubId)
      if (selected) {
        return [selected, ...withEvents]
      }
    }
    return withEvents
  }, [clubOptions, selectedClubId])

  // Aylık takvim için yalnızca kulüp filtresine uyan tüm etkinlikler
  const clubFilteredEvents = useMemo(() => {
    if (selectedClubId === 'all') return events
    return events.filter((event) => event.club_id === selectedClubId)
  }, [events, selectedClubId])

  const selectedClubName = useMemo(() => {
    if (selectedClubId === 'all') return null
    return clubOptions.find((club) => club.id === selectedClubId)?.name ?? null
  }, [clubOptions, selectedClubId])

  // Arama ve kulüp filtresi uygulanmış temel liste
  const baseFilteredEvents = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase('tr-TR')

    return events.filter((event) => {
      if (selectedClubId !== 'all' && event.club_id !== selectedClubId) {
        return false
      }

      if (!query) return true

      const haystack = [
        event.title,
        event.description ?? '',
        event.location ?? '',
        event.club?.name ?? '',
        event.club?.instagram_handle ?? '',
      ]
        .join(' ')
        .toLocaleLowerCase('tr-TR')

      return haystack.includes(query)
    })
  }, [events, selectedClubId, searchQuery])

  // Sekmelere göre ayrım ve sıralama
  const upcomingEvents = useMemo(() => {
    return baseFilteredEvents
      .filter((event) => isUpcomingEvent(event.event_date))
      .sort((a, b) => compareUpcomingDates(a.event_date, b.event_date))
  }, [baseFilteredEvents])

  const pastEvents = useMemo(() => {
    return baseFilteredEvents
      .filter((event) => !isUpcomingEvent(event.event_date))
      .sort((a, b) => comparePastDates(a.event_date, b.event_date))
  }, [baseFilteredEvents])

  const totalUpcomingCount = useMemo(
    () => events.filter((event) => isUpcomingEvent(event.event_date)).length,
    [events]
  )

  const displayedEvents = activeTab === 'upcoming' ? upcomingEvents : pastEvents
  const hasActiveFilters =
    selectedClubId !== 'all' || searchQuery.trim().length > 0

  const resetFilters = () => {
    setSelectedClubId('all')
    setSearchQuery('')
  }

  return (
    <div className="ambient-radar-glow flex min-h-screen w-full flex-col overflow-x-clip">
      {/* Üst Kısım (Header) */}
      <header
        className="border-b border-slate-800/80 bg-[#070b14]/80 backdrop-blur-xl"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="mx-auto max-w-7xl px-3.5 py-4 sm:px-6 sm:py-7 lg:px-8">
          <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
            <div className="flex items-start gap-3 sm:gap-4">
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-gradient-to-br from-cyan-500/20 via-sky-500/10 to-emerald-500/15 shadow-lg shadow-cyan-950/50 sm:h-13 sm:w-13 sm:rounded-2xl">
                <Radar className="h-5 w-5 text-cyan-300 sm:h-7 sm:w-7" />
                <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5 sm:h-3 sm:w-3">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 sm:h-3 sm:w-3" />
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-xl font-extrabold tracking-tight text-white sm:text-3xl">
                    ÇOMÜ Radar
                  </h1>
                  <span className="inline-flex rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-300 sm:px-2.5 sm:text-[11px]">
                    Kampüs Canlı
                  </span>
                </div>
                <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-slate-400 sm:mt-1 sm:text-base">
                  Çanakkale Onsekiz Mart Üniversitesi öğrenci kulüplerinin
                  etkinlik, seminer, atölye ve duyurularını tek ekranda takip et.
                </p>
              </div>
            </div>

            {/* İstatistikler, Yenileme ve Yükleme Butonu (mobilde taşmadan düzenli hizalı) */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
              <div className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0d1424]/90 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 sm:min-h-[38px] sm:gap-2 sm:px-3.5 sm:py-2 sm:text-xs">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span className="tabular-nums font-semibold text-white">
                  {loading ? '—' : totalUpcomingCount}
                </span>
                <span className="text-slate-400">yaklaşan</span>
              </div>

              <div className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0d1424]/90 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 sm:min-h-[38px] sm:gap-2 sm:px-3.5 sm:py-2 sm:text-xs">
                <Users className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="tabular-nums font-semibold text-white">
                  {loading ? '—' : clubOptions.length}
                </span>
                <span className="text-slate-400">kulüp</span>
              </div>

              <button
                type="button"
                onClick={() => void loadData(true)}
                disabled={loading || refreshing}
                title="Etkinlikleri yenile"
                aria-label="Etkinlikleri yenile"
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-[#0d1424]/90 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 transition-colors hover:border-cyan-500/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[38px] sm:px-3 sm:py-2 sm:text-xs"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-cyan-400' : ''}`}
                />
                <span>Yenile</span>
              </button>

              {pwa.canInstallNative && (
                <button
                  type="button"
                  onClick={() => void pwa.promptInstall()}
                  disabled={pwa.isInstalling}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 transition-colors hover:border-cyan-400/70 hover:bg-cyan-500/25 hover:text-white disabled:opacity-50 sm:min-h-[38px] sm:px-3 sm:py-2 sm:text-xs"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span>Uygulamayı Yükle</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Ana İçerik */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-3.5 py-5 sm:px-6 sm:py-8 lg:px-8">
        {/* Filtre & Sekme Çubuğu */}
        <section
          aria-label="Etkinlik filtreleri"
          className="mb-6 rounded-2xl border border-slate-800/90 bg-[#0c1322]/85 p-3 shadow-xl shadow-black/25 backdrop-blur-md sm:mb-7 sm:p-4"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-3.5">
            {/* Sekmeler */}
            <div
              role="tablist"
              aria-label="Etkinlik zaman filtresi"
              className="grid grid-cols-2 rounded-xl border border-slate-800 bg-[#070b14]/90 p-1 lg:inline-flex"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'upcoming'}
                onClick={() => setActiveTab('upcoming')}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-all sm:gap-2 sm:px-4 sm:text-sm ${
                  activeTab === 'upcoming'
                    ? 'bg-gradient-to-r from-cyan-500/20 to-sky-500/20 text-cyan-200 ring-1 ring-cyan-400/40 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <CalendarClock className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span>
                  Yaklaşan<span className="hidden sm:inline"> Etkinlikler</span>
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums sm:px-2 ${
                    activeTab === 'upcoming'
                      ? 'bg-cyan-500/25 text-cyan-100'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {loading ? '…' : upcomingEvents.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'past'}
                onClick={() => setActiveTab('past')}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-all sm:gap-2 sm:px-4 sm:text-sm ${
                  activeTab === 'past'
                    ? 'bg-slate-800/90 text-slate-100 ring-1 ring-slate-600/60 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <History className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span>
                  Geçmiş<span className="hidden sm:inline"> Etkinlikler</span>
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums sm:px-2 ${
                    activeTab === 'past'
                      ? 'bg-slate-700 text-slate-100'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {loading ? '…' : pastEvents.length}
                </span>
              </button>
            </div>

            {/* Arama ve Kulüp Seçimi */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3 lg:flex-1 lg:justify-end">
              {/* Arama Kutusu */}
              <div className="relative flex-1 lg:max-w-xs">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Etkinlik, açıklama veya konum ara..."
                  aria-label="Etkinlik ara"
                  className="min-h-[42px] w-full rounded-xl border border-slate-800 bg-[#070b14]/90 py-2 pl-10 pr-9 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-cyan-500/60 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Aramayı temizle"
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* 80+ Kulüp İçin Kompakt Dropdown Seçici */}
              <div className="relative sm:w-64">
                <Filter className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cyan-400/80" />
                <select
                  value={selectedClubId}
                  onChange={(e) => setSelectedClubId(e.target.value)}
                  aria-label="Kulübe göre filtrele"
                  className="min-h-[42px] w-full cursor-pointer appearance-none rounded-xl border border-slate-800 bg-[#070b14]/90 py-2 pl-10 pr-9 text-sm text-slate-100 transition-colors focus:border-cyan-500/60 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                >
                  <option value="all">
                    Tüm Kulüpler ({clubOptions.length})
                  </option>
                  {clubOptions.map((club) => (
                    <option key={club.id} value={club.id}>
                      {club.eventCount > 0
                        ? `${club.name} (${club.eventCount})`
                        : club.name}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  ▾
                </span>
              </div>
            </div>
          </div>

          {/* Tek Satır Yatay Kaydırılabilir Popüler/Aktif Kulüp Çipleri */}
          {quickFilterClubs.length > 0 && (
            <div className="no-scrollbar mt-3 flex flex-nowrap items-center gap-1.5 overflow-x-auto border-t border-slate-800/70 pt-3 pb-0.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setSelectedClubId('all')}
                className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  selectedClubId === 'all'
                    ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <span>Tümü</span>
              </button>
              {quickFilterClubs.map((club) => {
                const isSelected = selectedClubId === club.id
                return (
                  <button
                    key={club.id}
                    type="button"
                    onClick={() =>
                      setSelectedClubId(isSelected ? 'all' : club.id)
                    }
                    className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      isSelected
                        ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                        : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <span>{club.name}</span>
                    {club.eventCount > 0 && (
                      <span
                        className={`rounded-full px-1.5 text-[10px] font-semibold tabular-nums ${
                          isSelected
                            ? 'bg-cyan-400/25 text-cyan-100'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {club.eventCount}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </section>

        {/* Hata Durumu */}
        {error && (
          <div className="mb-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-500/30 bg-rose-950/25 p-4 text-sm text-rose-200 sm:flex-row sm:items-center sm:p-5">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <p className="font-semibold text-rose-100">
                  Etkinlikler yüklenemedi
                </p>
                <p className="mt-0.5 text-xs text-rose-300/90">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadData(false)}
              className="min-h-[40px] shrink-0 rounded-xl border border-rose-400/40 bg-rose-500/20 px-4 py-2 text-xs font-semibold text-rose-100 transition-colors hover:bg-rose-500/30"
            >
              Tekrar Dene
            </button>
          </div>
        )}

        {/* İçerik Alanı */}
        {loading ? (
          <EventsGridSkeleton count={6} />
        ) : displayedEvents.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-800 bg-[#0c1322]/60 px-5 py-14 text-center sm:px-6 sm:py-16">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 text-cyan-400">
              <Radar className="h-7 w-7 opacity-80" />
            </div>
            <h2 className="font-display text-lg font-bold text-slate-100">
              {hasActiveFilters
                ? 'Aramana uygun etkinlik bulunamadı'
                : activeTab === 'upcoming'
                  ? 'Henüz yaklaşan etkinlik görünmüyor'
                  : 'Geçmiş etkinlik kaydı bulunmuyor'}
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-slate-400">
              {hasActiveFilters
                ? 'Farklı bir arama kelimesi deneyebilir veya kulüp filtresini temizleyebilirsin.'
                : 'Kulüpler yeni etkinlik paylaştıkça ÇOMÜ Radar otomatik olarak güncellenecektir.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25"
              >
                <X className="h-3.5 w-3.5" />
                <span>Filtreleri Temizle</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
            {displayedEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                onSelect={setSelectedEvent}
              />
            ))}
          </div>
        )}

        {/* Aylık Etkinlik Takvimi */}
        <EventCalendar
          events={clubFilteredEvents}
          selectedClubName={selectedClubName}
          loading={loading}
          onSelectEvent={setSelectedEvent}
        />
      </main>

      {/* Alt Bilgi */}
      <footer
        className="mt-auto border-t border-slate-800/70 bg-[#070b14]/80 py-5"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-center text-xs text-slate-500 sm:flex-row sm:px-6 sm:text-left lg:px-8">
          <p className="flex items-center gap-1.5">
            <Radar className="h-3.5 w-3.5 shrink-0 text-cyan-400/80" />
            <span>
              ÇOMÜ Radar — Çanakkale Onsekiz Mart Üniversitesi Kampüs Etkinlik Radarı
            </span>
          </p>
          <p>Veriler kulüp Instagram paylaşımlarından otomatik derlenir.</p>
        </div>
      </footer>

      {/* Etkinlik Detay Modalı */}
      <EventModal
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
      />

      {/* PWA Kurulum / iOS Ana Ekrana Ekle Önerisi */}
      <PwaInstallBanner
        canInstallNative={pwa.canInstallNative}
        showIosHint={pwa.showIosHint}
        isDismissed={pwa.isDismissed}
        isInstalling={pwa.isInstalling}
        onInstall={() => void pwa.promptInstall()}
        onDismiss={pwa.dismiss}
      />
    </div>
  )
}
