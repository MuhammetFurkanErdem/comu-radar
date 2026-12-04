export function EventCardSkeleton() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0d1424]/80">
      {/* Afiş alanı */}
      <div className="relative aspect-[16/10] w-full animate-pulse bg-slate-800/70">
        <div className="absolute left-3 top-3 h-6 w-24 rounded-full bg-slate-700/80" />
      </div>

      {/* Gövde */}
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-3 flex items-center gap-2">
          <div className="h-3.5 w-32 animate-pulse rounded bg-slate-800" />
          <div className="h-4 w-20 animate-pulse rounded bg-slate-800/70" />
        </div>

        <div className="mb-2 h-5 w-4/5 animate-pulse rounded bg-slate-700/80" />
        <div className="mb-4 h-5 w-3/5 animate-pulse rounded bg-slate-700/60" />

        <div className="mb-4 space-y-2.5">
          <div className="h-4 w-44 animate-pulse rounded bg-slate-800" />
          <div className="h-4 w-52 animate-pulse rounded bg-slate-800/80" />
        </div>

        <div className="mb-5 space-y-2">
          <div className="h-3.5 w-full animate-pulse rounded bg-slate-800/70" />
          <div className="h-3.5 w-5/6 animate-pulse rounded bg-slate-800/60" />
        </div>

        <div className="mt-auto flex gap-2 border-t border-slate-800/80 pt-4">
          <div className="h-9 flex-1 animate-pulse rounded-xl bg-slate-800" />
          <div className="h-9 flex-1 animate-pulse rounded-xl bg-slate-800/70" />
        </div>
      </div>
    </div>
  )
}

export function EventsGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
      {Array.from({ length: count }).map((_, index) => (
        <EventCardSkeleton key={index} />
      ))}
    </div>
  )
}
