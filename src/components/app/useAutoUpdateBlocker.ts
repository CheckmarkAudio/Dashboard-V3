import { useLayoutEffect, useRef } from 'react'
import { appUpdateBlockers } from './autoUpdateBlockers'
export function useAutoUpdateBlocker(blocked:boolean) {
 const owner=useRef(Symbol('unsaved-app-work'))
 useLayoutEffect(()=>{
  const id=owner.current
  appUpdateBlockers.set(id,blocked)
  return()=>appUpdateBlockers.remove(id)
 },[blocked])
}
