import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import {
  Check, ChevronDown, Ellipsis, Grid2X2, GripVertical, Layers, ListChecks, Maximize2, Minimize2, Minus,
  MousePointer2, NotebookPen, PencilRuler, Plus, Redo2, Ruler, ShoppingCart, Undo2, X,
} from 'lucide-react'
import { Button, Input } from '../ui'
import { TOOL_CATALOG, createTool, type ToolType, type ToolBoard } from '../../domain/projectTools/model'
import { adjust, arrange, bringForward, panelsFor, PAD, type Frame } from '../../domain/projectTools/canvas'
import ProjectToolContent from './ProjectToolContent'
import type { useProjectToolBoard } from './useProjectToolBoard'
import { useCanvasDrag } from './useCanvasDrag'
import './ProjectToolsBoard.css'
import './ProjectSandbox.css'

type Props = {
  padKey: string
  boardState: ReturnType<typeof useProjectToolBoard>
  canEdit: boolean
  objectives: {id:string; title:string}[]
  renderTasks: (objectiveId:string | null) => ReactNode
}
const icons = { tasks: ListChecks, measurements: Ruler, shopping: ShoppingCart, note: NotebookPen, sketch: PencilRuler }

export default function ProjectToolsBoard(props: Props) {
  const {query, board} = props.boardState
  if (query.isPending) return <section aria-busy="true">Loading project tools…</section>
  if (!board) return <section role="alert">{query.error?.message ?? 'Could not load project tools.'}
    <Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button></section>
  return <Sandbox {...props} board={board} />
}

