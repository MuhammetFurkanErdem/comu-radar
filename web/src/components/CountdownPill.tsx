import { Clock, Sparkles } from 'lucide-react'
import type { CountdownBadge } from '../utils/date'

interface CountdownPillProps {
  badge: CountdownBadge
  className?: string
}

const TONE_STYLES: Record<CountdownBadge['tone'], string> = {
  today:
    'border-emerald-400/40 bg-emerald-500/20 text-emerald-200 shadow-emerald-950/50',
  tomorrow:
    'border-amber-400/40 bg-amber-500/20 text-amber-200 shadow-amber-950/50',
  soon: 'border-cyan-400/40 bg-cyan-500/20 text-cyan-100 shadow-cyan-950/50',
  upcoming:
    'border-sky-400/30 bg-slate-900/80 text-sky-200 shadow-slate-950/60',
  past: 'border-slate-600/40 bg-slate-900/80 text-slate-300 shadow-slate-950/60',
  unknown:
    'border-slate-700/50 bg-slate-900/80 text-slate-400 shadow-slate-950/60',
}

export function CountdownPill({ badge, className = '' }: CountdownPillProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tracking-wide backdrop-blur-md shadow-lg ${TONE_STYLES[badge.tone]} ${className}`}
    >
      {badge.tone === 'today' ? (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
        </span>
      ) : badge.tone === 'tomorrow' ? (
        <Sparkles className="h-3 w-3 text-amber-300" />
      ) : (
        <Clock className="h-3 w-3 opacity-80" />
      )}
      <span>{badge.label}</span>
    </span>
  )
}
