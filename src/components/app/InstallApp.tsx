import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowUp, Check, Copy, Download, Monitor, MoreVertical, PlusSquare, Smartphone, Tablet } from 'lucide-react'
import { Button, Modal } from '../ui'
import { consumeInstallPrompt, useInstallPromptEvent, useAppInstalledEvent } from '../../lib/installPrompt'
import { requestAppInstall, type InstallResult } from '../../lib/requestAppInstall'
import { useAutoUpdateBlocker } from './useAutoUpdateBlocker'
import { detectInstallEnvironment, isStandaloneDisplay, shareableAppUrl, type InstallEnvironment } from '../../lib/installPlatform'

/** The iOS Share glyph (square with an up arrow), drawn inline so the guide matches what Bridget sees in Safari. */
function ShareGlyph({ size = 22 }: { size?: number }) {
  return <svg className="app-install-glyph" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 15V3.5M8 7l4-4 4 4" />
    <path d="M8.5 10H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1.5" />
  </svg>
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return <li className="app-install-step"><span className="app-install-step-n" aria-hidden="true">{n}</span><div>{children}</div></li>
}

function currentEnvironment(): InstallEnvironment {
  return detectInstallEnvironment({ userAgent: navigator.userAgent, platform: navigator.platform, maxTouchPoints: navigator.maxTouchPoints })
}

function CopyLink() {
  const [copied, setCopied] = useState(false)
  const url = shareableAppUrl(import.meta.env.DEV ? { origin: 'https://cm-audio.vercel.app' } : window.location)
  const [error, setError] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true); setError('')
    } catch { setError('Could not copy automatically. Select and copy the link above.') }
  }
  return <div className="app-install-copy">
    <code>{url}</code>
    <Button variant="secondary" block onClick={() => void copy()} iconLeft={copied ? <Check size={16}/> : <Copy size={16}/>}>{copied ? 'Link copied' : 'Copy link'}</Button>
    {copied && <span role="status" className="sr-only">App link copied</span>}
    {error && <p role="alert">{error}</p>}
  </div>
}

function IosGuide({ env }: { env: InstallEnvironment }) {
  const device = env.tablet ? 'iPad' : 'iPhone'
  if (env.needsSafari) {
    return <div className="app-install-guide">
      <p>{env.browser === 'in-app' ? 'This page is open inside another app.' : `You’re not in Safari.`} To put Checkmark on your {device}, open it in <strong>Safari</strong> first.</p>
      <ol className="app-install-steps">
        <Step n={1}>Tap <strong>Copy link</strong> below.</Step>
        <Step n={2}>Open <strong>Safari</strong> and paste the link in the address bar.</Step>
        <Step n={3}>Tap <strong>Install app</strong> again for the picture guide.</Step>
      </ol>
      <CopyLink />
    </div>
  }
  return <div className="app-install-guide">
    <p>Add Checkmark to your {device} Home Screen. It takes four taps.</p>
    <ol className="app-install-steps">
      <Step n={1}>Tap the <span className="app-install-chip"><ShareGlyph size={16}/> Share</span> button {env.tablet ? 'at the top of Safari' : 'in Safari’s bottom bar'}. <span className="app-install-hint">Don’t see it? Tap <strong>⋯</strong> first.</span></Step>
      <Step n={2}>Scroll the sheet and tap <span className="app-install-chip"><PlusSquare size={16}/> Add to Home Screen</span>.</Step>
      <Step n={3}>Leave <strong>Open as Web App</strong> on, then tap <strong>Add</strong>.</Step>
      <Step n={4}>Open <strong>Checkmark</strong> from your Home Screen and sign in.</Step>
    </ol>
  </div>
}

