import type { ProjectTool } from './model.ts'

export interface Frame { id: string; x: number; y: number; w: number; h: number }
export type Panel = Pick<ProjectTool, 'type' | 'id' | 'wide' | 'title'>
export const PAD = 'visual:task-pad'
export const GAP = 16
export const MIN_WIDTH = 264
export const MIN_HEIGHT = 156
const MAX_SIZE = 4000
const MAX_OFFSET = 100000
const heights = { tasks: 336, note: 224, shopping: 400, measurements: 352, sketch: 480 }
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

export function validFrame(value: unknown): value is Frame {
  if (!value || typeof value !== 'object') return false
  const { id, x, y, w, h } = value as Frame
  return typeof id === 'string' && id.length > 0 && id.length <= 100 &&
    [x,y,w,h].every(Number.isInteger) && x >= 0 && y >= 0 && x <= MAX_OFFSET && y <= MAX_OFFSET &&
    w >= MIN_WIDTH && h >= MIN_HEIGHT && w <= MAX_SIZE && h <= MAX_SIZE
}

export function panelsFor(tools: ProjectTool[], padIndex: number): Panel[] {
  const panels: Panel[] = [...tools]
  if (!tools.some(t => t.type === 'tasks' && !t.objectiveId)) {
    panels.splice(padIndex, 0, { id: PAD, title: 'Tasks', type: 'tasks', wide: false })
  }
  return panels
}

export function adjust(box: Frame, mode: 'move' | 'resize', dx: number, dy: number, snap: boolean): Frame {
  const round = (v: number) => snap ? Math.round(v / GAP) * GAP : Math.round(v)
  if (mode === 'move') return { ...box,
    x: clamp(dx ? round(box.x + dx) : box.x, 0, MAX_OFFSET),
    y: clamp(dy ? round(box.y + dy) : box.y, 0, MAX_OFFSET) }
  return { ...box,
    w: clamp(dx ? round(box.w + dx) : box.w, MIN_WIDTH, MAX_SIZE),
    h: clamp(dy ? round(box.h + dy) : box.h, MIN_HEIGHT, MAX_SIZE) }
}

export function bringForward(boxes: Frame[], box: Frame) {
  return [...boxes.filter(b => b.id !== box.id), box]
}

// Keep explicit positions (including overlaps). Place only missing tools in free space.
export function arrange(panels: Panel[], saved: Frame[] | undefined, width: number) {
  const visible = new Set(panels.map(p => p.id))
  const boxes = (saved ?? []).filter(b => visible.has(b.id))
  const usable = clamp(Math.floor(width), MIN_WIDTH, MAX_SIZE)
  const columns = clamp(Math.floor((usable + GAP) / 320), 1, panels.length <= 2 ? 2 : 3)
  const unit = Math.max(MIN_WIDTH, Math.floor((usable + GAP) / columns / GAP) * GAP - GAP)
  for (const panel of panels) {
    if (boxes.some(b => b.id === panel.id)) continue
    const span = panel.wide ? Math.min(2, columns) : 1
    const w = (unit + GAP) * span - GAP
    const h = heights[panel.type]
    let x = 0, y = Infinity
    for (let col = 0; col <= columns - span; col++) {
      const left = col * (unit + GAP)
      let top = 0
      const lane = boxes.filter(b => left < b.x + b.w + GAP && left + w + GAP > b.x)
      for (const b of lane.sort((a,b) => a.y - b.y)) {
        if (top + h + GAP <= b.y) break
        top = Math.max(top, b.y + b.h + GAP)
      }
      if (top < y) { x = left; y = top }
    }
    boxes.push({ id: panel.id, x, y: Math.min(y, MAX_OFFSET), w, h })
  }
  return boxes
}
