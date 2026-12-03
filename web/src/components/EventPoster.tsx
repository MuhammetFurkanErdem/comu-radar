import { useEffect, useState } from 'react'
import { CalendarDays, Radar } from 'lucide-react'

interface EventPosterProps {
  imageUrl: string | null
  title: string
  clubName?: string | null
  variant?: 'card' | 'modal'
}

export function EventPoster({
  imageUrl,
  title,
  clubName,
  variant = 'card',
}: EventPosterProps) {
  const [hasError, setHasError] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)

  useEffect(() => {
    setHasError(false)
    setIsLoaded(false)
  }, [imageUrl])

  const showFallback = !imageUrl || hasError

  if (showFallback) {
    return (
      <div className="radar-grid-bg relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#0c162b] via-[#0a1222] to-[#08131d] p-6 text-center">
        {/* Dekoratif radar halkaları */}
        <div className="pointer-events-none absolute h-52 w-52 rounded-full border border-cyan-500/15" />
        <div className="pointer-events-none absolute h-32 w-32 rounded-full border border-cyan-400/20" />
        <div className="pointer-events-none absolute h-16 w-16 rounded-full bg-cyan-500/10 blur-xl" />

        <div className="relative z-10 flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-500/30 bg-slate-900/80 text-cyan-300 shadow-lg shadow-cyan-950/50">
            {variant === 'modal' ? (
              <CalendarDays className="h-6 w-6" />
            ) : (
              <Radar className="h-6 w-6" />
            )}
          </div>
          <div className="space-y-1">
            {clubName && (
              <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300/80">
                {clubName}
              </p>
            )}
            <p className="max-w-[240px] line-clamp-2 text-xs text-slate-400">
              Afiş görseli yüklenemedi
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0a101d]">
      {!isLoaded && (
        <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-slate-800/70 via-slate-900 to-slate-800/70" />
      )}
      <img
        src={imageUrl}
        alt={`${title} etkinlik afişi`}
        loading={variant === 'card' ? 'lazy' : 'eager'}
        referrerPolicy="no-referrer"
        onLoad={() => setIsLoaded(true)}
        onError={() => setHasError(true)}
        className={`h-full w-full transition-all duration-500 ${
          variant === 'card'
            ? 'object-cover group-hover:scale-[1.03]'
            : 'object-contain'
        } ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  )
}
