import { useEffect, useRef, useState } from 'react'
import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { APP_RELEASE } from '../../app/release'
import { availableUpdate, canAutoUpdate, type AvailableRelease } from './appUpdate'
import './AppUpdatePrompt.css'
import { desktopRelease } from './desktopRelease'

function DesktopUpdateNotice() {
 const release = desktopRelease(navigator.userAgent, APP_RELEASE.desktopVersion)
 const key = 'desktop-later-' + APP_RELEASE.desktopVersion
 const [later, setLater] = useState(() => {
   try { return Number(localStorage.getItem(key)) > Date.now() } catch { return false }
 })
 if (!release?.download || later) return null
 function dismiss() {
   setLater(true)
   try { localStorage.setItem(key, String(Date.now() + 86400000)) } catch { /* session only */ }
 }
 return <aside className="app-update-prompt" aria-label="Desktop update">
   <div role="status"><RefreshCw size={20}/><div>
     <strong>Workspace {release.latest} is ready</strong>
     <p>{APP_RELEASE.message}</p>
     <small>Save your work and quit Workspace before installing.</small>
   </div></div>
   <div className="app-update-actions">
     <button type="button" onClick={dismiss}>Later</button>
     <a href={release.download} target="_blank" rel="noreferrer">Download update</a>
   </div>
 </aside>
}
import { appUpdateBlockers } from './autoUpdateBlockers'

type EditField=HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement|HTMLElement
const valueOf=(field:EditField)=>field instanceof HTMLInputElement&&['checkbox','radio'].includes(field.type)?String(field.checked):'value' in field?String(field.value):field.textContent??''
const editable=(target:EventTarget|null):EditField|null=>target instanceof HTMLElement?(target.closest('input,textarea,select,[contenteditable=true]') as EditField|null):null
export default function AppUpdatePrompt() {
 const preview=import.meta.env.DEV&&new URLSearchParams(location.search).has('previewUpdate')
 const [next,setNext]=useState<AvailableRelease|null>(()=>preview?{...APP_RELEASE,build:'preview-update'}:null)
 const [paused,setPaused]=useState(false),[deferred,setDeferred]=useState(false)
 const pending=useRef(next),deferUntil=useRef(0),activity=useRef(Date.now())
 const values=useRef(new Map<EditField,string>()),edits=useRef(new Set<EditField>())
 const mutations=useIsMutating(),mutating=useRef(mutations>0);mutating.current=mutations>0
 const client=useQueryClient()
 useEffect(()=>{pending.current=next},[next])
 useEffect(()=>{
  function remember(e:Event){const field=editable(e.target);if(field&&!values.current.has(field))values.current.set(field,valueOf(field))}
  function changed(e:Event){activity.current=Date.now();const field=editable(e.target);if(field)edits.current.add(field)}
  function active(){activity.current=Date.now()}
  function saved(e:Event){const id=(e as CustomEvent<{projectId:string}>).detail.projectId;for(const field of edits.current){if(field.closest('[data-project-id]')?.getAttribute('data-project-id')===id&&field.closest('.project-inline-tool')){edits.current.delete(field);values.current.set(field,valueOf(field))}}}
  document.addEventListener('focusin',remember,true);document.addEventListener('pointerdown',remember,true)
  document.addEventListener('input',changed,true);document.addEventListener('change',changed,true)
  document.addEventListener('wheel',active,{capture:true,passive:true});document.addEventListener('touchstart',active,{capture:true,passive:true});document.addEventListener('keydown',active,true);document.addEventListener('pointerdown',active,true)
  window.addEventListener('project-workspace-saved',saved)
  return()=>{document.removeEventListener('focusin',remember,true);document.removeEventListener('pointerdown',remember,true);document.removeEventListener('input',changed,true);document.removeEventListener('change',changed,true);document.removeEventListener('wheel',active,true);document.removeEventListener('touchstart',active,true);document.removeEventListener('keydown',active,true);document.removeEventListener('pointerdown',active,true);window.removeEventListener('project-workspace-saved',saved)}
 },[])
 useEffect(()=>{
  if(!import.meta.env.PROD)return
  let stopped=false,busy=false
  const abort=new AbortController()
  async function check(){
   if(stopped||busy||document.visibilityState==='hidden'||!navigator.onLine)return
   busy=true
   try {
    const response=await fetch(`${import.meta.env.BASE_URL}app-release.json`,{cache:'no-store',signal:abort.signal,credentials:'omit'})
    if(!response.ok)return
    const update=availableUpdate(import.meta.env.VITE_APP_BUILD_ID,await response.json())
    if(!stopped)setNext(update)
   }catch{/* Offline checks never interrupt work. */}finally{busy=false}
  }
  function apply(){
   if(!pending.current)return
   for(const field of edits.current){if(!field.isConnected||valueOf(field)===values.current.get(field))edits.current.delete(field)}
   const drafts=appUpdateBlockers.hasPending()||client.getQueriesData({queryKey:['project-tools-draft']}).some(([,data])=>Boolean(data))
   const editing=edits.current.size>0||Boolean(editable(document.activeElement))
   setPaused(editing||mutating.current||drafts);setDeferred(Date.now()<deferUntil.current)
   if(canAutoUpdate({visible:document.visibilityState==='visible',online:navigator.onLine,idleMs:Date.now()-activity.current,editing,mutating:mutating.current,drafts,deferred:Date.now()<deferUntil.current}))window.location.reload()
  }
  const wake=()=>void check()
  wake();const poll=window.setInterval(wake,60000),applyTimer=window.setInterval(apply,5000)
  window.addEventListener('focus',wake);window.addEventListener('online',wake);document.addEventListener('visibilitychange',wake)
  return()=>{stopped=true;abort.abort();clearInterval(poll);clearInterval(applyTimer);window.removeEventListener('focus',wake);window.removeEventListener('online',wake);document.removeEventListener('visibilitychange',wake)}
 },[client])
 if(!next)return <DesktopUpdateNotice />
 if(deferred||(!next.announce&&!paused))return null
 return <aside className="app-update-prompt" aria-label="Workspace update"><div role="status"><RefreshCw size={20}/><div><strong>{next.announce?next.title:'An app update is ready'}</strong>{next.announce&&<p>{next.message}</p>}<small>{paused?'Finish saving your edits. The update will wait.':'Updates automatically when you’re idle. No reinstall needed.'}</small></div></div><div className="app-update-actions"><button type="button" onClick={()=>{deferUntil.current=Date.now()+30*60*1000;setDeferred(true)}}>Later</button><button type="button" onClick={()=>window.location.reload()}>Update now</button></div></aside>
}
