import { TaskDates } from '../TaskSchedule'
import { taskDescription, validTaskDates } from '../../../lib/taskDates'
import { useEffect, useId, useRef, useState, type FormEvent, type Ref } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Flame, Plus, Send, Trash2 } from 'lucide-react'
import FloatingDetailModal from '../../FloatingDetailModal'
import { useToast } from '../../Toast'
import { submitTaskRequest, taskRequestKeys } from '../../../lib/queries/taskRequests'
import {
  RecurrencePicker,
  recurrenceToSpec,
  type RecurrenceFrequency,
} from './formAtoms'

export interface RequestDraft {
  tempId: string
  title: string
  description: string
  startDate: string
  dueDate: string
  priority: boolean
  recurrence: RecurrenceFrequency
}

export function emptyRequestDraft(): RequestDraft {
  return {
    tempId:
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2),
    title: '',
    description: '',
    startDate: '',
    dueDate: '',
    priority: false,
    recurrence: 'off',
  }
}

function needsTitle(draft: RequestDraft) {
  return !draft.title.trim() && Boolean(
    draft.description.trim() || draft.startDate || draft.dueDate || draft.priority || draft.recurrence !== 'off',
  )
}

export default function TaskRequestModal({ onClose, initialDrafts, keepDrafts }: {
  onClose: () => void
  initialDrafts?: RequestDraft[]
  keepDrafts?: (rows: RequestDraft[]) => void
}) {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const formId = useId()
  const firstTitleRef = useRef<HTMLInputElement>(null)
  const [drafts, setDrafts] = useState<RequestDraft[]>(() => initialDrafts?.length ? initialDrafts : [emptyRequestDraft()])
  const dismiss = () => { keepDrafts?.(drafts); onClose() }
  const [focusDraftId, setFocusDraftId] = useState<string>()
  const [submissionMessage, setSubmissionMessage] = useState<string>()

  const updateDraft = (tempId: string, patch: Partial<RequestDraft>) => {
    setDrafts((prev) =>
      prev.map((draft) => (draft.tempId === tempId ? { ...draft, ...patch } : draft)),
    )
  }

  const addDraft = () => {
    const draft = emptyRequestDraft()
    setDrafts((prev) => [...prev, draft])
    setFocusDraftId(draft.tempId)
  }

  const removeDraft = (index: number) => {
    setDrafts(drafts.filter((_, draftIndex) => draftIndex !== index))
    setFocusDraftId((drafts[index + 1] ?? drafts[index - 1])?.tempId)
  }

  const submitMutation = useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async (requests: RequestDraft[]) => {
      const results = await Promise.allSettled(requests.map((draft) => submitTaskRequest({
        title: draft.title.trim(),
        description: taskDescription(draft.description, draft.startDate),
        due_date: draft.dueDate || null,
        recurrence_spec: recurrenceToSpec(draft.recurrence),
        is_required: draft.priority,
      })))
      return new Set(requests.filter((_, index) => results[index]?.status === 'fulfilled').map(draft => draft.tempId))
    },
    onSuccess: (confirmedIds, requests) => {
      const sent = confirmedIds.size
      if (sent) {
        void queryClient.invalidateQueries({ queryKey: taskRequestKeys.mine() })
        void queryClient.invalidateQueries({ queryKey: taskRequestKeys.pending() })
      }
      if (sent < requests.length) {
        setDrafts(current => current.filter(draft => !confirmedIds.has(draft.tempId)))
        const status = requests.length === 1
          ? 'The request could not be confirmed.'
          : `${sent} of ${requests.length} requests confirmed.`
        setSubmissionMessage(`${status} Check Pending in My Tasks before retrying.`)
        setFocusDraftId(requests.find(draft => !confirmedIds.has(draft.tempId))?.tempId)
        return
      }
      toast(`${sent === 1 ? 'Task request' : `${sent} task requests`} submitted for approval.`, 'success')
      keepDrafts?.([])
      onClose()
    },
    onError: (err) => {
      setSubmissionMessage(err instanceof Error ? err.message : 'Could not submit your requests. Try again.')
    },
  })

  const { isPending } = submitMutation
  const requests = drafts.filter(draft => draft.title.trim())
  const canSubmit = !isPending && requests.length > 0 && !drafts.some(needsTitle) &&
    requests.every(draft => validTaskDates(draft.startDate, draft.dueDate))

  useEffect(() => {
    if (focusDraftId && !isPending) document.getElementById(`${formId}-${focusDraftId}`)?.focus()
  }, [focusDraftId, formId, isPending])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit) return
    setSubmissionMessage(undefined)
    submitMutation.mutate(requests)
  }

  return (
    <FloatingDetailModal
      onClose={dismiss}
      title={drafts.length === 1 ? 'Request a task' : 'Request tasks'}
      maxWidth={680}
      initialFocusRef={firstTitleRef}
      locked={isPending}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={dismiss}
            disabled={isPending}
            className="hidden min-h-11 items-center px-3 py-2 rounded-xl text-[13px] font-semibold text-text-muted hover:text-text focus-ring disabled:opacity-50 sm:inline-flex"
          >
            {keepDrafts ? 'Keep draft' : 'Cancel'}
          </button>
          <button
            type="submit"
            form={formId}
            disabled={!canSubmit}
            className="min-h-11 w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-gold text-black text-[13px] font-bold hover:bg-gold-muted focus-ring disabled:opacity-40 disabled:cursor-not-allowed sm:w-auto"
          >
            <Send size={13} aria-hidden="true" />
            {isPending ? 'Submitting…' : `Submit ${requests.length > 1 ? `${requests.length} tasks` : 'task'} for approval`}
          </button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-3">
        <p className="text-sm text-text-muted">
          An admin reviews your request. Approved tasks appear in My Tasks and are visible to the team.
        </p>
        {submissionMessage && (
          <p role="alert" className="rounded-lg border border-border bg-surface-alt px-3 py-2 text-sm text-text">
            {submissionMessage}
          </p>
        )}

        <fieldset disabled={isPending} className="m-0 min-w-0 space-y-3 border-0 p-0 disabled:opacity-60">
          {drafts.map((draft, index) => (
            <RequestDraftCard
              key={draft.tempId}
              draft={draft}
              index={index}
              titleId={`${formId}-${draft.tempId}`}
              titleRef={index === 0 ? firstTitleRef : undefined}
              canRemove={drafts.length > 1}
              onChange={(patch) => updateDraft(draft.tempId, patch)}
              onRemove={() => removeDraft(index)}
            />
          ))}
          <button
            type="button"
            onClick={addDraft}
            className="min-h-11 w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-border text-[13px] font-bold text-text hover:bg-surface-hover transition-colors focus-ring"
          >
            <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
            Add task
          </button>
        </fieldset>
      </form>
    </FloatingDetailModal>
  )
}

