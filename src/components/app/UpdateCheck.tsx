import { useState } from 'react'
import { APP_RELEASE } from '../../app/release'
import { desktopRelease } from './desktopRelease'

export default function UpdateCheck() {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [download, setDownload] = useState<string | null>(null)
  const installed = desktopRelease(navigator.userAgent, APP_RELEASE.desktopVersion)?.installed
  const build = import.meta.env.VITE_APP_BUILD_ID
  async function check() {
    setBusy(true)
    setStatus('Checking…')
    setDownload(null)
    try {
      const response = await fetch(import.meta.env.BASE_URL + 'app-release.json', {
        cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(12000),
      })
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (typeof data?.build !== 'string' || !data.build) throw new Error()
      const release = desktopRelease(navigator.userAgent, data.desktopVersion)
      if (installed && !release) throw new Error()
      if (release?.download) {
        setDownload(release.download)
        setStatus('Desktop ' + release.latest + ' available')
      } else if (data.build !== build) {
        setStatus('Workspace will update when idle.')
      } else {
        setStatus('Up to date')
      }
    } catch {
      setStatus('Could not check for updates. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return <section className="desktop-update-check text-sm" aria-label="Workspace updates">
    <div>{installed && <strong>Desktop v{installed} · </strong>}Workspace {import.meta.env.DEV ? 'preview' : build.slice(0, 7)}</div>
    <button className="focus-ring font-semibold py-2 underline" type="button" disabled={busy} onClick={check}>Check for updates</button>
    <div role="status">{status}</div>
    {download && <a className="focus-ring underline" href={download} target="_blank" rel="noreferrer">Download update</a>}
  </section>
}
