// Tracks only booleans, never private draft contents. Owners outlive their dialogs.
export function createUpdateBlockers() {
 const owners=new Set<symbol>()
 return {
  set(owner:symbol,blocked:boolean){if(blocked)owners.add(owner);else owners.delete(owner)},
  remove(owner:symbol){owners.delete(owner)},
  hasPending(){return owners.size>0},
 }
}
export const appUpdateBlockers=createUpdateBlockers()
export function hasMessageDrafts(drafts:Record<string,string>,shared:string,sending:boolean):boolean {
 return sending||shared.length>0||Object.values(drafts).some(text=>text.length>0)
}