function Sandbox({ board, boardState, canEdit, objectives, renderTasks, padKey }: Props & { board: ToolBoard }) {
  const { query, dirty, saving, saved, error, change, changeTool, save, reload, downloadDraft, bank, setBank, disabled, stale } = boardState
  const view = useRef<HTMLDivElement>(null)
  const plane = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(960)
  const [manualZoom, setScale] = useState<number>()
  // Keep the first visible card within reach on a phone without rewriting the shared layout.
  const firstWidth = board.canvas?.reduce<Frame | undefined>((first, box) =>
    !first || box.y < first.y || (box.y === first.y && box.x < first.x) ? box : first, undefined)?.w
  const scale = manualZoom ?? (firstWidth && width < 560 ? Math.max(.6, Math.min(1, width / firstWidth)) : 1)
  const [expanded, setExpanded] = useState(false)
  const [snap, setSnap] = useState(false)
  const [front, setFront] = useState<string>()
  const [options, setOptions] = useState<string>()
  const [past, setPast] = useState<Frame[][]>([])
  const [future, setFuture] = useState<Frame[][]>([])
  const [padIndex] = useState(() => {
    try { return Math.max(0, parseInt(localStorage.getItem(padKey) ?? '', 10) || 0) }
    catch { return 0 }
  })
  useLayoutEffect(() => {
    const el = view.current!
    const measure = () => setWidth(Math.max(264, el.clientWidth - 32))
    const observer = new ResizeObserver(measure)
    measure()
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const panels = panelsFor(board.tools, padIndex)
  const boxes = arrange(panels, board.canvas, width)
  // The old two-column board stored a lone pad's right-hand position as index 1.
  if (!board.canvas && padIndex > 0 && !board.tools.length && boxes[0] && width >= 624) {
    boxes[0].x = width - boxes[0].w
  }
  const right = Math.max(...boxes.map(b => b.x + b.w))
  const bottom = Math.max(...boxes.map(b => b.y + b.h))
  const scrollToBox = (box: Frame, zoom = scale) => {
    const el = view.current!
    const targetX = box.x * zoom, targetY = box.y * zoom
    el.scrollTo({
      left: targetX < el.scrollLeft || targetX + box.w * zoom > el.scrollLeft + el.clientWidth - 32 ? targetX : el.scrollLeft,
      top: targetY < el.scrollTop || targetY + box.h * zoom > el.scrollTop + el.clientHeight - 32 ? targetY : el.scrollTop,
    })
  }
  function reveal(id: string) {
    setFront(id)
    const box = boxes.find(b => b.id === id)
    if (box) {
      const zoom = Math.min(1, Math.max(.25, width / box.w))
      setScale(zoom)
      requestAnimationFrame(() => scrollToBox(box, zoom))
    }
  }
  function layout(next: Frame[]) {
    if (disabled) return
    setScale(scale)
    setPast([...past.slice(-29), boxes])
    setFuture([])
    change({ ...board, canvas: next })
  }
  function history(undo: boolean) {
    const stack = undo ? past : future
    if (!stack.length || disabled) return
    const next = arrange(panels, stack[stack.length - 1], width)
    if (undo) { setPast(past.slice(0,-1)); setFuture([...future, boxes]) }
    else { setFuture(future.slice(0,-1)); setPast([...past, boxes]) }
    const changed = next.find(b => !boxes.some(old => old.id === b.id && old.x === b.x && old.y === b.y && old.w === b.w && old.h === b.h))
    setFront(undefined)
    change({ ...board, canvas: next })
    if (changed) requestAnimationFrame(() => scrollToBox(changed))
  }
  function zoom(value: number, home = false) {
    const el = view.current!
    const next = Math.min(1.5, Math.max(home ? .001 : .25, value))
    const ratio = next / scale
    const left = home ? 0 : (el.scrollLeft + el.clientWidth / 2) * ratio - el.clientWidth / 2
    const top = home ? 0 : (el.scrollTop + el.clientHeight / 2) * ratio - el.clientHeight / 2
    setScale(next)
    requestAnimationFrame(() => el.scrollTo(left, top))
  }
  function add(type: ToolType, at?: Frame) {
    if (disabled || board.tools.length >= 40) return
    const tool = createTool(type)
    const tools = [...board.tools, tool]
    const next = arrange(panelsFor(tools, padIndex), boxes, width)
    const placement = at ? { ...at, id: tool.id } : next.find(b => b.id === tool.id)!
    setScale(scale)
    change({ ...board, tools, canvas: bringForward(next, placement) })
    if (!at) setBank(false)
    setOptions(undefined)
    setFuture([])
    setFront(tool.id)
    if (!at) requestAnimationFrame(() => scrollToBox(placement))
  }
  const drag = useCanvasDrag(view, plane, scale, snap, (box, added) => {
    if (added) { add(box.id as ToolType, box); return }
    if (boxes.some(b => b.id === box.id)) layout(bringForward(boxes, box))
  })
  function arrows(e: KeyboardEvent, box: Frame, mode: 'move' | 'resize') {
    const step = e.shiftKey ? 48 : snap ? 16 : 8
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
    const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
    if (!dx && !dy) return
    e.preventDefault()
    const next = adjust(box, mode, dx, dy, snap)
    layout(bringForward(boxes, next))
    requestAnimationFrame(() => scrollToBox(next))
  }
  function reset() {
    layout(arrange(panels, undefined, width))
    zoom(1, true)
    setFront(undefined)
  }
  return <section className="project-tools sandbox" data-expanded={expanded || undefined} aria-label="Visual workspace" onKeyDown={e => {
    if (e.key !== 'Escape' || drag.active) return
    if (options) setOptions(undefined)
    else if (bank) setBank(false)
    else setExpanded(false)
  }}>
    <div className="sandbox-bar">
      <div className="sandbox-group">
        {expanded && canEdit && <button aria-expanded={bank} onClick={() => setBank(!bank)}><Plus size={15}/> Add a tool</button>}
        <label className="sandbox-layers" title="Find a tool and bring it to the front">
          <Layers size={15}/> Tools ({panels.length}) <ChevronDown size={14}/>
          <select aria-label="Find a tool on the canvas" value="" onChange={e => reveal(e.target.value)}>
            <option value="" disabled>Bring to front</option>
            {panels.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>
        {canEdit && <>
          <button aria-label="Undo layout change" title="Undo layout change" disabled={!past.length} onClick={() => history(true)}><Undo2 size={16}/></button>
          <button aria-label="Redo layout change" title="Redo layout change" disabled={!future.length} onClick={() => history(false)}><Redo2 size={16}/></button>
          <button title="Arrange tools without overlaps" onClick={reset}><Grid2X2 size={15}/> Tidy up</button>
          <button aria-pressed={snap} onClick={() => setSnap(!snap)} title="Snap to grid. Hold Alt to move freely."><span className="sandbox-switch"/> Snap</button>
        </>}
      </div>
      <div className="sandbox-group">
        <span role="status">
          {saving ? 'Saving…' : dirty ? <button onClick={() => void save()}>Save now</button> : saved ? <><Check size={14}/> Saved</> : null}
        </span>
        <button aria-label="Zoom out" disabled={scale <= .25} onClick={() => zoom(scale - .1)}><Minus size={15}/></button>
        <button title="Reset zoom" onClick={() => zoom(1, true)}>{Math.max(1, Math.round(scale * 100))}%</button>
        <button aria-label="Zoom in" disabled={scale >= 1.5} onClick={() => zoom(Math.max(.25, scale + .1))}><Plus size={15}/></button>
        <button title="Fit all tools in view" onClick={() => zoom(Math.min(1, width / right, (view.current!.clientHeight - 32) / bottom), true)}>Fit</button>
        <button aria-label={expanded ? 'Restore project view' : 'Expand canvas'} title={expanded ? 'Restore project view' : 'Expand canvas'} onClick={() => setExpanded(!expanded)}>
          {expanded ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}
        </button>
      </div>
    </div>
    {(error || query.error || stale) && <div role="alert" className="pt-error">
      <p>{error || query.error?.message || 'A newer version is available. Your draft is still here.'}</p>
      {dirty && <><Button variant="secondary" onClick={() => void save()} disabled={saving}>Retry save</Button>
        <Button variant="secondary" onClick={downloadDraft}>Download draft</Button></>}
      <Button variant="secondary" onClick={() => void reload()} disabled={saving}>Load latest</Button>
    </div>}
    {bank && canEdit && <aside className="sandbox-bank" aria-label="Tool bank">
      {TOOL_CATALOG.map(({type,title}) => {
        const Icon = icons[type]
        return <div key={type}>
          <button className="sandbox-grip" disabled={board.tools.length >= 40} aria-label={'Drag ' + title + ' onto canvas'}
            title="Drag onto canvas" onPointerDown={e => drag.start(e, 'add', arrange([{type, title, wide: type === 'sketch', id: type}], [], width)[0])}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') add(type) }}><GripVertical size={15}/></button>
          <button disabled={board.tools.length >= 40} onClick={() => add(type)} aria-label={'Add ' + title}><Icon size={16}/>{title}<Plus size={14}/></button>
        </div>
      })}
      {board.tools.length >= 40 && <span>40-tool limit reached</span>}
      <button aria-label="Close tool bank" onClick={() => setBank(false)}><X size={17}/></button>
    </aside>}
    <div ref={view} className="sandbox-view" style={{backgroundSize: 16 * scale + 'px ' + 16 * scale + 'px', backgroundPosition: (16 - 8 * scale) + 'px ' + (16 - 8 * scale) + 'px'}} data-drag={drag.active} data-snap={snap || undefined}
      onPointerDown={e => {
        if ((e.target as Element).closest('.sandbox-card')) return
        setOptions(undefined)
        setFront(undefined)
        if (e.pointerType !== 'touch') drag.start(e, 'pan')
      }}>
      <div className="sandbox-extent" style={{width: (right + 240) * scale + 32, height: (bottom + 240) * scale + 32}}>
        <div className="sandbox-plane" ref={plane} style={{ transform: 'scale(' + scale + ')' }}>
          {panels.map(panel => {
            const { id, type, title } = panel
            const tool = board.tools.find(t => t.id === id)
            const index = boxes.findIndex(b => b.id === id)
            const box = boxes[index]!
            const Icon = icons[type]
            return <article key={id} data-tool-id={id} data-kind={type} data-front={front === id || undefined}
              className={'sandbox-card' + (type === 'tasks' ? ' pt-notepad' : '')}
              aria-label={title} onPointerDownCapture={() => setFront(id)} onFocusCapture={() => setFront(id)}
              style={{transform: 'translate3d(' + box.x + 'px,' + box.y + 'px,0)', width: box.w, height: box.h, zIndex: front === id ? boxes.length + 1 : index + 1}}>
              <header>
                <button type="button" className="sandbox-move" disabled={disabled} aria-label={'Move ' + title}
                  title={disabled ? title : 'Drag to move or use the arrow keys'}
                  onPointerDown={e => drag.start(e, 'move', box)} onKeyDown={e => arrows(e, box, 'move')}>
                  {!disabled && <GripVertical size={16}/>}<Icon size={17}/><span>{title}</span>
                </button>
                {tool && canEdit && <button type="button" className="sandbox-options" aria-expanded={options === id} aria-label={'Options for ' + title}
                  onClick={e => {
                    e.currentTarget.closest('article')?.querySelector('.sandbox-body')?.scrollTo(0,0)
                    setOptions(options === id ? undefined : id)
                  }}>{options === id ? <X size={17}/> : <Ellipsis size={19}/>}</button>}
              </header>
              <div className="sandbox-body">
                {tool && options === id && canEdit && <div className="pt-options">
                  <Input label="Tool name" value={tool.title} maxLength={160} onChange={e => changeTool({...tool, title:e.target.value})}/>
                  <Button size="sm" variant="danger" onClick={() => {
                    if (window.confirm('Remove “' + title + '” and its content? Existing project tasks will stay.')) {
                      boardState.remove(id)
                      setOptions(undefined)
                    }
                  }}>Remove tool</Button>
                </div>}
                {id === PAD ? renderTasks(null) : tool && <fieldset disabled={disabled} className="pt-tool-body">
                  <ProjectToolContent tool={tool} tools={board.tools} change={changeTool} disabled={disabled} objectives={objectives} renderTasks={renderTasks}/>
                </fieldset>}
              </div>
              {canEdit && <button className="sandbox-resize" type="button" aria-label={'Resize ' + title}
                title="Drag to resize or use the arrow keys" onPointerDown={e => drag.start(e, 'resize', box)} onKeyDown={e => arrows(e, box, 'resize')}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M9 13 13 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
              </button>}
            </article>
          })}
          <div hidden className="sandbox-ghost"/>
        </div>
      </div>
    </div>
    <footer><span>{canEdit ? <><MousePointer2 size={13}/> Drag titles to move · Pull the bottom right corner to resize · Drag empty space to pan</> : 'View only · Drag empty space to pan'}</span>
      {dirty && <button disabled={saving} onClick={() => void reload()}>Discard changes</button>}
    </footer>
  </section>
}
