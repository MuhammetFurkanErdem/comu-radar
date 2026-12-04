import { Clock, Sparkles } from 'lucide-react'
import type { CountdownBadge } from '../utils/date'

interface CountdownPillProps {
  badge: CountdownBadge
  className?: string
}

const TONE_STYLES: Record<CountdownBadge['tone'], string> = {
  today: 'border-emerald-400/60 text-emerald-300',
  tomorrow: 'border-amber-400/60 text-amber-300',
  soon: 'border-sky-400/60 text-sky-300',
  upcoming: 'border-sky-400/60 text-sky-300',
  past: 'border-slate-500/60 text-slate-300',
  unknown: 'border-slate-500/60 text-slate-300',
}

const ICON_STYLES: Record<CountdownBadge['tone'], string> = {
  today: 'text-emerald-400',
  tomorrow: 'text-amber-300',
  soon: 'text-sky-300',
  upcoming: 'text-sky-300',
  past: 'text-slate-400',
  unknown: 'text-slate-400',
}

export function CountdownPill({ badge, className = '' }: CountdownPillProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border bg-slate-950/90 px-2.5 py-1 text-xs font-semibold tracking-wide backdrop-blur-md shadow-md shadow-black/50 ${TONE_STYLES[badge.tone]} ${className}`}
    >
      {badge.tone === 'today' ? (
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
        </span>
      ) : badge.tone === 'tomorrow' ? (
        <Sparkles className={`h-3.5 w-3.5 shrink-0 ${ICON_STYLES.tomorrow}`} />
      ) : (
        <Clock className={`h-3.5 w-3.5 shrink-0 ${ICON_STYLES[badge.tone]}`} />
      )}
      <span>{badge.label}</span>
    </span>
  )
}
