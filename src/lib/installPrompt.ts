import { useSyncExternalStore } from 'react'

/** Chrome/Edge/Android install prompt. Fires once, early — often before sign-in — so capture it at startup. */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(listener => listener())

export function startInstallPromptCapture(): void {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); deferred = event as InstallPromptEvent; emit() })
  window.addEventListener('appinstalled', () => { deferred = null; installed = true; emit() })
}

export function consumeInstallPrompt(): InstallPromptEvent | null {
  const prompt = deferred
  deferred = null // a prompt event can only be used once
  emit()
  return prompt
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export function useInstallPromptEvent(): InstallPromptEvent | null { return useSyncExternalStore(subscribe, () => deferred, () => null) }
export function useAppInstalledEvent(): boolean { return useSyncExternalStore(subscribe, () => installed, () => false) }
