import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MoveDiagonal2 } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import './TaskImage.css'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'

export async function taskImage(file: File) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 15 * 1024 * 1024) throw new Error('Choose a PNG, JPEG or WebP up to 15 MB.')
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
    const image = canvas.toDataURL('image/jpeg',0.88)
    if (image.length > 2800000) throw new Error('Choose a smaller image.')
    return image
  } finally { bitmap.close() }
}

// Keep private attachment bytes in this tab, out of the OS drag payload.
export const TASK_PHOTO = 'application/x-checkmark-task-photo'
let draggedPhoto: {token:string; image:string} | undefined
export function readDraggedPhoto(data: DataTransfer) {
  if (draggedPhoto && data.getData(TASK_PHOTO) === draggedPhoto.token) return draggedPhoto.image
}

const minimum = 96
const initial = 192

function savedWidth(key: string) {
  try {
    const n = Number(localStorage.getItem(key))
    if (Number.isFinite(n) && n >= minimum) return n
  } catch { /* Storage may be blocked. */ }
  return initial
}

export function TaskImage({ id }: { id: string }) {
  const { user } = useAuth()
  const key = `task-image-width:${user?.id}:${id}`
  return <Preview key={key} id={id} storageKey={key} />
}

function Preview({ id, storageKey }: { id: string; storageKey: string }) {
  const container = useRef<HTMLDivElement>(null)
  const viewer = useRef<HTMLDialogElement>(null)
  const drag = useRef<{ x: number; width: number; pointer: number } | null>(null)
  const [width, setWidth] = useState(() => savedWidth(storageKey))
  const [available, setAvailable] = useState(initial)
  const [visible, setVisible] = useState(false)
  const grip = useRef<HTMLDivElement>(null)
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    const el = container.current!
    const resize = new ResizeObserver(([entry]) => {
      if (entry) setAvailable(Math.max(minimum, Math.floor(entry.contentRect.width)))
    })
    resize.observe(el)
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setVisible(true)
        observer.disconnect()
      }
    }, { rootMargin: '400px' })
    observer.observe(el)
    return () => { observer.disconnect(); resize.disconnect() }
  }, [])

  const query = useQuery({
    queryKey: ['task-image', storageKey], enabled: visible, staleTime: 300000,
    queryFn: async () => {
      const { data, error } = await supabase.from('project_task_images').select('image').eq('task_id', id).single()
      if (error) throw error
      return data.image as string
    },
  })

  useEffect(() => {
    const handle = grip.current
    if (!handle || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        handle.classList.add('hint-resize')
        observer.disconnect()
      }
    })
    observer.observe(handle)
    return () => observer.disconnect()
  }, [query.data, broken])

  const shown = Math.min(width, available)
  function change(next: number, commit = false) {
    const size = Math.max(minimum, Math.min(available, Math.round(next)))
    setWidth(size)
    if (commit) {
      try { localStorage.setItem(storageKey, String(size)) } catch { /* Keep session size. */ }
    }
  }

  return <div ref={container} className="task-photo">
    {query.isError || broken ? <button type="button" className="focus-ring underline" onClick={() => {
      setBroken(false)
      void query.refetch()
    }}>Retry image</button> : !query.data ? <div role="status" aria-label="Loading image" className="task-photo-loading" /> :
      <div className="task-photo-frame" style={{ width: shown }}>
        <button type="button" className="task-photo-open focus-ring" aria-label="Enlarge task image" draggable
          onDragStart={e => {
            if (!query.data) return
            draggedPhoto = { token:crypto.randomUUID(), image:query.data }
            e.dataTransfer.clearData()
            e.dataTransfer.setData(TASK_PHOTO, draggedPhoto.token)
            e.dataTransfer.effectAllowed = 'copy'
          }}
          onDragEnd={() => { draggedPhoto = undefined }}
          onClick={() => viewer.current?.showModal()}>
          <img alt="Task attachment" src={query.data} draggable={false} onError={() => setBroken(true)} />
        </button>
        <div ref={grip} role="slider" tabIndex={0} className="task-photo-grip focus-ring"
          aria-label="Resize task image" title="Drag to resize" aria-valuemin={minimum} aria-valuemax={available}
          aria-valuenow={shown} aria-valuetext={shown + ' pixels'}
          onPointerDown={e => {
            if (e.button !== 0 || !e.isPrimary) return
            e.stopPropagation()
            e.currentTarget.classList.remove('hint-resize')
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { x: e.clientX, width: shown, pointer: e.pointerId }
          }}
          onPointerMove={e => {
            const start = drag.current
            if (start?.pointer === e.pointerId) change(start.width + e.clientX - start.x)
          }}
          onPointerUp={e => {
            const start = drag.current
            if (start?.pointer !== e.pointerId) return
            drag.current = null
            change(start.width + e.clientX - start.x, true)
          }}
          onLostPointerCapture={() => { drag.current = null }}
          onKeyDown={e => {
            const sizes: Record<string, number> = { ArrowRight: shown+16, ArrowUp: shown+16, ArrowLeft: shown-16, ArrowDown: shown-16, Home: minimum, End: available }
            const next = sizes[e.key]
            if (typeof next !== 'number') return
            e.preventDefault()
            e.stopPropagation()
            change(next, true)
          }}>
          <MoveDiagonal2 size={16} aria-hidden />
        </div>
        {createPortal(<dialog className="task-photo-viewer" ref={viewer} aria-label="Task image"
          onClick={e => { if (e.target === e.currentTarget) viewer.current?.close() }}>
          <button type="button" aria-label="Close image" onClick={() => viewer.current?.close()}>
            <img alt="Enlarged task attachment" src={query.data} />
          </button>
        </dialog>, document.body)}
      </div>}
  </div>
}
