import AudioWordmark from '../AudioWordmark'
import CompanionBadge from './CompanionBadge'
import QuickKeys from '../QuickKeys'
import MediaShortcut from '../media/MediaShortcut'
import type { ComponentType } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Images, Calendar, CheckSquare, FolderKanban, Menu, MessageSquare, MessagesSquare, type LucideProps } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import WorkspaceJump from '../WorkspaceJump'
import QuickSend from '../messages/QuickSend'
import { useDmUnreadCount } from '../messages/useDmThreads'
import NotificationsBell from '../notifications/NotificationsBell'
import MemberAvatar from '../members/MemberAvatar'
import SamplePreviewBadge from '../SamplePreviewBadge'
import InstallApp from '../app/InstallApp'

const tabs = [
  { to: '/projects', label: 'Projects', Icon: FolderKanban },
  { to: '/daily', label: 'My tasks', Icon: CheckSquare },
  { to: '/calendar', label: 'Calendar', Icon: Calendar },
  { to: '/content', label: 'Forum', Icon: MessageSquare },
  { to: '/add-media', label: 'Media', Icon: Images },
  { to: '/messages', label: 'Messages', Icon: MessagesSquare },
]
export default function WorkbenchHeader({ openMenu, links }: {
  openMenu: () => void
  links: { to: string; label: string; icon: ComponentType<LucideProps> }[]
}) {
  const { profile } = useAuth()
  const unread = useDmUnreadCount()
  const navigate = useNavigate()
  return <header className="workbench-header">
    <div className="workbench-banner">
      <button type="button" className="workbench-menu focus-ring" aria-label="Open workspace menu" onClick={openMenu}><Menu size={21}/></button>
      <NavLink to="/projects" aria-label="Checkmark Audio Workspace · Projects" className="workbench-brand focus-ring"><img src="/icons/studio-192.png" alt="Checkmark Audio"/><span><strong><AudioWordmark/></strong><small>Workspace</small></span></NavLink>
      <CompanionBadge/>
      <WorkspaceJump links={links}/>
      <SamplePreviewBadge/>
      <QuickKeys/><MediaShortcut/>
      <InstallApp/>
      <NotificationsBell/>
      <button type="button" className="workbench-profile focus-ring" aria-label="Open my profile" disabled={!profile?.id} onClick={() => navigate(`/profile/${profile?.id}`)}><MemberAvatar member={profile} size="sm"/></button>
    </div>
    <div className="workbench-navigation">
      <nav aria-label="Quick navigation">{tabs.map(({ to, label, Icon }) => <NavLink key={to} to={to} className={`focus-ring${to === '/messages' ? ' workbench-messages' : ''}`}><Icon size={18}/><span>{label}</span>{to === '/messages' && unread > 0 && <b aria-label={`${unread} unread messages`}>{unread > 99 ? '99+' : unread}</b>}</NavLink>)}</nav>
      <QuickSend compact/>
    </div>
  </header>
}
