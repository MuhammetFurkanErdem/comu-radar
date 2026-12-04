import { useCallback, useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed'
    platform: string
  }>
  prompt: () => Promise<void>
}

const DISMISS_STORAGE_KEY = 'comu_radar_pwa_banner_dismissed_v1'

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const mqStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches ?? false
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  )
  return mqStandalone || iosStandalone
}

function detectIosSafari(): boolean {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent
  const isIosDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)
  if (!isIosDevice) return false

  // iOS üzerindeki Chrome/Firefox/Edge değil, doğrudan Safari
  const isOtherIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)
  const isSafari = /Safari/.test(ua)
  return isSafari && !isOtherIosBrowser
}

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone())
  const [isIosSafari] = useState<boolean>(() => detectIosSafari())
  const [isDismissed, setIsDismissed] = useState<boolean>(() => readDismissed())
  const [isInstalling, setIsInstalling] = useState(false)

  useEffect(() => {
    const mediaQuery = window.matchMedia?.('(display-mode: standalone)')
    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setIsInstalled(true)
        setDeferredPrompt(null)
      }
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      setDeferredPrompt(event as BeforeInstallPromptEvent)
    }

    const handleAppInstalled = () => {
      setIsInstalled(true)
      setDeferredPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)
    mediaQuery?.addEventListener?.('change', handleDisplayModeChange)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
      mediaQuery?.removeEventListener?.('change', handleDisplayModeChange)
    }
  }, [])

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt || isInstalling) return false
    setIsInstalling(true)
    try {
      await deferredPrompt.prompt()
      const choice = await deferredPrompt.userChoice
      if (choice.outcome === 'accepted') {
        setIsInstalled(true)
        setDeferredPrompt(null)
        return true
      }
      return false
    } finally {
      setIsInstalling(false)
    }
  }, [deferredPrompt, isInstalling])

  const dismiss = useCallback(() => {
    setIsDismissed(true)
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, '1')
    } catch {
      // localStorage erişilemezse sessizce geç
    }
  }, [])

  const canInstallNative = !isInstalled && deferredPrompt !== null
  const showIosHint = !isInstalled && !canInstallNative && isIosSafari

  return {
    canInstallNative,
    showIosHint,
    isInstalled,
    isDismissed,
    isInstalling,
    promptInstall,
    dismiss,
  }
}
