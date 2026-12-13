/** Stable presentation identity shared by a project tile, switcher and expanded surface. */
export function projectTone(projectId: string): number {
  return Array.from(projectId).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 0) % 6
}

export function projectSurfaceName(projectId: string): string {
  return `project-surface-${Array.from(projectId, char => char.codePointAt(0)!.toString(16)).join('-')}`
}
