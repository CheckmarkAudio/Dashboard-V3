import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { adjust, type Frame } from '../../domain/projectTools/canvas'

type Mode = 'move' | 'resize' | 'pan' | 'add'
type Point = { x: number; y: number }

export function useCanvasDrag(view: RefObject<HTMLDivElement | null>, plane: RefObject<HTMLDivElement | null>,
  scale: number, snap: boolean, commit: (box: Frame, added: boolean) => void) {
  const [active, setActive] = useState<Mode | null>(null)
  const cleanup = useRef<(() => void) | null>(null)
  const latest = useRef(commit)
  latest.current = commit
  useEffect(() => () => cleanup.current?.(), [])
  function start(e: PointerEvent, mode: Mode, box?: Frame) {
    const viewport = view.current, canvas = plane.current
    if (!viewport || !canvas || e.button !== 0 || !e.isPrimary || cleanup.current) return
    const handle = e.currentTarget as HTMLElement
    const node = mode === 'add' ? canvas.querySelector<HTMLElement>('.sandbox-ghost') : handle.closest<HTMLElement>('.sandbox-card')
    const origin = { x: e.clientX, y: e.clientY }
    const scroll = { x: viewport.scrollLeft, y: viewport.scrollTop }
    const pointerId = e.pointerId
    let point: Point = origin, frame = 0, moving = false, alt = false
    let result = box
    const previous = node && { transform: node.style.transform, width: node.style.width, height: node.style.height }
    handle.setPointerCapture(pointerId)
    const inside = () => {
      const bounds = viewport.getBoundingClientRect()
      return point.x >= bounds.left && point.x <= bounds.right && point.y >= bounds.top && point.y <= bounds.bottom
    }
    function paint() {
      const dx = point.x - origin.x, dy = point.y - origin.y
      if (!moving && Math.hypot(dx, dy) < 3) return
      if (!moving) { moving = true; setActive(mode) }
      if (mode === 'pan') {
        viewport!.scrollTo(scroll.x - dx, scroll.y - dy)
        return
      }
      if (!node || !box) return
      if (mode === 'add') {
        const bounds = canvas!.getBoundingClientRect()
        node.hidden = !inside()
        result = adjust(box, 'move', (point.x - bounds.left) / scale - 40, (point.y - bounds.top) / scale - 20, snap && !alt)
      } else {
        result = adjust(box, mode, (dx + viewport!.scrollLeft - scroll.x) / scale,
          (dy + viewport!.scrollTop - scroll.y) / scale, snap && !alt)
      }
      Object.assign(node.style, {
        transform: 'translate3d(' + result.x + 'px,' + result.y + 'px,0)',
        width: result.w + 'px', height: result.h + 'px',
      })
    }
    function tick() {
      frame = 0
      paint()
      if (!moving || mode === 'pan' || (mode === 'add' && !inside())) return
      const rect = viewport!.getBoundingClientRect()
      const speed = (pos: number, min: number, max: number) =>
        Math.max(-14, Math.min(14, (pos < min + 24 ? pos - min - 24 : pos > max - 24 ? pos - max + 24 : 0) / 3))
      const x = speed(point.x, rect.left, rect.right), y = speed(point.y, rect.top, rect.bottom)
      if (x || y) {
        viewport!.scrollBy(x, y)
        frame = requestAnimationFrame(tick)
      }
    }
    function update(event: globalThis.PointerEvent) {
      if (event.pointerId !== pointerId) return
      point = { x: event.clientX, y: event.clientY }
      alt = event.altKey
      if (!frame) frame = requestAnimationFrame(tick)
    }
    function cancel() {
      cancelAnimationFrame(frame)
      handle.removeEventListener('pointermove', update)
      handle.removeEventListener('pointerup', end)
      handle.removeEventListener('lostpointercapture', cancel)
      handle.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('blur', cancel)
      if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
      if (node) {
        Object.assign(node.style, previous)
        if (mode === 'add') node.hidden = true
      }
      cleanup.current = null
      setActive(null)
    }
    function end(event: globalThis.PointerEvent) {
      if (event.pointerId !== pointerId) return
      update(event)
      paint()
      cancel()
      if (moving && result && (mode !== 'add' || inside())) latest.current(result, mode === 'add')
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.stopPropagation(); cancel() }
    }
    cleanup.current = cancel
    handle.addEventListener('pointermove', update)
    handle.addEventListener('pointerup', end)
    handle.addEventListener('pointercancel', cancel)
    handle.addEventListener('lostpointercapture', cancel)
    window.addEventListener('keydown', escape, true)
    window.addEventListener('blur', cancel)
  }
  return { active, start }
}
