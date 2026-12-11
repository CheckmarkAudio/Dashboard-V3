export interface AppInstallPrompt {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
export type InstallResult = 'accepted' | 'dismissed' | 'unavailable' | 'failed'

/** Invoke prompt immediately, inside the original click's user activation. */
export async function requestAppInstall(prompt: AppInstallPrompt | null): Promise<InstallResult> {
  if (!prompt) return 'unavailable'
  try {
    await prompt.prompt()
    return (await prompt.userChoice).outcome
  } catch {
    return 'failed'
  }
}