function BrowserGuide({ env }: { env: InstallEnvironment }) {
  if (env.os === 'android') return <div className="app-install-guide">
    <p>Add Checkmark to your Android home screen.</p>
    <ol className="app-install-steps">
      <Step n={1}>In Chrome, tap the <span className="app-install-chip"><MoreVertical size={16}/> menu</span> in the top-right corner.</Step>
      <Step n={2}>Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>).</Step>
      <Step n={3}>Tap <strong>Install</strong>, then open Checkmark from your home screen.</Step>
    </ol>
  </div>
  if (env.browser === 'safari') return <div className="app-install-guide">
    <ol className="app-install-steps">
      <Step n={1}>Open this website in <strong>Safari</strong> on your Mac.</Step>
      <Step n={2}>Choose <strong>File → Add to Dock</strong> from the menu at the very top of your screen, then click <strong>Add</strong>.</Step>
      <Step n={3}>Open <strong>Checkmark</strong> from your Dock.</Step>
    </ol>
    <p className="app-install-hint">Requires macOS Sonoma 14 or newer. You can also install with Chrome or Edge.</p>
  </div>
  if (env.browser === 'firefox') return <div className="app-install-guide">
    <p>Firefox can’t install web apps on computers. Open this page in Chrome or Edge, then tap <strong>Install app</strong> again.</p>
  </div>
  return <div className="app-install-guide">
    <p>Look for the <span className="app-install-chip"><Download size={16}/> Install</span> icon at the right end of the address bar in Chrome or Edge, then click <strong>Install</strong>. If it isn’t there, open the browser menu and choose <strong>Install Checkmark</strong> (or <strong>Apps → Install this site as an app</strong>).</p>
  </div>
}

/** Arrow that points at Safari's Share button while the iOS guide is open. */
function SharePointer({ tablet }: { tablet: boolean }) {
  return createPortal(
    <div className={`app-share-pointer ${tablet ? 'is-top' : 'is-bottom'}`} aria-hidden="true">
      {tablet ? <><ArrowUp size={30} strokeWidth={3}/><span><ShareGlyph size={16}/> Share is up here</span></> : <><span><ShareGlyph size={16}/> Share is down here</span><ArrowDown size={30} strokeWidth={3}/></>}
    </div>,
    document.body,
  )
}

type Device = 'computer' | 'ipad' | 'phone'

