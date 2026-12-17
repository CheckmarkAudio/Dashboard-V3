// Earlier installers identified themselves by major.minor only.
export function desktopRelease(agent: string, latest: unknown) {
  const installed = agent.match(/\bCheckmarkWorkspaceDesktop\/(\d+\.\d+(?:\.\d+)?)\b/)?.[1]
  if (!installed || typeof latest !== 'string' || !/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(latest)) return null
  const suffix = agent.includes('Windows NT') ? 'win-x64.exe' : agent.includes('Macintosh') ? 'mac-universal.dmg' : null
  if (!suffix) return null
  const current = installed.split('.').map(Number)
  const diff = latest.split('.').map((n,i) => Number(n) - (current[i] ?? 0)).find(delta => delta !== 0)
  const url = 'https://github.com/CheckmarkAudio/Dashboard-V3/releases/download/desktop-v' + latest +
    '/Checkmark-Workspace-' + latest + '-' + suffix
  return { installed, latest, download: diff && diff > 0 ? url : null }
}
