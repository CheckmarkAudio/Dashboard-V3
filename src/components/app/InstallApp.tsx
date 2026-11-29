import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowUp, Check, Copy, Download, MoreVertical, PlusSquare } from 'lucide-react'
import { Button, Modal } from '../ui'
import { consumeInstallPrompt, useAppInstalledEvent, useInstallPromptEvent } from '../../lib/installPrompt'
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
  const url = shareableAppUrl(window.location)
  async function copy() {
    try { await navigator.clipboard.writeText(url) } catch {
      const field = document.createElement('input')
      field.value = url; document.body.appendChild(field); field.select()
      try { document.execCommand('copy') } finally { field.remove() }
    }
    setCopied(true); window.setTimeout(() => setCopied(false), 2500)
  }
  return <div className="app-install-copy">
    <code>{url}</code>
    <Button variant="secondary" block onClick={() => void copy()} iconLeft={copied ? <Check size={16}/> : <Copy size={16}/>}>{copied ? 'Link copied' : 'Copy link'}</Button>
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
      <Step n={1}>Tap the <span className="app-install-chip"><ShareGlyph size={16}/> Share</span> button {env.tablet ? 'at the top of Safari' : 'in Safari’s bottom bar'} — the arrow on screen points to it. <span className="app-install-hint">Don’t see it? Tap <strong>⋯</strong> first.</span></Step>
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
    <p>In Safari on a Mac, choose <strong>File → Add to Dock</strong>. Open Checkmark from your Dock and sign in.</p>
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

export default function InstallApp({ variant = 'nav' }: { variant?: 'nav' | 'link' }) {
  const [open, setOpen] = useState(false)
  const [installed, setInstalled] = useState(false)
  const [busy, setBusy] = useState(false)
  const promptEvent = useInstallPromptEvent()
  const appInstalled = useAppInstalledEvent()
  const env = useMemo(currentEnvironment, [])

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)')
    const update = () => setInstalled(isStandaloneDisplay(query => window.matchMedia(query).matches, (navigator as Navigator & { standalone?: boolean }).standalone))
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  async function onClick() {
    const native = consumeInstallPrompt()
    if (!native) { setOpen(true); return }
    setBusy(true)
    try {
      await native.prompt()
      const choice = await native.userChoice
      if (choice.outcome === 'dismissed') setOpen(true) // they said no once; keep the manual steps one tap away
    } catch { setOpen(true) } finally { setBusy(false) }
  }

  if (installed || appInstalled) return null
  const className = variant === 'link'
    ? 'app-install-login focus-ring'
    : 'app-install-link workspace-nav-item focus-ring'
  return <>
    <button type="button" className={className} onClick={() => void onClick()} disabled={busy} data-native-install={promptEvent ? 'true' : 'false'}>
      <Download size={variant === 'link' ? 14 : 18} aria-hidden="true"/>Install app
    </button>
    {/* Portal: this button lives inside the mobile drawer, whose slide-in transform would trap a fixed-position modal. */}
    {createPortal(
      <Modal open={open} onClose={() => setOpen(false)} title="Install Checkmark" size="sm">
        {env.os === 'ios' ? <IosGuide env={env} /> : <BrowserGuide env={env} />}
        <p className="app-install-note">Sign in with your Checkmark account. An internet connection is needed to load and save work.</p>
      </Modal>,
      document.body,
    )}
    {open && env.os === 'ios' && !env.needsSafari && <SharePointer tablet={env.tablet} />}
  </>
}
