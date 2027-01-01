import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Headphones, Mic2 } from 'lucide-react'
import ClientApp from './ClientApp'
import Staff from './Staff'
import { createStudioDemo } from './studioDemo'
import demoAudio from './art/studio-check.mp3'
import './hubPreview.css'

export default function HubPreview() {
  const [demo] = useState(() => createStudioDemo(demoAudio))
  const [query, setQuery] = useSearchParams()
  const engineer = query.get('view') === 'engineer' || query.has('client')
  const profile = query.get('client') || query.get('artist') || 'sarah'
  const api = useMemo(() => demo.artist(profile), [demo, profile])
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => () => demo.dispose(), [demo])
  useEffect(() => {
    root.current?.scrollTo(0, 0)
  }, [profile, engineer])
  return (
    <div className="hub-demo" ref={root}>
      <div className="hub-banner">
        <div>
          <strong>Studio demo</strong>
          <span>Sample data resets when you leave</span>
        </div>
        <div role="group" aria-label="View as">
          <button aria-pressed={!engineer} onClick={() => setQuery({ artist: profile })}>
            <Mic2 /> Client
          </button>
          <button aria-pressed={engineer} onClick={() => setQuery({ client: profile })}>
            <Headphones /> Engineer
          </button>
        </div>
      </div>
      {engineer ? <Staff demoApi={demo.staff} /> : <ClientApp key={profile} api={api} />}
    </div>
  )
}
