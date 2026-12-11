export const PROJECT_SECTIONS = [
 {id:'summary',title:'Summary'}, {id:'tasks',title:'Tasks'}, {id:'notes',title:'Notes'},
 {id:'shopping',title:'Shopping list'}, {id:'measurements',title:'Measurements'},
 {id:'blueprints',title:'Layout blueprints'}, {id:'inspo',title:'Inspo'},
] as const
export type ProjectSectionId = typeof PROJECT_SECTIONS[number]['id']
export function sectionOrder(saved?: readonly ProjectSectionId[]): ProjectSectionId[] {
 return [...new Set([...(saved ?? []), ...PROJECT_SECTIONS.map(s=>s.id)])]
}
export function moveSection(saved: readonly ProjectSectionId[] | undefined, id: ProjectSectionId, target: ProjectSectionId): ProjectSectionId[] {
 const order=sectionOrder(saved), from=order.indexOf(id), to=order.indexOf(target)
 if(from<0||to<0||from===to)return order
 order.splice(from,1);order.splice(to,0,id);return order
}
