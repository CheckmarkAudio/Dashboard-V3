import { Fragment, useRef, useState, type ReactNode } from 'react'
import { ArrowDownToLine, ArrowUpToLine } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'

export function TaskOrder({ composer, children, defaultTop = false }: {
  composer: ReactNode; children: ReactNode; defaultTop?: boolean
}) {
  const { user } = useAuth()
  const key = 'task-position:' + user?.id
  const [top, setTop] = useState(() => {
    try { return (localStorage.getItem(key) ?? (defaultTop ? 'top' : 'bottom')) === 'top' }
    catch { return defaultTop }
  })
  const control = useRef<HTMLButtonElement>(null)
  function move() {
    setTop(!top)
    try { localStorage.setItem(key, top ? 'bottom' : 'top') } catch { /* Session only. */ }
    requestAnimationFrame(() => {
      control.current?.focus({preventScroll:true})
      control.current?.scrollIntoView({block:'center'})
    })
  }
  if (!composer) return <>{children}</>
  const editor = <div key="editor" className="task-order-editor">
    <button type="button" ref={control} className="focus-ring" onClick={move} aria-label={top ? 'Move new task to bottom' : 'Move new task to top'}>
      {top ? <ArrowDownToLine size={14}/> : <ArrowUpToLine size={14}/>}
      {top ? 'Move to bottom' : 'Move to top'}
    </button>
    {composer}
  </div>
  const rows = <Fragment key="rows">{children}</Fragment>
  return <>{top ? [editor,rows] : [rows,editor]}</>
}
