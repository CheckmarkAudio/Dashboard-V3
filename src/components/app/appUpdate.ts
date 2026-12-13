export interface AppRelease {id:string;announce:boolean;title:string;message:string}
export function announcedUpdate(currentId:string,value:unknown,dismissedId?:string):AppRelease|null {
 if(!value||typeof value!=='object')return null
 const r=value as Record<string,unknown>
 if(typeof r.id!=='string'||!r.id.trim()||r.id.length>100||r.id===currentId||r.id===dismissedId||r.announce!==true)return null
 if(typeof r.title!=='string'||!r.title.trim()||r.title.length>100||typeof r.message!=='string'||r.message.length>500)return null
 return {id:r.id,announce:true,title:r.title,message:r.message}
}
export interface AvailableRelease extends AppRelease {build:string}
export function availableUpdate(currentBuild:string,value:unknown):AvailableRelease|null {
 if(!value||typeof value!=='object')return null
 const r=value as Record<string,unknown>
 if(typeof r.build!=='string'||!r.build||r.build.length>100||r.build===currentBuild)return null
 // Silent releases update too. Announcement text is only displayed when requested.
 const announcement=announcedUpdate('',{...r,announce:true})
 return announcement?{...announcement,announce:r.announce===true,build:r.build}:null
}
export function canAutoUpdate(input:{visible:boolean;online:boolean;idleMs:number;editing:boolean;mutating:boolean;drafts:boolean;deferred:boolean}):boolean {
 return input.visible&&input.online&&input.idleMs>=30000&&!input.editing&&!input.mutating&&!input.drafts&&!input.deferred
}
