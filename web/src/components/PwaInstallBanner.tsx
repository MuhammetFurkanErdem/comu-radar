import { Download, PlusSquare, Radar, Share, X } from 'lucide-react'

interface PwaInstallBannerProps {
  canInstallNative: boolean
  showIosHint: boolean
  isDismissed: boolean
  isInstalling: boolean
  onInstall: () => void
  onDismiss: () => void
}

export function PwaInstallBanner({
  canInstallNative,
  showIosHint,
  isDismissed,
  isInstalling,
  onInstall,
  onDismiss,
}: PwaInstallBannerProps) {
  if (isDismissed || (!canInstallNative && !showIosHint)) {
    return null
  }

  return (
    <div
      role="region"
      aria-label="Uygulama yükleme önerisi"
      className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-lg sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[400px]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="relative overflow-hidden rounded-2xl border border-cyan-500/35 bg-[#0c1528]/95 p-3.5 shadow-2xl shadow-black/75 backdrop-blur-xl sm:p-4">
        <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-cyan-500/15 blur-2xl" />

        <div className="relative flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-gradient-to-br from-cyan-500/20 to-emerald-500/15 text-cyan-300">
            <Radar className="h-5 w-5" />
          </div>

          <div className="min-w-0 flex-1 pr-6">
            {canInstallNative ? (
              <>
                <p className="font-display text-sm font-bold text-white">
                  ÇOMÜ Radar&apos;ı Uygulama Olarak Yükle
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                  Ana ekranından tek dokunuşla aç, kampüs etkinliklerini hızlıca takip et.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onInstall}
                    disabled={isInstalling}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-md shadow-cyan-950/40 transition-all hover:from-cyan-400 hover:to-sky-400 disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isInstalling ? 'Yükleniyor...' : 'Uygulamayı Yükle'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-700/80 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                  >
                    Sonra
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="font-display text-sm font-bold text-white">
                  Ana Ekrana Ekle
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-1 text-xs leading-relaxed text-slate-300">
                  <span>Ana ekrana eklemek için</span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 font-semibold text-cyan-200">
                    <Share className="h-3 w-3" />
                    <span>Paylaş</span>
                  </span>
                  <span>→</span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 font-semibold text-emerald-200">
                    <PlusSquare className="h-3 w-3" />
                    <span>Ana Ekrana Ekle</span>
                  </span>
                </p>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Bildirimi kapat"
            className="absolute right-0 top-0 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
