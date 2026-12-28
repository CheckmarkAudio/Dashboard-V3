export type Category = { id: string; name: string; tasks: string[] }
export type CategoryState = { active: string | null; lists: Category[] }

export function readCategories(raw: string | null): CategoryState {
  try {
    const state = JSON.parse(raw ?? 'null')
    if (Array.isArray(state?.lists)) {
      const lists: Category[] = state.lists.filter((list: Category) =>
        typeof list?.id === 'string' && typeof list.name === 'string' && list.name.trim() &&
        Array.isArray(list.tasks) && list.tasks.every(key => typeof key === 'string'))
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
