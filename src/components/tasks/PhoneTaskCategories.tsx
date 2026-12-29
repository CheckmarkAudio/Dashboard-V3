import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, ListChecks, LockKeyhole, Pencil, Plus, Tag, Tags, Trash2, Users } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { useToast } from '../Toast'
import { TASK_COLORS, nextColor, taskColors, readCategories, updateCategory, type Category, type CategoryState } from './taskCategories'

type Row = { key: string; title: string; done: boolean }
type Categories = {
  state: CategoryState
  selected?: Category
  labels: Map<string, string[]>
  colors: Map<string, Category['color']>
  matches: (key: string) => boolean
  change: (edit: (current: CategoryState) => CategoryState) => void
  tagNew: (key: string) => void
}
const Context = createContext<Categories | null>(null)
export const useTaskCategories = () => useContext(Context)

// Personal organization is separate from shared production stages and Watch list routing.
// Store IDs only for task membership, never copies of task content.
export function TaskCategoryProvider({ owner, enabled, children, startAll }: {
  owner: string; enabled: boolean; children: ReactNode; startAll?: boolean
}) {
  const key = 'checkmark:task-categories:v1:' + owner
  const { toast } = useToast()
  const [state, setState] = useState(() => {
    try { const saved=readCategories(localStorage.getItem(key)); return startAll ? {...saved,active:null} : saved } catch { return readCategories(null) }
  })
  const latest = useRef(state)
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== key) return
      latest.current = readCategories(event.newValue)
      setState(latest.current)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])
  const change = useCallback((edit: (current: CategoryState) => CategoryState) => {
    const next = edit(latest.current)
    if (next === latest.current) return
    latest.current = next
    setState(next)
    try { localStorage.setItem(key, JSON.stringify(next)) }
    catch { toast('Unable to save categories on this device. Changes are temporary.', 'error') }
  }, [key, toast])
  const value = useMemo(() => {
    const selected = state.lists.find(item => item.id === state.active)
    const ids = selected && new Set(selected.tasks)
    const labels = new Map<string, string[]>()
    if (!selected) {
      for (const list of state.lists) {
        for (const key of list.tasks) labels.set(key, [...(labels.get(key) ?? []), list.name])
      }
    }
    return {
      state, selected, change, labels, colors: taskColors(state.lists, selected),
      matches: (id: string) => !ids || ids.has(id),
      tagNew: (id: string) => {
        if (selected) change(current => updateCategory(current, selected.id, id))
      },
    }
  }, [state, change])
  return <Context.Provider value={enabled ? value : null}>{children}</Context.Provider>
}

export function TaskCategoryLabel({ taskKey }: { taskKey: string }) {
  const categories = useTaskCategories()
  if (!categories || categories.selected) return null
  const labels = categories.labels.get(taskKey)
  return labels ? <span className="phone-task-tag"><Tag size={11}/>{labels.join(', ')}</span> : null
}

