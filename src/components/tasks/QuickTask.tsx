import { useSavedTab } from '../../hooks/useSavedTab'
import type { Placement } from './taskOrder'
import { useTaskCategories } from './PhoneTaskCategories'
import { useRef, useState, type RefObject } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useToast } from '../Toast'
import { adminTaskKeys } from '../../lib/queries/adminTasks'
import { assignCustomTaskToMembers } from '../../lib/queries/assignments'
import { submitTaskRequest, taskRequestKeys } from '../../lib/queries/taskRequests'
import type { AssignedTask } from '../../types/assignments'

export default function QuickTask({ input, rowRefs, onCreated, onPlace, draft, onTitle, onDetails }: {
  draft?: string
  onTitle?: (name: string) => void
  onDetails?: () => void
  input?: RefObject<HTMLInputElement | null>
  rowRefs?: RefObject<Map<string, HTMLDivElement>>
  onPlace?: (id: string, placement: Placement, tasks: AssignedTask[]) => Promise<void> | void
  onCreated?: () => void
}) {
  const { profile, isAdmin } = useAuth()
  const [placement, choose] = useSavedTab<Placement>('quick-task-placement', 'top', ['top', 'bottom'])
  const queryClient = useQueryClient()
  const categories = useTaskCategories()
  const { toast } = useToast()
  const [localTitle, setLocalTitle] = useState('')
  const showPlacement = isAdmin && onPlace && !onDetails
  const title = draft ?? localTitle
  const setTitle = onTitle ?? setLocalTitle
  const localInput = useRef<HTMLInputElement>(null)
  const titleInput = input ?? localInput
  const cacheKey = ['assigned-tasks', profile?.id ?? 'none']
  const quickAdd = useMutation({
    mutationFn: async (name: string) => {
      if (!profile) throw new Error('Sign in to add a task.')
      if (!isAdmin) {
        const result = await submitTaskRequest({ title: name })
        categories?.tagNew('request:' + result.request_id)
        return
      }
      const result = await assignCustomTaskToMembers([profile.id], { title: name })
      return { placement, batchId: result.batch_id, tagNew: categories?.tagNew }
    },
    onSuccess: async created => {
      setTitle('')
      onCreated?.()
      if (created?.batchId) {
        void queryClient.invalidateQueries({ queryKey: ['team-assigned-tasks'] })
        void queryClient.invalidateQueries({ queryKey: adminTaskKeys.all })
        await queryClient.invalidateQueries({ queryKey: cacheKey })
        const tasks = queryClient.getQueryData<AssignedTask[]>(cacheKey) ?? []
        const added = tasks.find(t => t.batch?.id === created.batchId)
        if (added) {
          created.tagNew?.('public:' + added.id)
          await onPlace?.(added.id, created.placement, tasks)
          requestAnimationFrame(() => rowRefs?.current.get(added.id)?.scrollIntoView({ block: 'nearest' }))
        }
        toast('Added to My Tasks and Team Tasks', 'success')
      } else {
        void queryClient.invalidateQueries({ queryKey: taskRequestKeys.all })
        toast('Task sent for approval', 'success')
      }
      titleInput.current?.focus({ preventScroll: true })
    },
    onError: error => toast(error.message || 'Could not add task', 'error'),
  })

  return (
      <form className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-gold/10 p-1.5 ring-1 ring-inset ring-gold/35 focus-within:ring-gold"
        onSubmit={event => {
          event.preventDefault()
          if (onDetails) return onDetails()
          if (!title.trim()) return titleInput.current?.focus()
          if (!quickAdd.isPending) quickAdd.mutate(title.trim())
        }}>
        <input ref={titleInput} value={title} readOnly={quickAdd.isPending}
          onChange={event => setTitle(event.target.value)}
          aria-label="Task title" placeholder="What needs doing?"
          className={'min-w-0 bg-transparent px-2 h-11 text-[16px] text-text placeholder:text-text-muted outline-none ' +
            (showPlacement ? 'flex-[4_1_11rem]' : 'flex-1')} />
        <div className={showPlacement ? 'flex grow items-center gap-1.5' : 'contents'}>
          {showPlacement && (
            <div role="group" aria-label="Add new tasks at" className="flex grow rounded-xl bg-surface p-0.5">
              {(['top', 'bottom'] as const).map(option => (
                <button key={option} type="button" aria-pressed={placement === option}
                  disabled={quickAdd.isPending} onClick={() => choose(option)}
                  className={'focus-ring min-h-11! flex-1 rounded-[10px] px-2 text-sm font-semibold ' +
                    (placement === option ? 'bg-gold/20 text-gold ring-1 ring-inset ring-gold/60' : 'text-text-muted hover:text-text')}>
                  {option === 'top' ? 'Top' : 'Bottom'}
                </button>
              ))}
            </div>
          )}
          <button type="submit" data-context-add="Add task" disabled={quickAdd.isPending}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 min-h-11 rounded-xl bg-gold px-4 text-[14px] font-bold text-black shadow-md hover:brightness-110 motion-safe:transition motion-safe:active:scale-95 focus-ring">
            {quickAdd.isPending ? <Loader2 className="animate-spin" size={18} /> : <Plus size={18} strokeWidth={3} />}
            {onDetails ? 'Review draft' : isAdmin ? 'Add task' : 'Request task'}
          </button>
        </div>
      </form>
  )
}
