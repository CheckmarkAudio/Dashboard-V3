import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ExternalLink, ShoppingBag } from 'lucide-react'
import { webLink, linkDetails } from '../../domain/projectTools/links'
import { unfurlLink } from '../../lib/forum/unfurl'

export function useLinkDetails(value: string) {
  const url = webLink(value.trim())
  const [ready, setReady] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setReady(url), 350)
    return () => clearTimeout(timer)
  }, [url])
  const preview = useQuery({
    queryKey: ['shopping-preview', url], enabled: !!url && ready === url,
    queryFn: () => Promise.race([unfurlLink(url), new Promise<null>(resolve => setTimeout(() => resolve(null), 6000))]), staleTime: 600000, retry: false,
  })
  return { details: url ? linkDetails(url, preview.data) : null, loading: !!url && preview.isPending }
}

export function ShoppingLink({ item }: { item: { url?: string; image?: string; name: string } }) {
  const [failed, setFailed] = useState('')
  const url = webLink(item.url)
  if (!url) return null
  const image = webLink(item.image)
  return <a href={url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-surface p-2 text-left text-text hover:border-gold">
    {image.startsWith('https://') && image !== failed
      ? <img src={image} referrerPolicy="no-referrer" loading="lazy" alt="" onError={() => setFailed(image)} className="size-16 shrink-0 rounded-md bg-white object-contain" />
      : <ShoppingBag size={24} className="mx-2 shrink-0 text-gold" />}
    <span className="min-w-0 flex-1"><strong className="line-clamp-2 text-sm break-words">{item.name}</strong><small className="block truncate text-text-muted">{new URL(url).hostname}</small></span>
    <ExternalLink size={15} className="shrink-0" />
  </a>
}
