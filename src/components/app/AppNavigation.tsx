import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import {hasPortal} from '../../portal/config'
import { Users, CheckSquare, FolderKanban, LayoutGrid, MessagesSquare, Images, WifiOff } from 'lucide-react'
import { useDmUnreadCount } from '../messages/useDmThreads'
import { useQueryClient } from '@tanstack/react-query'

export default function AppNavigation({ openMenu, menuOpen }: { openMenu: () => void; menuOpen: boolean }) {
  const unread = useDmUnreadCount()
  return <nav className="app-bottom-nav" data-portal={hasPortal} aria-label="Quick navigation">
    <NavLink to="/projects" className="focus-ring"><FolderKanban size={21}/><span>Projects</span></NavLink>
    <NavLink to="/daily" className="focus-ring"><CheckSquare size={21}/><span>Tasks</span></NavLink>
    <NavLink to="/messages" className="focus-ring">
      <span className="phone-message-icon"><MessagesSquare size={21}/>{unread > 0 && <b aria-label={`${unread} unread messages`}>{unread > 99 ? '99+' : unread}</b>}</span>
      <span>Messages</span>
    </NavLink>
    {hasPortal && <NavLink to="/clients" className="focus-ring"><Users size={21}/><span>Clients</span></NavLink>}
    <NavLink to="/add-media" className="focus-ring"><Images size={21}/><span>Media</span></NavLink>
    <button type="button" className="focus-ring" aria-haspopup="dialog" aria-expanded={menuOpen}
      aria-controls="workspace-menu" onClick={openMenu}><LayoutGrid size={21}/><span>Menu</span></button>
  </nav>
}

export function ConnectionStatus() {
  const [online, setOnline] = useState(navigator.onLine)
  const client = useQueryClient()
  useEffect(() => {
    const reconnect = () => { setOnline(true); void client.invalidateQueries({ predicate: query => !String(query.queryKey[0]).endsWith('-draft') }) }
    const disconnect = () => setOnline(false)
    window.addEventListener('online', reconnect)
    window.addEventListener('offline', disconnect)
    return () => { window.removeEventListener('online', reconnect); window.removeEventListener('offline', disconnect) }
  }, [client])
  if (online) return null
  return <div className="app-connection-status" role="status"><WifiOff size={18}/><span>You’re offline. Keep this app open; reconnect before saving.</span></div>
}
