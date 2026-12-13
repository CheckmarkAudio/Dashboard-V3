// DmDock — global state for the Messenger-style floating chat dock.
//
// Mounted high enough (inside Layout, which wraps every authenticated
// route) that the open conversations persist as the user navigates
// page to page. State is also mirrored to sessionStorage so a reload
// keeps your open chats — same as Facebook Messenger's docked windows.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  PHONE_DOCK_MQ,
  closeThreadInDock,
  collapseInactiveDockWindows,
  openThreadInDock,
  toggleMinimizeInDock,
} from './dmDockState'

const STORAGE_KEY = 'dm-dock-v1'

interface DmDockState {
  /** Open conversation channel_ids, oldest → newest (newest renders nearest the bell). */
  open: string[]
  /** channel_id → minimized (collapsed to a head). */
  minimized: Record<string, boolean>
}

interface DmDockContextValue extends DmDockState {
  /** True on the phone breakpoint: only one dock window may be expanded. */
  singleExpanded: boolean
  /** Open (or focus) a conversation in the dock; un-minimizes it. */
  openThread: (channelId: string) => void
  /** Remove a conversation from the dock entirely. */
  closeThread: (channelId: string) => void
  /** Collapse / expand a conversation window. */
  toggleMinimize: (channelId: string) => void
  /** Is this conversation currently in the dock? */
  isOpen: (channelId: string) => boolean
}

const DmDockContext = createContext<DmDockContextValue | null>(null)

function loadInitial(): DmDockState {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DmDockState>
      return {
        open: Array.isArray(parsed.open) ? parsed.open.slice(-3) : [],
        minimized: parsed.minimized && typeof parsed.minimized === 'object' ? parsed.minimized : {},
      }
    }
  } catch {
    /* sessionStorage unavailable / malformed — start empty */
  }
  return { open: [], minimized: {} }
}

export function DmDockProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DmDockState>(loadInitial)
  const [singleExpanded, setSingleExpanded] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia(PHONE_DOCK_MQ).matches
  ))

  useEffect(() => {
    const mq = window.matchMedia(PHONE_DOCK_MQ)
    const onChange = () => setSingleExpanded(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Crossing into the phone breakpoint (or a reload already on a phone)
  // must collapse extras that were expanded on desktop. Otherwise they
  // stay mounted-and-hidden and keep marking messages read.
  useEffect(() => {
    if (!singleExpanded) return
    setState((prev) => collapseInactiveDockWindows(prev))
  }, [singleExpanded])

  // Mirror to sessionStorage so a reload restores the open windows.
  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* ignore quota / privacy-mode errors */
    }
  }, [state])

  const openThread = useCallback((channelId: string) => {
    setState((prev) => openThreadInDock(prev, channelId, singleExpanded))
  }, [singleExpanded])

  const closeThread = useCallback((channelId: string) => {
    setState((prev) => closeThreadInDock(prev, channelId))
  }, [])

  const toggleMinimize = useCallback((channelId: string) => {
    setState((prev) => toggleMinimizeInDock(prev, channelId, singleExpanded))
  }, [singleExpanded])

  const isOpen = useCallback((channelId: string) => state.open.includes(channelId), [state.open])

  const value = useMemo<DmDockContextValue>(
    () => ({ ...state, singleExpanded, openThread, closeThread, toggleMinimize, isOpen }),
    [state, singleExpanded, openThread, closeThread, toggleMinimize, isOpen],
  )

  return <DmDockContext.Provider value={value}>{children}</DmDockContext.Provider>
}

export function useDmDock(): DmDockContextValue {
  const ctx = useContext(DmDockContext)
  if (!ctx) throw new Error('useDmDock must be used within a DmDockProvider')
  return ctx
}