function RequestDraftCard({
  draft,
  index,
  titleId,
  titleRef,
  canRemove,
  onChange,
  onRemove,
}: {
  draft: RequestDraft
  index: number
  titleId: string
  titleRef?: Ref<HTMLInputElement>
  canRemove: boolean
  onChange: (patch: Partial<RequestDraft>) => void
  onRemove: () => void
}) {
  const missingTitle = needsTitle(draft)
  return (
    <section className="rounded-xl border border-border bg-surface-alt/40 p-3 space-y-3" aria-label={`Task ${index + 1}`}>
      {canRemove && (
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-text">Task {index + 1}</h3>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove task ${index + 1}`}
            className="size-11 inline-flex items-center justify-center rounded-lg text-text-muted hover:text-text hover:bg-surface-hover focus-ring"
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.35fr)]">
        <label className="min-w-0 text-xs font-semibold text-text-muted" htmlFor={titleId}>
          Task title
          <input
            ref={titleRef}
            id={titleId}
            type="text"
            value={draft.title}
            onChange={(event) => onChange({ title: event.target.value })}
            className="mt-1 block h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-2 text-sm text-text focus-ring"
            maxLength={200}
            aria-invalid={missingTitle}
            aria-describedby={missingTitle ? `${titleId}-error` : undefined}
          />
        </label>
        <button
          type="button"
          aria-pressed={draft.priority}
          onClick={() => onChange({ priority: !draft.priority })}
          className={`mt-5 min-h-11 inline-flex items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold focus-ring ${
            draft.priority
              ? 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              : 'border-border bg-surface text-text-muted hover:bg-surface-hover hover:text-text'
          }`}
        >
          <Flame size={17} fill={draft.priority ? 'currentColor' : 'none'} aria-hidden="true" />
          Priority
        </button>
        <div className="col-span-full sm:col-auto [&_input]:min-h-11 max-[359px]:[&>div>div]:grid-cols-1">
          <TaskDates startDate={draft.startDate} dueDate={draft.dueDate}
            onStart={startDate => onChange({ startDate })} onDue={dueDate => onChange({ dueDate })} />
        </div>
        {missingTitle && (
          <p id={`${titleId}-error`} className="col-span-full text-xs text-rose-700 dark:text-rose-300">
            Enter a task title to submit these details.
          </p>
        )}
      </div>

      <details open={!!draft.description || draft.recurrence!=='off'}><summary className="cursor-pointer py-3 text-sm font-semibold">Description &amp; repeat</summary>
      <label className="block text-xs font-semibold text-text-muted">
        Description <span className="font-normal">(optional)</span>
        <textarea
          value={draft.description}
          onChange={(event) => onChange({ description: event.target.value })}
          rows={2}
          className="mt-1 block w-full rounded-lg border border-border bg-surface px-2 py-2 text-sm text-text focus-ring resize-y"
          maxLength={2000}
        />
      </label>

      <RecurrencePicker
        value={draft.recurrence}
        onChange={(recurrence) => onChange({ recurrence })}
      />
      </details>
    </section>
  )
}
