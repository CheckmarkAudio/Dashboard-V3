import { useState } from 'react'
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

export function TaskImage({id}: {id:string}) {
  const [open,setOpen] = useState(false)
  const query = useQuery({queryKey:['task-image',id],enabled:open,queryFn:async () => {
    const {data,error} = await supabase.from('project_task_images').select('image').eq('task_id',id).single()
    if (error) throw error
    return data.image as string
  }})
  return <div>
    <button type="button" className="text-xs font-semibold underline focus-ring" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide image' : 'View image'}</button>
    {open && (query.isError ? <button onClick={() => void query.refetch()}>Retry image</button> : query.data ? <img className="max-w-full rounded-lg" src={query.data} alt="Task attachment"/> : <span>Loading…</span>)}
  </div>
}
