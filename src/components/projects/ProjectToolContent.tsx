import { ShoppingLink, useLinkDetails } from './ShoppingLink'
import { eraseStrokes } from '../../domain/projectTools/erase'
import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Button, Input, Textarea } from '../ui'
import { convertMeasurement, type Measurement, type ProjectTool, type Stroke } from '../../domain/projectTools/model'
import './ProjectToolsBoard.css'

export function MeasurementValues({ entry }: { entry: Measurement }) {
  return <div className="pt-measure-values" aria-label={`Measurements in ${entry.unit === 'in' ? 'inches' : 'centimeters'}`}>
    <span className="pt-unit">{entry.unit === 'in' ? 'Inches' : 'Centimeters'}</span>
    {(['width','depth','height'] as const).map(key => <span key={key}><small>{key[0]!.toUpperCase() + key.slice(1)}</small><strong>{entry[key] || '—'}</strong></span>)}
  </div>
}
function Measurements({ tool, change, expanded = false }: {expanded?: boolean; tool: Extract<ProjectTool, {type:'measurements'}>; change: (tool: ProjectTool) => void }) {
  const [name, setName] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  function update(entry: Measurement) { change({ ...tool, entries: tool.entries.map(e => e.id === entry.id ? entry : e) }) }
  return <>
    {tool.entries.map(entry => <details key={entry.id} open={expanded || open === entry.id}>
      <summary onClick={event => { event.preventDefault(); if (!expanded) setOpen(open === entry.id ? null : entry.id) }}><strong>{entry.name}</strong>{!expanded && <MeasurementValues entry={entry} />}</summary>
      <div className="pt-entry-edit">
        <Input label="Name" value={entry.name} maxLength={160} onChange={e => update({ ...entry, name: e.target.value })} />
        <label>Units<select aria-label="Measurement units" value={entry.unit} onChange={e => update(convertMeasurement(entry, e.target.value as Measurement['unit']))}><option value="in">Inches</option><option value="cm">Centimeters</option></select></label>
        <div className="pt-dimension-fields">{(['width','depth','height'] as const).map(key => <Input key={key} label={key[0]!.toUpperCase() + key.slice(1)} type="number" min="0.000001" max="100000" step="any" value={entry[key]} onChange={e => update({ ...entry, [key]: e.target.value })} />)}</div>
        <Textarea label="Notes / clearance" value={entry.notes} maxLength={4000} rows={2} onChange={e => update({ ...entry, notes: e.target.value })} />
        {!expanded && <Button size="sm" variant="secondary" onClick={() => setOpen(null)}>Done</Button>}
      </div>
    </details>)}
    <form className="pt-add-form" onSubmit={event => { event.preventDefault(); if (!name.trim() || tool.entries.length >= 200) return; const entry: Measurement = { id: crypto.randomUUID(), name: name.trim(), width:'', depth:'', height:'', unit:'in', notes:'' }; change({ ...tool, entries: [...tool.entries, entry] }); setName(''); setOpen(entry.id) }}>
      <Input label="Furniture or space" placeholder="e.g. Closet opening" value={name} maxLength={160} onChange={e => setName(e.target.value)} />
      <Button type="submit" disabled={!name.trim() || tool.entries.length >= 200}>Add</Button>
    </form>
  </>
}
export function Shopping({ tool, measurements, change, compact = false }: { compact?: boolean; tool: Extract<ProjectTool, {type:'shopping'}>; measurements: Measurement[]; change: (tool: ProjectTool) => void }) {
  const [name,setName] = useState('')
  const { details, loading } = useLinkDetails(name)
  return <>
    {tool.items.map(item => { const entry = measurements.find(e => e.id === item.measurementId); const actions = <>
      {(!compact || measurements.length > 0 || item.measurementId) && <label className="pt-link-label">Measurements<select aria-label={`Measurements for ${item.name}`} value={item.measurementId ?? ''} onChange={e => change({ ...tool, items: tool.items.map(i => i.id === item.id ? { ...i, measurementId:e.target.value || null } : i) })}><option value="">None</option>{measurements.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
      {entry && <div className="pt-linked-measure"><MeasurementValues entry={entry} />{entry.notes && <p>{entry.notes}</p>}</div>}
      <Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`Remove “${item.name}” from this shopping list?`)) change({ ...tool, items: tool.items.filter(i => i.id !== item.id) }) }}>Remove item</Button>
      </>
      return <div className="pt-shopping-item" key={item.id}>
      <label className="pt-check"><input type="checkbox" aria-label={item.name} checked={item.done} onChange={e => change({ ...tool, items: tool.items.map(i => i.id === item.id ? { ...i, done:e.target.checked } : i) })} />{item.url ? <span>{item.done ? 'Bought' : 'Mark as bought'}</span> : <span className={item.done ? 'line-through text-text-muted' : ''}>{item.name}</span>}</label>
      <ShoppingLink item={item} />
      {compact ? <details><summary aria-label={`Options for ${item.name}`}>Options</summary>{actions}</details> : actions}
    </div> })}
    <form className="pt-add-form" onSubmit={e => { e.preventDefault(); if (loading || !name.trim() || (!details && name.trim().length > 160) || tool.items.length >= 200) return; change({ ...tool, items:[...tool.items,{id:crypto.randomUUID(),...(details ?? {name:name.trim()}),done:false,measurementId:null}] }); setName('') }}>
      {details && <ShoppingLink item={details} />}
      <Input label="Item or link" value={name} maxLength={4096} onChange={e => setName(e.target.value)} /><Button type="submit" disabled={loading || !name.trim() || (!details && name.trim().length > 160) || tool.items.length >= 200}>{loading ? 'Loading…' : 'Add'}</Button>
    </form>
  </>
}
function Sketchpad({ tool, change, disabled }: { tool: Extract<ProjectTool,{type:'sketch'}>; change:(tool:ProjectTool)=>void; disabled:boolean }) {
  const [finger,setFinger] = useState(false), [width,setWidth] = useState(4)
  const [erasing,setErasing] = useState(false)
  const [preview,setPreview] = useState<Stroke[] | null>(null)
  const history = useRef<{before:Stroke[]; after:Stroke[]}[]>([])
  const gesture = useRef<{id:number; last:[number,number]; strokes:Stroke[]; erase:boolean} | null>(null)
  function position(event: PointerEvent<SVGSVGElement>): [number,number] {
    const rect = event.currentTarget.getBoundingClientRect()
    return [Math.round(Math.max(0,Math.min(1000,(event.clientX-rect.left)/rect.width*1000))*100)/100, Math.round(Math.max(0,Math.min(600,(event.clientY-rect.top)/rect.height*600))*100)/100]
  }
  function extend(event: PointerEvent<SVGSVGElement>) {
    const drag = gesture.current
    if (!drag || drag.id !== event.pointerId) return
    const point = position(event)
    if (Math.hypot(point[0]-drag.last[0],point[1]-drag.last[1]) < 1) return
    if (drag.erase) {
      drag.strokes = eraseStrokes(drag.strokes,drag.last,point,10000/event.currentTarget.getBoundingClientRect().width)
    } else {
      const line = drag.strokes[drag.strokes.length-1]!
      if (line.points.length >= 1500) return
      drag.strokes = [...drag.strokes.slice(0,-1),{...line,points:[...line.points,point]}]
    }
    drag.last = point
    setPreview(drag.strokes)
  }
  function finish(event: PointerEvent<SVGSVGElement>) {
    const drag = gesture.current
    if (!drag || drag.id !== event.pointerId) return
    if (event.type === 'pointerup') extend(event)
    gesture.current = null
    setPreview(null)
    if (disabled || drag.strokes === tool.strokes) return
    history.current = [...history.current.slice(-29),{before:tool.strokes,after:drag.strokes}]
    change({...tool,strokes:drag.strokes})
  }
  function undo() {
    const previous = history.current.pop()
    if (previous && JSON.stringify(previous.after) === JSON.stringify(tool.strokes)) {
      change({...tool, strokes:previous.before})
    } else {
      history.current = []
      change({...tool,strokes:tool.strokes.slice(0,-1)})
    }
  }
  const strokes = preview ?? tool.strokes
  return <>
    <div className="pt-inline">
      <label>Pen<select aria-label="Pen width" value={width} onChange={e => setWidth(Number(e.target.value))}><option value="2">Fine</option><option value="4">Medium</option><option value="8">Bold</option></select></label>
      <label className="pt-check"><input type="checkbox" checked={finger} onChange={e => setFinger(e.target.checked)} />Draw with finger</label>
      <Button variant={erasing ? 'secondary' : 'primary'} size="sm" aria-pressed={!erasing} onClick={() => setErasing(false)}>Draw</Button>
      <Button variant={erasing ? 'primary' : 'secondary'} size="sm" aria-pressed={erasing} title="Erase entire strokes" onClick={() => setErasing(true)}>Eraser</Button>
      <Button variant="secondary" size="sm" disabled={!tool.strokes.length && !history.current.length} onClick={undo}>Undo</Button>
    </div>
    <svg className="pt-sketch" viewBox="0 0 1000 600" role="img" aria-label="Sketchpad"
      style={{touchAction:'none',cursor:erasing?'cell':'crosshair'}}
      onPointerDown={event => {
        if (disabled || gesture.current || (event.pointerType === 'touch' && !finger) || event.button !== 0 || (!erasing && tool.strokes.length >= 300)) return
        event.preventDefault()
        event.stopPropagation()
        event.currentTarget.setPointerCapture(event.pointerId)
        const point = position(event)
        const next = erasing ? eraseStrokes(tool.strokes,point,point,10000/event.currentTarget.getBoundingClientRect().width)
          : [...tool.strokes,{width,points:[point]}]
        gesture.current = {id:event.pointerId,last:point,strokes:next,erase:erasing}
        setPreview(next)
      }}
      onPointerMove={extend} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
      <g pointerEvents="none">
      {strokes.map((s,i) => s.points.length === 1 ? <circle key={i} cx={s.points[0]![0]} cy={s.points[0]![1]} r={s.width/2} fill="currentColor" /> : <polyline key={i} points={s.points.map(p=>p.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth={s.width} strokeLinecap="round" strokeLinejoin="round" />)}
      </g>
    </svg>
    {tool.strokes.length >= 300 && <p role="status">This sketchpad is full. Add another to keep drawing.</p>}
    <Textarea label="Caption / typed notes" value={tool.text} maxLength={20000} rows={2} onChange={e => change({...tool,text:e.target.value})} />
  </>
}
export default function ProjectToolContent({ tool, tools, change, objectives, renderTasks, disabled, inline = false }: {inline?: boolean;
  tool:ProjectTool; tools:ProjectTool[]; change:(tool:ProjectTool)=>void; objectives:{id:string;title:string}[]; renderTasks:(objectiveId:string|null)=>ReactNode; disabled:boolean
}) {
  switch(tool.type) {
    case 'measurements': return <Measurements tool={tool} change={change} expanded={inline} />
    case 'shopping': return <Shopping tool={tool} measurements={tools.flatMap(t=>t.type==='measurements'?t.entries:[])} change={change} />
    case 'note': return <Textarea label="Note" rows={7} value={tool.text} maxLength={20000} onChange={e=>change({...tool,text:e.target.value})} />
    case 'sketch': return <Sketchpad tool={tool} change={change} disabled={disabled} />
    case 'tasks': return <><label>Show tasks from<select aria-label="Show tasks from" value={tool.objectiveId??''} onChange={e=>change({...tool,objectiveId:e.target.value||null})}><option value="">All project tasks</option>{objectives.map(o=><option key={o.id} value={o.id}>{o.title}</option>)}</select></label>{tool.objectiveId && !objectives.some(o=>o.id===tool.objectiveId) ? <p role="alert">This objective was removed. Choose another list.</p> : renderTasks(tool.objectiveId)}</>
  }
}