export default function InstallApp() {
  const [open, setOpen] = useState(false)
  const [installed, setInstalled] = useState(() => isStandaloneDisplay(query => window.matchMedia(query).matches, (navigator as Navigator & { standalone?: boolean }).standalone, navigator.userAgent))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const promptEvent = useInstallPromptEvent()
  const installedEvent = useAppInstalledEvent()
  const [result, setResult] = useState<InstallResult | null>(null)
  useAutoUpdateBlocker(open || busy)
  const env = useMemo(currentEnvironment, [])
  const [device, setDevice] = useState<Device>(() => env.tablet ? 'ipad' : env.os === 'desktop' ? 'computer' : 'phone')
  const isInstalled = installed
  const isCurrentDevice = device === (env.tablet ? 'ipad' : env.os === 'desktop' ? 'computer' : 'phone')
  const iosEnv: InstallEnvironment = env.os === 'ios' && isCurrentDevice
    ? env : { os: 'ios', browser: 'safari', tablet: device === 'ipad', needsSafari: false }

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)')
    const update = () => setInstalled(isStandaloneDisplay(query => window.matchMedia(query).matches, (navigator as Navigator & { standalone?: boolean }).standalone, navigator.userAgent))
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  async function install() {
    setBusy(true); setError(''); setResult(null)
    const outcome = await requestAppInstall(consumeInstallPrompt())
    setResult(outcome)
    if (outcome === 'failed') setError('Your browser could not start installation. Follow the steps below to install from its menu.')
    setBusy(false)
  }

  function openInstaller() {
    setOpen(true); setError(''); setResult(null)
    if (env.os !== 'desktop' && promptEvent && !import.meta.env.DEV) void install()
  }

  if (isInstalled) return null

  return <>
    <Button className="app-download-button" size="lg" iconLeft={<Download size={19} aria-hidden="true"/>} onClick={openInstaller} loading={busy} data-native-install={promptEvent ? 'true' : 'false'}>Download the app</Button>
    {createPortal(
      <div className="app-global-dialog"><Modal open={open} onClose={() => setOpen(false)} title="Get Checkmark Workspace" size="lg" locked={busy}>
        <div className="app-install-guide">
          <p>Download the desktop app for your computer, or add Workspace to your iPad or phone.</p>
          <div className="app-install-devices" role="group" aria-label="Choose a device">
            {([{ id: 'computer', label: 'Computer', Icon: Monitor }, { id: 'ipad', label: 'iPad', Icon: Tablet }, { id: 'phone', label: 'Phone', Icon: Smartphone }] as const).map(({ id, label, Icon }) => <button key={id} type="button" className="focus-ring" aria-pressed={device === id} onClick={() => setDevice(id)}><Icon size={24} aria-hidden="true"/>{label}</button>)}
          </div>
          {(installedEvent || result === 'accepted') && <p role="status" className="app-install-status"><Check size={18} aria-hidden="true"/>Installation accepted. Look for Checkmark in your apps, Dock, or home screen.</p>}
          {result === 'dismissed' && <p role="status">Installation was canceled. You can still install using the browser steps below.</p>}
          {device !== 'computer' && !busy && !promptEvent && !installedEvent && result !== 'accepted' && isCurrentDevice && <div className="app-install-status" role="status"><strong>Finish in your browser</strong><p>This browser hasn’t offered an install prompt. Use the steps below in Safari, Chrome, or Edge. If you’re viewing this inside another app, copy the link and open it in one of those browsers first.</p></div>}
          {device !== 'computer' && !isInstalled && isCurrentDevice && (import.meta.env.DEV
            ? <p>This is a local preview. <a className="text-gold underline" href="https://cm-audio.vercel.app/projects" target="_blank" rel="noreferrer">Open the live website</a> to install.</p>
            : (promptEvent || busy) && <Button block size="lg" onClick={() => void install()} loading={busy} iconLeft={<Download size={18} aria-hidden="true"/>}>Install on this device</Button>)}
          {device === 'computer' && <>
            <div className="app-desktop-downloads">
              <a className="app-desktop-download focus-ring" href="/download/mac" download><Download size={24}/><span><strong>Download for Mac</strong><small>v1.1.1 · Apple silicon and Intel · .dmg</small></span></a>
              <a className="app-desktop-download focus-ring" href="https://github.com/CheckmarkAudio/Dashboard-V3/releases/download/desktop-v1.1.1/Checkmark-Workspace-1.1.1-win-x64.exe" download><Download size={24}/><span><strong>Download for Windows</strong><small>v1.1.1 · Windows 10 or newer · .exe</small></span></a>
            </div>
            <ol className="app-install-steps">
              <Step n={1}>Click the download for your computer above.</Step>
              <Step n={2}><strong>Mac:</strong> quit Workspace, open the disk image and drag Checkmark Workspace into Applications. Choose Replace if prompted. <strong>Windows:</strong> open the downloaded installer and follow its steps.</Step>
              <Step n={3}>Open <strong>Checkmark Workspace</strong> and sign in. On Mac, choose Comet, Nova or Fuzz under <strong>View → Choose companion</strong>.</Step>
            </ol>
            <p className="app-install-note">These installers lack verified publisher signatures. Apple has not notarized this Mac build. If your computer blocks it or reports malware, stop and use Workspace in your browser.</p>
            <details><summary>Prefer to install through your browser?</summary>
              {promptEvent && isCurrentDevice && <Button block onClick={() => void install()} loading={busy}>Install browser app</Button>}
              <h3>Mac · Safari</h3><BrowserGuide env={{ os: 'desktop', browser: 'safari', tablet: false, needsSafari: false }}/>
              <h3>Chrome / Edge</h3><BrowserGuide env={{ os: 'desktop', browser: 'chrome', tablet: false, needsSafari: false }}/>
            </details>
          </>}
          {device === 'ipad' && <div><h3>On your iPad · Safari</h3><IosGuide env={iosEnv}/></div>}
          {device === 'phone' && <>
            <div><h3>iPhone · Safari</h3><IosGuide env={iosEnv}/></div>
            <div><h3>Android · Chrome</h3><BrowserGuide env={{ os: 'android', browser: 'chrome', tablet: false, needsSafari: false }}/></div>
          </>}
          <div className="app-install-link-box"><h3>App link · open on any device</h3><CopyLink /></div>
          {error && <p role="alert">{error}</p>}
          <p className="app-install-note">Workspace pages update automatically. New desktop features may require another download. Sign in with your Checkmark account; an internet connection is needed to load work and send messages.</p>
        </div>
      </Modal></div>, document.body,
    )}
    {open && isCurrentDevice && env.os === 'ios' && !env.needsSafari && <SharePointer tablet={env.tablet} />}
  </>
}
