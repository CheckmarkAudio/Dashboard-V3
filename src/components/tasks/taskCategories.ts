export const TASK_COLORS = ['Blue', 'Violet', 'Teal', 'Rose', 'Orange', 'Green'] as const
type TaskColor = typeof TASK_COLORS[number]
export type Category = { id: string; name: string; tasks: string[]; color: TaskColor }

export function nextColor(lists: Category[]): TaskColor {
  return TASK_COLORS.find(color => !lists.some(item => item.color === color))
    ?? TASK_COLORS[lists.length % TASK_COLORS.length]!
}

// A selected list takes priority. In All, keep the first matching category stable.
export function taskColors(lists: Category[], selected?: Category) {
  const colors = new Map<string, TaskColor>()
  for (const list of selected ? [selected] : lists) {
    for (const key of list.tasks) if (!colors.has(key)) colors.set(key, list.color)
  }
  return colors
}

export type CategoryState = { active: string | null; lists: Category[] }

export function readCategories(raw: string | null): CategoryState {
  try {
    const state = JSON.parse(raw ?? 'null')
    if (Array.isArray(state?.lists)) {
      const valid: Category[] = state.lists.filter((list: Category) =>
        typeof list?.id === 'string' && typeof list.name === 'string' && list.name.trim() &&
        Array.isArray(list.tasks) && list.tasks.every(key => typeof key === 'string'))
      // Give previously saved lists a color without resetting their membership.
      const lists = valid.map((list, index) => TASK_COLORS.includes(list.color)
        ? list : { ...list, color: TASK_COLORS[index % TASK_COLORS.length]! })
      return { lists, active: lists.some(item => item.id === state.active) ? state.active : null }
    }
  } catch { /* Restore the full task list if local data is unreadable. */ }
  return { active: null, lists: [] }
}

export function updateCategory(state: CategoryState, id: string, task: string): CategoryState {
  const lists = state.lists.map(list => list.id === id && !list.tasks.includes(task)
    ? { ...list, tasks: [...list.tasks, task] } : list)
  return { ...state, lists }
}

export function resolveRequests(state: CategoryState, approvals: Map<string, string>): CategoryState {
  let changed = false
  const lists = state.lists.map(list => {
    if (!list.tasks.some(key => approvals.has(key))) return list
    changed = true
    return { ...list, tasks: [...new Set(list.tasks.map(key => approvals.get(key) ?? key))] }
  })
  return changed ? { ...state, lists } : state
}
