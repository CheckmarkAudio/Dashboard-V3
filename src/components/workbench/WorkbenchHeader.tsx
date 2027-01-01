import AudioWordmark, { HeadsetMark } from '../AudioWordmark'
import CompanionBadge from './CompanionBadge'
import QuickKeys from '../QuickKeys'
import MediaShortcut from '../media/MediaShortcut'
import { useMediaQuery } from '../../hooks/useDesktopWorkspace'
import { useRef, useState, type ComponentType } from 'react'
import QuickTask from '../tasks/QuickTask'
import TaskRequestModal, {type RequestDraft} from '../tasks/requests/TaskRequestModal'
import { NavLink, useNavigate } from 'react-router-dom'
import {hasPortal} from '../../portal/config'
import { Users, Images, Calendar, CheckSquare, FolderKanban, LayoutGrid, MessageSquare, MessagesSquare, type LucideProps } from 'lucide-react'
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
  ...(hasPortal ? [{ to: '/clients', label: 'Clients', Icon: Users }] : []),
  { to: '/content', label: 'Forum', Icon: MessageSquare },
  { to: '/add-media', label: 'Media', Icon: Images },
  { to: '/messages', label: 'Messages', Icon: MessagesSquare },
]
export default function WorkbenchHeader({ openMenu, menuOpen, links }: {
  menuOpen: boolean
  openMenu: () => void
  links: { to: string; label: string; icon: ComponentType<LucideProps> }[]
}) {
  const { profile, isAdmin } = useAuth()
  const tablet=useMediaQuery('(max-width:1099px)')
  const [requestOpen,setRequestOpen]=useState(false)
  const [drafts,setDrafts]=useState<RequestDraft[]>([])
  const taskTitle=useRef<HTMLInputElement>(null)
  const unread = useDmUnreadCount()
  const navigate = useNavigate()
  const dialog = useRef<HTMLDialogElement>(null)
  return <header className="workbench-header">
    <div className="workbench-banner">
      <button type="button" className="workbench-menu focus-ring" aria-label="Open workspace menu" aria-haspopup="dialog"
        aria-expanded={menuOpen} aria-controls={menuOpen ? 'workspace-menu' : undefined} onClick={openMenu}>
        <LayoutGrid size={19}/><span>Menu</span></button>
      <NavLink to="/projects" aria-label="Checkmark Audio Workspace · Projects" className="workbench-brand focus-ring">
        <HeadsetMark/>
        <span><AudioWordmark/><small>Workspace</small></span>
      </NavLink>
      <WorkspaceJump links={links}/>
      <SamplePreviewBadge/>
      <QuickKeys/><MediaShortcut/>
      <InstallApp/>
      <CompanionBadge/>
      <NotificationsBell/>
      <button type="button" className="workbench-profile focus-ring" aria-label="Open my profile" disabled={!profile?.id} onClick={() => navigate(`/profile/${profile?.id}`)}><MemberAvatar member={profile} size="sm"/></button>
    </div>
    <div className="workbench-navigation">
      <nav aria-label="Quick navigation">{tabs.map(({ to, label, Icon }) => <NavLink key={to} to={to} state={to === '/daily' ? { myTasks: true } : undefined} className={`focus-ring${to === '/messages' ? ' workbench-messages' : ''}`}><Icon size={18}/><span>{label}</span>{to === '/messages' && unread > 0 && <b aria-label={`${unread} unread messages`}>{unread > 99 ? '99+' : unread}</b>}</NavLink>)}
        <button type="button" onClick={event => {
          event.currentTarget.focus({preventScroll:true})
          if (!isAdmin) return setRequestOpen(true)
          dialog.current?.showModal()
          taskTitle.current?.focus()
        }} className="focus-ring shrink-0 rounded-lg px-3 bg-gold text-black text-sm font-bold hover:brightness-110">{isAdmin?'+ Task':'Request task'}</button>
      </nav>
      {requestOpen && !isAdmin && <TaskRequestModal initialDrafts={drafts} keepDrafts={setDrafts} onClose={()=>setRequestOpen(false)}/>}
      {isAdmin && <dialog ref={dialog} className="m-auto w-[min(92vw,490px)] bg-surface text-text rounded-2xl p-5 backdrop:bg-black/60" aria-label="Add to My Tasks">
        <div className="flex justify-between items-center mb-3"><strong>My Tasks · Visible to team</strong>
          <button type="button" className="focus-ring p-2" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <QuickTask input={taskTitle} onCreated={() => dialog.current?.close()} />
      </dialog>}
      {tablet ? <details className="tablet-send"><summary className="focus-ring">Quick Send</summary><QuickSend compact/></details> : <QuickSend compact/>}
    </div>
  </header>
}