export function TaskCategoryButton({ rows }: { rows: Row[] }) {
  const { state, selected, change } = useTaskCategories()!
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Category | null>(null)
  const [search, setSearch] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const nameInput = useRef<HTMLInputElement>(null)
  const close = () => { setOpen(false); setDraft(null); setSearch(''); setError(''); setConfirm(false) }
  const choose = (active: string | null) => {
    change(current => ({ ...current, active }))
    close()
  }
  const edit = (list?: Category) => {
    setDraft(list ?? { id: crypto.randomUUID(), name: '', tasks: [], color: nextColor(state.lists) })
    setConfirm(false)
    setError('')
    setSearch('')
  }
  const existing = draft && state.lists.some(list => list.id === draft.id)
  const save = () => {
    if (!draft) return
    const name = draft.name.trim()
    if (!name) { setError('Enter a category name.'); nameInput.current?.focus(); return }
    if (state.lists.some(item => item.id !== draft.id && item.name.toLowerCase() === name.toLowerCase())) {
      setError('You already have a category with that name.')
      return
    }
    const saved = { ...draft, name }
    change(current => ({
      active: saved.id,
      lists: existing ? current.lists.map(item => item.id === saved.id ? saved : item) : [...current.lists, saved],
    }))
    close()
  }
  const remove = () => {
    if (!draft) return
    change(current => ({
      active: current.active === draft.id ? null : current.active,
      lists: current.lists.filter(item => item.id !== draft.id),
    }))
    close()
  }
  const visible = rows.filter(row => row.title.toLowerCase().includes(search.trim().toLowerCase()))
  return <>
    <button type="button" className="phone-categories focus-ring" aria-label="Task categories" aria-haspopup="dialog"
      title="Add or filter categories" data-active={!!selected} onClick={() => setOpen(true)}>
      <Tags size={20} aria-hidden="true"/>
    </button>
    {open && <div className="phone-category-dialog">
      <Modal open title={draft ? existing ? 'Edit category' : 'New category' : 'Task categories'} onClose={close} size="sm">
        {!draft ? <div className="category-options">
          <button type="button" className="category-primary" onClick={() => edit()}><Plus size={18}/>New category</button>
          <button type="button" aria-pressed={!selected} onClick={() => choose(null)}>
            <ListChecks size={18}/>All categories{!selected && <Check size={18}/>}
          </button>
          {state.lists.map(list => (
            <div key={list.id} className="category-line">
              <button type="button" aria-pressed={selected?.id === list.id} onClick={() => choose(list.id)}>
                <Tag size={16} data-task-color={list.color}/><span>{list.name}</span>{selected?.id === list.id && <Check size={18}/>}
              </button>
              <button type="button" aria-label={'Edit ' + list.name} onClick={() => edit(list)}><Pencil size={16}/></button>
            </div>
          ))}
          <p>Personal lists saved on this device. Task sharing stays the same.</p>
        </div> : <form className="category-editor" onSubmit={event => { event.preventDefault(); save() }}>
          <input ref={nameInput} autoFocus={!existing} aria-label="Category name" placeholder="Category name" maxLength={40}
            value={draft.name} onChange={event => { setError(''); setDraft({ ...draft, name: event.target.value }) }}/>
          {error && <p role="alert">{error}</p>}
          <div className="category-colors" role="group" aria-label="Checkbox color">
            {TASK_COLORS.map(color => (
              <button key={color} className="focus-ring" type="button" aria-label={color} title={color}
                aria-pressed={draft.color === color} data-task-color={color}
                onClick={() => setDraft({ ...draft, color })}>
                <span>{draft.color === color && <Check size={16} strokeWidth={3} aria-hidden="true"/>}</span>
              </button>
            ))}
          </div>
          <strong>Choose tasks</strong>
          {rows.length > 7 && <input type="search" placeholder="Find tasks" aria-label="Find tasks"
            value={search} onChange={event => setSearch(event.target.value)}/>}
          <div className="category-checks">
            {visible.map(row => {
              const Icon = row.key.startsWith('private:') ? LockKeyhole : Users
              return <label key={row.key}>
                <input type="checkbox" className="phone-check" data-task-color={draft.color} checked={draft.tasks.includes(row.key)}
                  onChange={event => setDraft({ ...draft, tasks: event.target.checked
                    ? [...draft.tasks, row.key] : draft.tasks.filter(id => id !== row.key) })}/>
                <span className={row.done ? 'line-through' : ''}>{row.title}</span>
                <Icon size={15} aria-label={Icon === LockKeyhole ? 'Private' : 'Public'}/>
              </label>
            })}
            {!visible.length && <p>{search ? 'No matching tasks.' : 'You can add tasks after saving.'}</p>}
          </div>
          {confirm ? <>
            <p>Remove this category? All tasks will stay in My Tasks.</p>
            <div className="category-actions">
              <button type="button" onClick={() => setConfirm(false)}>Cancel</button>
              <button type="button" className="category-danger" onClick={remove}>Remove category</button>
            </div>
          </> : <div className="category-actions">
            {existing && <button type="button" aria-label="Delete category" onClick={() => setConfirm(true)}><Trash2 size={17}/></button>}
            <button type="button" onClick={() => setDraft(null)}>Back</button>
            <button type="submit" className="category-primary">{existing ? 'Save' : 'Create'}</button>
          </div>}
        </form>}
      </Modal>
    </div>}
  </>
}
