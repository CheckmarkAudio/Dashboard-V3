import { useSavedTab } from '../../hooks/useSavedTab'
import { useEffect, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { normalizeEmail } from '../../lib/email'
import { extractEdgeFunctionError } from '../../lib/edgeFunctionError'
import { useAuth } from '../../contexts/AuthContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useToast } from '../../components/Toast'
import RemoveMemberModal from '../../components/admin/RemoveMemberModal'
import SetupLinkModal from '../../components/admin/SetupLinkModal'
import SetupLinkReveal from '../../components/auth/SetupLinkReveal'
import {
  archiveMember,
  generateMemberSetupLink,
  unarchiveMember,
} from '../../lib/queries/memberLifecycle'
import {
  Button,
  Input,
  Select,
  Badge,
  EmptyState,
  ExportButtons,
  toExportColumns,
  visibleColumns,
  type TableColumn,
} from '../../components/ui'
import { AdminSectionNavItem, type AdminSection } from '../../components/admin/AdminSectionNavItem'
import ClockDataSection from '../../components/admin/ClockDataSection'
import MemberActivitySection from '../../components/admin/MemberActivitySection'
import WorkScheduler from '../../components/admin/WorkScheduler'
import {
  loadActiveTemplates,
  loadDefaultTemplateIdsForPosition,
  assignTemplatesToMember,
  generateTodayChecklist,
} from '../../lib/queries/templates'
import type { TeamMember, ReportTemplate } from '../../types'
import {
  Users, X, Loader2, Edit2, Trash2, Search, Shield, UserCheck, Clock,
  Save, ChevronRight, ChevronLeft,
  MoreVertical, UserPlus, Filter, Check, ClipboardList,
  Activity, Mail, CalendarRange,
} from 'lucide-react'
// `Activity` icon kept as the lucide glyph for the new left-rail
// "Activity" section (mirrors the user's mental model — Roster /
// Clock Data / Activity).

import type { BadgeVariant } from '../../components/ui'

// PR #58 — left-rail sections for the Members admin page. Mirrors the
// Settings page pattern (left section nav + right pane). Roster is the
// existing TeamManager content; Clock Data is a placeholder section
// that PR #59 (Clock In/Out v2) will populate with shift data.
type MembersSectionKey = 'roster' | 'scheduler' | 'clock-data' | 'activity'

const MEMBERS_SECTIONS: AdminSection<MembersSectionKey>[] = [
  { key: 'roster',     icon: Users,         title: 'Roster',         subtitle: 'Active and inactive team members' },
  // 2026-05-23 — Work Scheduler. Admin manages recurring weekly hours
  // (default Tue–Sat per studio operating window) + one-off blocks,
  // and reviews member-proposed schedule requests.
  { key: 'scheduler',  icon: CalendarRange, title: 'Work Scheduler', subtitle: 'Recurring + one-off hours, request review' },
  { key: 'clock-data', icon: Clock,         title: 'Clock Data',     subtitle: 'Shifts and reflections' },
  { key: 'activity',   icon: Activity,      title: 'Activity',       subtitle: 'Sessions, tasks, and shifts per member' },
]

const POSITIONS: { value: string; label: string; badge: BadgeVariant }[] = [
  { value: 'owner',              label: 'Owner / Lead Engineer', badge: 'gold' },
  { value: 'marketing_admin',    label: 'Marketing / Admin',     badge: 'success' },
  { value: 'artist_development', label: 'Artist Development',    badge: 'stage-share' },
  { value: 'intern',             label: 'Intern',                badge: 'info' },
  { value: 'engineer',           label: 'Audio Engineer',        badge: 'warning' },
  { value: 'producer',           label: 'Producer',              badge: 'stage-book' },
]

type MemberForm = {
  display_name: string; email: string; role: 'admin' | 'intern'
  position: string; phone: string; start_date: string; status: 'active' | 'inactive'
  managed_by: string
}

const EMPTY_MEMBER: MemberForm = {
  display_name: '', email: '', role: 'intern', position: 'intern',
  phone: '', start_date: '', status: 'active', managed_by: '',
}

export default function TeamManager() {
  useDocumentTitle('Team Manager - Checkmark Workspace')
  const { toast } = useToast()
  const { profile } = useAuth()
  const [members, setMembers] = useState<TeamMember[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null)
  const [search, setSearch] = useState('')
  const [positionFilter, setPositionFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'pending'>('all')
  const [submitting, setSubmitting] = useState(false)
  const [formData, setFormData] = useState<MemberForm>(EMPTY_MEMBER)
  const [customPosition, setCustomPosition] = useState('')

  // ─── Phase 6.3 — Multi-step Add Member state ───────────────────────
  // Step 1 = profile (existing fields), Step 2 = templates, Step 3 = review.
  // Editing an existing member always stays a single-step form (step 1).
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [dailyTemplates, setDailyTemplates] = useState<ReportTemplate[]>([])
  const [weeklyTemplates, setWeeklyTemplates] = useState<ReportTemplate[]>([])
  const [selectedDailyTemplateIds, setSelectedDailyTemplateIds] = useState<Set<string>>(new Set())
  const [selectedWeeklyTemplateIds, setSelectedWeeklyTemplateIds] = useState<Set<string>>(new Set())
  const [templatesLoading, setTemplatesLoading] = useState(false)

  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  // When an Add Member create succeeds, the form swaps to a success view
  // that reveals the SETUP LINK the admin hands to the member (copy /
  // Gmail buttons). The link is guaranteed; email delivery is not (no
  // custom SMTP on this project), so the link is the canonical handoff.
  const [createdMember, setCreatedMember] = useState<{
    profile: TeamMember
    setupLink: string | null
    linkWarning: string | null
    action: string
  } | null>(null)

  // "New setup link" / "Password reset link" roster actions reveal the
  // generated link in a small modal with the same copy/Gmail affordances.
  const [linkModal, setLinkModal] = useState<{
    email: string
    displayName: string
    setupLink: string
    headline: string
    subhead: string
  } | null>(null)

  // PR #58 — left-rail active section (Roster default; Clock Data is a
  // placeholder until PR #59 lands the shifts table).
  const [activeSection, setActiveSection] = useSavedTab<MembersSectionKey>('members','roster',MEMBERS_SECTIONS.map(p=>p.key))

  // Member being removed — drives RemoveMemberModal (archive vs delete
  // forever, both via the admin-remove-member edge function so the login
  // account and profile can never drift apart).
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null)

  useEffect(() => { loadMembers() }, [])

  useEffect(() => {
    if (!openMenuId) return
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuId(null)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [openMenuId])

  const loadMembers = async () => {
    const { data } = await supabase.from('team_members').select('*').order('display_name')
    if (data) setMembers(data as TeamMember[])
    setLoading(false)
  }

  // ─── Multi-step Add Member helpers (Phase 6.3) ─────────────────────
  // Step 1 → 2 → 3, with edit-mode bypassing the multi-step flow entirely.

  const validateStep1 = (): string | null => {
    if (!formData.display_name.trim()) return 'Full name is required'
    if (!editingMember) {
      const email = normalizeEmail(formData.email)
      if (!email) return 'Email is required'
    }
    if (formData.position === 'custom' && !customPosition.trim()) {
      return 'Custom position name is required'
    }
    return null
  }

  const handleNext = () => {
    if (step === 1) {
      const err = validateStep1()
      if (err) { toast(err, 'error'); return }
      setStep(2)
      return
    }
    if (step === 2) {
      setStep(3)
      return
    }
  }

  const handleBack = () => {
    if (step === 2) setStep(1)
    else if (step === 3) setStep(2)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Edit mode is single-step — preserve the existing flow exactly.
    if (editingMember) {
      setSubmitting(true)
      const position = formData.position === 'custom' ? customPosition : formData.position

      // Email is editable as of 2026-05-14. If the admin changed it,
      // route through the `admin-update-email` edge function (which
      // updates auth.users + team_members in one call) BEFORE the
      // profile update — that way if the email change fails (dupe,
      // invalid, owner-locked) we surface the error and bail rather
      // than landing the rest of the profile edits with a stale email.
      const newEmail = normalizeEmail(formData.email)
      const oldEmail = (editingMember.email ?? '').toLowerCase()
      if (newEmail && newEmail !== oldEmail) {
        const { data: emailData, error: emailErr } = await supabase.functions.invoke<{
          ok: boolean
          email?: string
          error?: string
          warning?: string
        }>('admin-update-email', {
          body: { user_id: editingMember.id, new_email: newEmail },
        })
        if (emailErr || !emailData?.ok) {
          // Use the function's own JSON `{ error }` first; if the
          // invoke threw a FunctionsHttpError, dig into its `context`
          // Response for the body we returned. Otherwise the user
          // sees the opaque "non-2xx status code" string.
          const msg = emailData?.error ?? (await extractEdgeFunctionError(emailErr, 'Failed to update email'))
          console.error('[TeamManager] admin-update-email failed:', msg, emailErr, emailData)
          toast(msg, 'error')
          setSubmitting(false)
          return
        }
        if (emailData.warning) {
          toast(`Email updated, but: ${emailData.warning}`, 'error')
        }
      }

      const { error } = await supabase.from('team_members').update({
        display_name: formData.display_name.trim(),
        role: formData.role,
        position,
        phone: formData.phone.trim() || null,
        start_date: formData.start_date || null,
        status: formData.status,
        managed_by: formData.managed_by || null,
      }).eq('id', editingMember.id)
      if (error) {
        console.error('[TeamManager] Update member failed:', error)
        toast(error.message || 'Failed to update member', 'error')
        setSubmitting(false)
        return
      }
      toast('Member updated')
      closeForm()
      setSubmitting(false)
      loadMembers()
      return
    }

    // Add mode — submit only fires from step 3. Steps 1 + 2 advance via
    // handleNext, never via form submission.
    if (step !== 3) {
      handleNext()
      return
    }

    setSubmitting(true)
    const position = formData.position === 'custom' ? customPosition : formData.position
    const email = normalizeEmail(formData.email)

    // Create (or adopt/reactivate) the account + profile and get back a
    // guaranteed setup link. The edge function self-heals every prior
    // state for this email — orphaned login, archived member — so
    // "delete then re-add" always works.
    const { data: result, error } = await supabase.functions.invoke<{
      ok: boolean
      profile?: TeamMember
      error?: string
      action?: string
      setup_link?: string | null
      link_warning?: string
    }>('admin-create-member', {
      body: {
        email,
        display_name: formData.display_name.trim(),
        role: formData.role,
        position,
        phone: formData.phone.trim() || null,
        start_date: formData.start_date || null,
        managed_by: formData.managed_by || null,
        redirect_to: `${window.location.origin}/login`,
      },
    })

    if (error || !result?.ok || !result.profile) {
      // Read the function's actual JSON body off error.context (the
      // generic FunctionsHttpError wrapper hides it otherwise).
      let msg = result?.error || error?.message || 'Failed to add member'
      const ctx = (error as { context?: Response } | null)?.context
      if (ctx && typeof ctx.text === 'function') {
        try {
          const raw = await ctx.text()
          if (raw) {
            try {
              const parsed = JSON.parse(raw)
              if (parsed?.error) msg = parsed.error
              else if (parsed?.message) msg = parsed.message
              else msg = raw
            } catch {
              msg = raw
            }
          }
        } catch { /* fall through */ }
      }
      console.error('[TeamManager] admin-create-member failed:', msg, error, result)
      toast(msg, 'error')
      setSubmitting(false)
      return
    }

    const newMember = result.profile

    // 2) Assign the templates the admin selected. Non-fatal — if it
    //    fails the member still exists, just empty checklists.
    const templateIds = [
      ...Array.from(selectedDailyTemplateIds),
      ...Array.from(selectedWeeklyTemplateIds),
    ]
    if (templateIds.length > 0) {
      try {
        await assignTemplatesToMember(newMember.id, templateIds, profile?.id)
      } catch (assignErr) {
        console.error('[TeamManager] template assignment failed:', assignErr)
        toast(
          'Member created, but template assignment failed. Assign manually from Templates.',
          'error',
        )
      }
    }

    // 3) Generate today's checklist instance so the new member sees
    //    their first day's tasks immediately on first login. Non-fatal.
    try {
      await generateTodayChecklist(newMember.id)
    } catch (genErr) {
      console.error('[TeamManager] checklist generation failed:', genErr)
      // Quiet — most common reason is "no templates assigned yet", which
      // is fine.
    }

    // 4) Success — reveal the setup link for the admin to send directly.
    const action = result.action ?? 'created'
    setCreatedMember({
      profile: newMember,
      setupLink: result.setup_link ?? null,
      linkWarning: result.link_warning ?? null,
      action,
    })
    toast(
      action === 'reactivated'
        ? `${newMember.display_name} reactivated — send them their new setup link`
        : `${newMember.display_name} added — send them the setup link`,
      'success',
    )
    setSubmitting(false)
    loadMembers()
  }

  const openAddForm = async () => {
    setEditingMember(null)
    setFormData(EMPTY_MEMBER)
    setCustomPosition('')
    setStep(1)
    setSelectedDailyTemplateIds(new Set())
    setSelectedWeeklyTemplateIds(new Set())
    setShowForm(true)
    // Kick off template fetch in parallel; the user usually spends a
    // few seconds on step 1, so we'll have results before they hit Next.
    setTemplatesLoading(true)
    try {
      const [d, w] = await Promise.all([
        loadActiveTemplates('daily'),
        loadActiveTemplates('weekly'),
      ])
      setDailyTemplates(d)
      setWeeklyTemplates(w)
    } finally {
      setTemplatesLoading(false)
    }
  }

  // When the admin picks a position in step 1, pre-check the templates
  // already assigned to that position so the default-for-this-position
  // bundle is just one click away.
  useEffect(() => {
    if (editingMember || !showForm) return
    const position = formData.position === 'custom' ? customPosition : formData.position
    if (!position) return
    let cancelled = false
    ;(async () => {
      const [defaultDaily, defaultWeekly] = await Promise.all([
        loadDefaultTemplateIdsForPosition(position, 'daily'),
        loadDefaultTemplateIdsForPosition(position, 'weekly'),
      ])
      if (cancelled) return
      setSelectedDailyTemplateIds(new Set(defaultDaily))
      setSelectedWeeklyTemplateIds(new Set(defaultWeekly))
    })()
    return () => { cancelled = true }
  }, [formData.position, customPosition, editingMember, showForm])

  const closeForm = () => {
    setShowForm(false)
    setEditingMember(null)
    setFormData(EMPTY_MEMBER)
    setCustomPosition('')
    setStep(1)
    setSelectedDailyTemplateIds(new Set())
    setSelectedWeeklyTemplateIds(new Set())
    setCreatedMember(null)
  }

  const handleEdit = (member: TeamMember) => {
    const knownPosition = POSITIONS.find(p => p.value === member.position)
    setEditingMember(member)
    setFormData({
      display_name: member.display_name,
      email: member.email,
      role: member.role as 'admin' | 'intern',
      position: knownPosition ? (member.position ?? 'intern') : 'custom',
      phone: member.phone ?? '',
      start_date: member.start_date ?? '',
      status: (member.status === 'pending' ? 'active' : (member.status ?? 'active')) as 'active' | 'inactive',
      managed_by: member.managed_by ?? '',
    })
    if (!knownPosition) setCustomPosition(member.position ?? '')
    setShowForm(true)
    setOpenMenuId(null)
  }

  const requestDelete = (member: TeamMember) => {
    setOpenMenuId(null)
    setRemoveTarget({ id: member.id, name: member.display_name })
  }

  // Activate/deactivate now go through admin-remove-member so the login
  // is genuinely enabled/disabled too (a raw status flip left deactivated
  // members able to sign in, and reactivated ones still banned).
  const toggleStatus = async (member: TeamMember) => {
    setOpenMenuId(null)
    setActionLoadingId(member.id)
    try {
      if (member.status === 'active') {
        await archiveMember(member.id)
        toast(`${member.display_name} deactivated — login disabled`)
      } else {
        await unarchiveMember(member.id)
        toast(`${member.display_name} activated — login re-enabled`)
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update status', 'error')
    }
    setActionLoadingId(null)
    loadMembers()
  }

  const toggleRole = async (member: TeamMember) => {
    setOpenMenuId(null)
    setActionLoadingId(member.id)
    const newRole = member.role === 'admin' ? 'intern' : 'admin'
    const { error } = await supabase.from('team_members').update({ role: newRole }).eq('id', member.id)
    if (error) toast('Failed to update role', 'error')
    else toast(`Role updated to ${newRole}`)
    setActionLoadingId(null)
    loadMembers()
  }

  // Pending member never set a password → issue a brand-new setup link
  // (safe to rotate their throwaway password). Shown in a copy/Gmail modal.
  const resendInvite = async (member: TeamMember) => {
    setOpenMenuId(null)
    setActionLoadingId(member.id)
    const { data: result, error } = await supabase.functions.invoke<{
      ok: boolean; error?: string; setup_link?: string | null; link_warning?: string
    }>('admin-create-member', {
      body: {
        email: member.email,
        display_name: member.display_name,
        role: member.role,
        position: member.position,
        phone: member.phone ?? null,
        start_date: member.start_date ?? null,
        managed_by: member.managed_by ?? null,
        redirect_to: `${window.location.origin}/login`,
        resend_invite: true,
      },
    })
    setActionLoadingId(null)
    if (error || !result?.ok || !result.setup_link) {
      const msg = result?.error
        ?? result?.link_warning
        ?? (await extractEdgeFunctionError(error, 'Failed to generate a new setup link'))
      toast(msg, 'error')
    } else {
      setLinkModal({
        email: member.email ?? '',
        displayName: member.display_name,
        setupLink: result.setup_link,
        headline: `New setup link for ${member.display_name}`,
        subhead: 'Send it to them directly — text, DM, or the Gmail button below. Their old link no longer works.',
      })
    }
  }

  // Active member locked out → password reset link that does NOT touch
  // their current password until they use it.
  const resetPasswordLink = async (member: TeamMember) => {
    setOpenMenuId(null)
    setActionLoadingId(member.id)
    try {
      const link = await generateMemberSetupLink(member.id)
      setLinkModal({
        email: member.email ?? '',
        displayName: member.display_name,
        setupLink: link,
        headline: `Password reset link for ${member.display_name}`,
        subhead: 'Send it to them directly. Their current password keeps working until they set a new one.',
      })
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not generate reset link', 'error')
    }
    setActionLoadingId(null)
  }

  // Setup links are generated directly by the admin edge function and
  // copied/sent by the admin. We intentionally avoid Supabase SMTP here
  // because the project has seen non-owner delivery failures.

  const getPositionVariant = (pos: string): BadgeVariant =>
    POSITIONS.find(p => p.value === pos)?.badge ?? 'neutral'

  const getPositionLabel = (pos: string) =>
    POSITIONS.find(p => p.value === pos)?.label ?? pos

  const getManagerName = (managedBy: string | undefined) => {
    if (!managedBy) return null
    return members.find(m => m.id === managedBy)?.display_name ?? null
  }

  // PR #49 — `getReportChain` was used by the old card grid to show a
  // multi-hop reporting chain. The table layout doesn't render the
  // chain (manager column shows direct manager only). If the chain
  // ever becomes useful again, restore from git history.

  const adminsAndOwners = members.filter(m => m.role === 'admin' || m.position === 'owner')

  const filtered = members
    .filter(m => positionFilter === 'all' || m.position === positionFilter)
    // Default "All" hides archived (inactive) members so the roster stays
    // clean automatically — they're managed in Settings → Archive, or
    // viewed here explicitly via the Inactive pill.
    .filter(m => statusFilter === 'all' ? m.status !== 'inactive' : m.status === statusFilter)
    .filter(m => {
      if (!search) return true
      const s = search.toLowerCase()
      return m.display_name.toLowerCase().includes(s) || m.email.toLowerCase().includes(s)
    })

  const positionCounts = members.reduce<Record<string, number>>((acc, m) => {
    const pos = m.position ?? 'intern'
    acc[pos] = (acc[pos] ?? 0) + 1
    return acc
  }, {})

  const activeCount = members.filter(m => m.status === 'active').length
  const pendingCount = members.filter(m => m.status === 'pending').length
  const inactiveCount = members.filter(m => m.status === 'inactive').length

  // ─── Members table columns — single source of truth ───────────
  //
  // ONE descriptor per column. The visible `<thead>` / `<td>` cells
  // AND the CSV/PDF export are both derived from this array, so a
  // header rename, a value-format change, or a new column flows to
  // both surfaces automatically — no parallel arrays to keep in
  // sync.
  //
  // Three column shapes show up here:
  //   - both surfaces (render + exportValue): Job Title, Term,
  //     Status, Access — header text is the SAME in the table and
  //     in the CSV/PDF, so renaming once updates both.
  //   - visible only (render, no exportValue): the combined
  //     Member cell (avatar + name + email) and the Actions menu —
  //     they don't belong in a spreadsheet.
  //   - export only (exportValue, no render): Name, Email, Phone —
  //     the visible table collapses these into the Member cell, but
  //     the export wants them as separate columns for sorting,
  //     filtering, and payroll formulas.
  const memberColumns: TableColumn<TeamMember>[] = [
    {
      key: 'member',
      header: 'Member',
      render: (member) => {
        const initial = member.display_name?.charAt(0)?.toUpperCase() ?? '?'
        return (
          <div className="flex items-center gap-3">
            <Link
              to={`/profile/${member.id}`}
              className="shrink-0 hover:opacity-80 transition-opacity"
              aria-label={`Open ${member.display_name}'s profile`}
            >
              <div className="w-10 h-10 rounded-full bg-surface-alt border-[2px] border-white/12 text-gold flex items-center justify-center text-[14px] font-bold">
                {initial}
              </div>
            </Link>
            <div className="min-w-0">
              <Link
                to={`/profile/${member.id}`}
                className="block text-[14px] font-medium text-text tracking-tight truncate hover:text-gold transition-colors"
              >
                {member.display_name}
              </Link>
              {member.email && (
                <a
                  href={`mailto:${member.email}`}
                  className="block text-[11px] text-text-light truncate hover:text-gold transition-colors"
                  title={`Email ${member.display_name}`}
                >
                  {member.email}
                </a>
              )}
            </div>
          </div>
        )
      },
    },
    // Export-only siblings of the Member cell. Visible table collapses
    // these into the avatar+name+email combo; exports want them broken
    // apart for downstream tools (sort by name, filter by email
    // domain, paste phone into a dialer).
    { key: 'name', header: 'Name', exportValue: (m) => m.display_name },
    { key: 'email', header: 'Email', exportValue: (m) => m.email },
    {
      key: 'job_title',
      header: 'Job Title',
      render: (member) => (
        <span className="text-[13px] text-text-muted">
          {member.position
            ? getPositionLabel(member.position).toLowerCase().replace(/\s+/g, '_')
            : '—'}
        </span>
      ),
      exportValue: (m) => (m.position ? getPositionLabel(m.position) : ''),
    },
    {
      key: 'term',
      header: 'Term',
      render: (member) => (
        <span className="text-[13px] text-text-muted whitespace-nowrap">{formatTerm(member)}</span>
      ),
      exportValue: (m) => formatTerm(m),
    },
    {
      key: 'status',
      header: 'Status',
      render: (member) => {
        if (member.status === 'pending') {
          return (
            <span className="flex items-center gap-1.5 text-[12px] text-amber-400">
              <span className="w-2 h-2 rounded-full shrink-0 bg-amber-400" aria-hidden="true" />
              Pending
            </span>
          )
        }
        const isInactive = member.status === 'inactive'
        return (
          <span className="flex items-center gap-1.5 text-[12px] text-text-muted">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${isInactive ? 'bg-text-light' : 'bg-emerald-400'}`}
              aria-hidden="true"
            />
            {isInactive ? 'Inactive' : 'Active'}
          </span>
        )
      },
      exportValue: (m) => (m.status === 'pending' ? 'Pending' : m.status === 'active' ? 'Active' : 'Inactive'),
    },
    {
      key: 'access',
      header: 'Access',
      render: (member) => <TmAccessBadge role={member.role} />,
      exportValue: (m) => (m.role === 'admin' ? 'Admin' : 'Standard'),
    },
    // Export-only — visible table collapses phone into the Edit form.
    { key: 'phone', header: 'Phone', exportValue: (m) => m.phone ?? '' },
    {
      key: 'actions',
      header: 'Actions',
      thClassName: 'text-right',
      tdClassName: 'text-right relative',
      render: (member) => (
        <div className="flex items-center justify-end gap-1" ref={openMenuId === member.id ? menuRef : undefined}>
          {/* Inline delete — always visible so admins can find it on touch screens too */}
          <button
            type="button"
            onClick={() => requestDelete(member)}
            className="p-1.5 rounded-lg text-red-400/50 hover:text-red-400 hover:bg-red-500/10 transition-colors focus-ring"
            aria-label={`Delete ${member.display_name}`}
            title={`Delete ${member.display_name}`}
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>

          {/* Three-dot menu for the rest */}
          <div className="relative inline-block">
          <button
            type="button"
            onClick={() => setOpenMenuId(openMenuId === member.id ? null : member.id)}
            className="p-1.5 rounded-lg hover:bg-surface-hover text-text-muted hover:text-text transition-colors opacity-60 group-hover:opacity-100 focus:opacity-100 focus-ring"
            aria-label={`More actions for ${member.display_name}`}
            aria-expanded={openMenuId === member.id}
            aria-haspopup="menu"
          >
            <MoreVertical size={14} aria-hidden="true" />
          </button>
          {openMenuId === member.id && (
            <div
              className="absolute right-0 top-full mt-1 w-52 bg-surface border border-border rounded-xl shadow-xl z-20 py-1 animate-fade-in"
              role="menu"
            >
              <button
                role="menuitem"
                onClick={() => handleEdit(member)}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-text hover:bg-surface-hover transition-colors"
              >
                <Edit2 size={12} aria-hidden="true" /> Edit member
              </button>
              {member.status === 'pending' ? (
                <button
                  role="menuitem"
                  onClick={() => resendInvite(member)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-amber-400 hover:bg-surface-hover transition-colors"
                >
                  <Mail size={12} aria-hidden="true" /> New setup link
                </button>
              ) : member.status === 'active' && member.position !== 'owner' ? (
                <button
                  role="menuitem"
                  onClick={() => resetPasswordLink(member)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-amber-400 hover:bg-surface-hover transition-colors"
                >
                  <Mail size={12} aria-hidden="true" /> Password reset link
                </button>
              ) : null}
              <button
                role="menuitem"
                onClick={() => toggleRole(member)}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-amber-400 hover:bg-surface-hover transition-colors"
              >
                <Shield size={12} aria-hidden="true" />{' '}
                {member.role === 'admin' ? 'Remove admin' : 'Make admin'}
              </button>
              <button
                role="menuitem"
                onClick={() => toggleStatus(member)}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-text-muted hover:bg-surface-hover transition-colors"
              >
                <UserCheck size={12} aria-hidden="true" />{' '}
                {member.status === 'active' ? 'Deactivate' : 'Activate'}
              </button>
              <div className="my-1 border-t border-border" />
              <button
                role="menuitem"
                onClick={() => requestDelete(member)}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/10 transition-colors"
              >
                <Trash2 size={12} aria-hidden="true" /> Remove member
              </button>
            </div>
          )}
          </div>
        </div>
      ),
    },
  ]
  const memberVisibleColumns = visibleColumns(memberColumns)

  if (loading) return (
    <div className="flex items-center justify-center h-64" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="animate-spin rounded-full h-8 w-8 border-2 border-gold/20 border-t-gold" aria-hidden="true" />
    </div>
  )

  return (
    <div className="max-w-6xl mx-auto animate-fade-in">
      {/* Page header — mirrors Settings/Assign rhythm so admin pages share an opening cadence */}
      <div className="mb-6 flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            Members
            <span className="text-sm font-medium text-text-muted bg-surface-alt px-2.5 py-0.5 rounded-full">
              {members.length}
            </span>
          </h1>
        </div>
        <Button
          variant="primary"
          onClick={openAddForm}
          iconLeft={<UserPlus size={16} aria-hidden="true" />}
        >
          Add Member
        </Button>
      </div>

      {/* Two-pane layout: left section nav + right pane content.
          PR #63 (revision) — `items-stretch` so the sidebar grows to the
          same height as the right pane and the bottom borders are flush.
          (User asked for this even though the rail only has 2 entries
          today — more sections coming.) */}
      <div className="portal-section-layout grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6 items-stretch">
        {/* ── Left: section nav ── */}
        <aside className="bg-surface rounded-xl border border-border p-2 space-y-1" aria-label="Members sections">
          <p className="px-3 pt-3 pb-2 text-label">Members</p>
          <div className="desk-counts">
            <span>Active <strong>{activeCount}</strong></span>
            <span>Pending <strong>{pendingCount}</strong></span>
            <span>Inactive <strong>{inactiveCount}</strong></span>
          </div>
          {MEMBERS_SECTIONS.map(section => (
            <AdminSectionNavItem
              key={section.key}
              section={section}
              active={activeSection === section.key}
              onSelect={() => setActiveSection(section.key)}
            />
          ))}
        </aside>

        {/* ── Right: active section content ──
            PR #63 — `min-w-0` lets the grid 1fr column actually obey its
            track (CSS Grid's default `min-width: auto` would expand to
            fit the widest descendant — the 8-column member table — and
            push the rounded border past the viewport on narrower screens).
            `overflow-hidden` keeps anything inside clipped at the rounded
            border. Settings doesn't need this because its content is short
            text + simple form rows.

            2026-05-14 — when activeSection === 'activity', the card
            chrome drops away (no bg-surface, no border, no padding) so
            the widget-card chrome on each per-widget tile is the ONLY
            border the eye sees. Mirrors how widgets sit flush on
            Overview / Hub instead of nested inside another box. */}
        <section
          className={
            activeSection === 'activity'
              ? 'min-h-[320px] min-w-0'
              : 'bg-surface rounded-xl border border-border p-6 min-h-[320px] min-w-0 overflow-hidden'
          }
        >

      {activeSection === 'roster' && (<>
      {/* Toolbar: search + filters */}
      <div className="space-y-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" aria-hidden="true" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or email..."
              aria-label="Search team members"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-border text-sm" />
          </div>
          <div className="flex items-center gap-1 bg-surface-alt rounded-lg p-0.5">
            {([
              { key: 'all' as const, label: 'All', count: members.length - inactiveCount },
              { key: 'active' as const, label: 'Active', count: activeCount },
              { key: 'pending' as const, label: 'Pending', count: pendingCount },
              { key: 'inactive' as const, label: 'Inactive', count: inactiveCount },
            ]).map(opt => (
              <button key={opt.key} onClick={() => setStatusFilter(opt.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  statusFilter === opt.key
                    ? 'bg-surface text-gold shadow-sm'
                    : 'text-text-muted hover:text-text'
                }`}>
                {opt.label}
                <span className="ml-1 opacity-60">{opt.count}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Filter size={12} className="text-text-light" aria-hidden="true" />
          {Object.entries(positionCounts).map(([pos, count]) => {
            const isActive = positionFilter === pos
            return (
              <button
                key={pos}
                type="button"
                onClick={() => setPositionFilter(isActive ? 'all' : pos)}
                className={`rounded-full focus-ring transition-all ${
                  isActive ? 'ring-2 ring-gold ring-offset-1 ring-offset-bg' : ''
                }`}
                aria-pressed={isActive}
              >
                <Badge variant={getPositionVariant(pos)}>
                  <span>{getPositionLabel(pos)}</span>
                  <span className="bg-white/10 rounded-full px-1.5 py-0.5 text-[10px]">{count}</span>
                </Badge>
              </button>
            )
          })}
          {positionFilter !== 'all' && (
            <Button variant="ghost" size="sm" onClick={() => setPositionFilter('all')}>
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Member grid */}
      {filtered.length === 0 ? (
        members.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No team members yet"
            description="Get started by adding your first team member."
            action={
              <Button variant="primary" onClick={openAddForm} iconLeft={<UserPlus size={16} aria-hidden="true" />}>
                Add First Member
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Search}
            title="No matches"
            description="No members match your current filters."
            action={
              <Button
                variant="ghost"
                onClick={() => { setSearch(''); setPositionFilter('all'); setStatusFilter('all') }}
              >
                Clear all filters
              </Button>
            }
          />
        )
      ) : (
        // PR #49 — table layout (replaces the previous card grid).
        // Mirrors the read-only MyTeam look the user signed off on
        // visually, but every row has a 3-dot action menu (Edit /
        // Send setup email / Toggle role / Toggle status / Delete)
        // so the page is the single canonical Members management
        // surface — Add up top, manage per-row.
        // PR #58: stripped widget-card chrome since the table now lives inside
        // the right-pane card (would have been a double-box otherwise).
        // 2026-05-13 — table cleanup per user direction:
        //   "I don't want a side scroller for the members page if we
        //    can avoid it. Remove department, and contact. Put the
        //    email clickable link under their name."
        // Department + Contact columns dropped. Email now lives
        // inside the Member cell as a `mailto:` link sitting under
        // the display_name. The remaining columns fit the right-
        // pane width (~840px) without horizontal overflow, so the
        // scroll wrapper stays as a defensive measure for very
        // narrow viewports only.
        // 2026-05-15 — ExportButtons strip sits above the table.
        // Exports the CURRENTLY FILTERED rows (`filtered`) so what
        // you see is what you get — search + position + status
        // filters all flow through.
        <>
        <div className="flex items-center justify-between gap-3 mb-2 flex-wrap">
          <p className="text-[11px] text-text-light tabular-nums">
            Showing {filtered.length} of {members.length} {members.length === 1 ? 'member' : 'members'}
          </p>
          <ExportButtons
            filename="members"
            title="Members Roster"
            // Single source of truth: export columns are derived from
            // the same `memberColumns` array that powers the visible
            // table. Rename a header in the array → both surfaces
            // update in lockstep.
            columns={toExportColumns(memberColumns)}
            rows={filtered}
          />
        </div>
        <div className="rounded-lg border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-white/5">
                  {memberVisibleColumns.map((col) => (
                    <TmHeaderCell key={col.key} className={col.thClassName}>
                      {col.key === 'actions' ? (
                        <span className="sr-only">{col.header}</span>
                      ) : (
                        col.header
                      )}
                    </TmHeaderCell>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((member) => {
                  const isInactive = member.status === 'inactive'
                  const isLoading = actionLoadingId === member.id
                  return (
                    <tr
                      key={member.id}
                      className={`border-b border-white/5 last:border-0 hover:bg-white/[0.03] transition-colors group ${
                        isInactive ? 'opacity-50' : ''
                      } ${isLoading ? 'opacity-60 pointer-events-none' : ''}`}
                    >
                      {memberVisibleColumns.map((col) => (
                        <td key={col.key} className={`px-5 py-4 ${col.tdClassName ?? ''}`}>
                          {col.render!(member)}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}
      </>)}

      {/* 2026-05-23 — Work Scheduler section. Admin adds recurring
          weekly hours + one-off blocks per member, reviews member-
          proposed pending requests. Defaults form's weekday picker
          to studio's Tue–Sat work week. */}
      {activeSection === 'scheduler' && <WorkScheduler members={members} adminId={profile?.id ?? ''} />}

      {activeSection === 'clock-data' && <ClockDataSection members={members} />}

      {/* 2026-05-14 — Activity section moved from a per-row drawer
          (originally PR #179) into the left-rail per user direction:
          "I want activity to be in the side menu on the left, under
          clock data". Same data, larger lateral room, member picker
          mirrors the Clock Data tab's filter shape. */}
      {activeSection === 'activity' && <MemberActivitySection members={members} />}

        </section>
      </div>

      {/* Slide-over form */}
      {showForm && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={closeForm} />
          <aside
            className="absolute right-0 top-0 h-full w-full max-w-lg bg-surface border-l border-border shadow-2xl flex flex-col animate-slide-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-manager-panel-title"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
              <h2 id="team-manager-panel-title" className="font-semibold text-lg">
                {editingMember
                  ? 'Edit Team Member'
                  : createdMember
                    ? `${createdMember.profile.display_name} added`
                    : `Add Team Member · Step ${step} of 3`}
              </h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={closeForm}
                aria-label="Close"
                className="!p-1.5"
              >
                <X size={18} aria-hidden="true" />
              </Button>
            </div>

            {/* Step indicator (add mode only — hidden once the
                success state takes over). */}
            {!editingMember && !createdMember && (
              <div className="px-6 py-3 border-b border-border bg-surface-alt/40">
                <div className="flex items-center gap-2">
                  {[
                    { n: 1, label: 'Profile' },
                    { n: 2, label: 'Templates' },
                    { n: 3, label: 'Review' },
                  ].map((s, i) => (
                    <div key={s.n} className="flex items-center gap-2 flex-1">
                      <div
                        className={`shrink-0 w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center transition-colors ${
                          step >= s.n
                            ? 'bg-gold text-black'
                            : 'bg-surface-alt text-text-light border border-border'
                        }`}
                      >
                        {step > s.n ? <Check size={11} /> : s.n}
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          step === s.n ? 'text-text' : 'text-text-muted'
                        }`}
                      >
                        {s.label}
                      </span>
                      {i < 2 && (
                        <div className={`flex-1 h-px ${step > s.n ? 'bg-gold' : 'bg-border'}`} />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto flex flex-col">
              <div className="p-6 space-y-5 flex-1">
                {/* ─── Step 4 — Success ─── */}
                {createdMember && (
                  <div className="space-y-4">
                    {createdMember.setupLink ? (
                      <SetupLinkReveal
                        email={createdMember.profile.email ?? ''}
                        displayName={createdMember.profile.display_name}
                        setupLink={createdMember.setupLink}
                        headline={
                          createdMember.action === 'reactivated'
                            ? `${createdMember.profile.display_name} is back on the roster`
                            : `${createdMember.profile.display_name} added`
                        }
                        subhead="Send them this setup link — copy it into a text or DM, or use the Gmail button. They'll pick their own password and go Active on first sign-in."
                      />
                    ) : (
                      <div role="alert" className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-amber-200">
                        {createdMember.profile.display_name} was added, but the setup link could not
                        be generated{createdMember.linkWarning ? `: ${createdMember.linkWarning}` : ''}.
                        Use <span className="font-semibold">New setup link</span> in their action menu to retry.
                      </div>
                    )}
                    <p className="text-[11px] text-text-light">
                      Need another one later? Every pending member has a{' '}
                      <span className="font-medium text-text">New setup link</span> action in their menu,
                      and active members have <span className="font-medium text-text">Password reset link</span>.
                    </p>
                  </div>
                )}

                {/* ─── Step 1 — Profile ─── */}
                {!createdMember && (editingMember || step === 1) && (
                <>
                <Input
                  id="team-member-display-name"
                  label="Full Name"
                  required
                  autoFocus
                  placeholder="Jane Smith"
                  value={formData.display_name}
                  onChange={e => setFormData({ ...formData, display_name: e.target.value })}
                />

                <Input
                  id="team-member-email"
                  label="Email"
                  type="email"
                  required
                  placeholder="jane@example.com"
                  // 2026-05-14 — email is now editable after creation.
                  // The submit handler routes through the
                  // `admin-update-email` edge function (owner-only,
                  // updates auth.users + team_members in one call).
                  hint={
                    editingMember
                      ? 'Editing the email reassigns the login identity. Owner-only.'
                      : 'Will be normalized to lowercase on save.'
                  }
                  value={formData.email}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                />

                {!editingMember && (
                  <div className="rounded-xl border border-border bg-surface-alt/50 px-4 py-3 flex items-start gap-3">
                    <Mail size={15} className="text-gold shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="text-[13px] text-text-muted">
                      After you create them, you'll get a secure setup link to send them directly
                      (text, DM, or email). They click it, pick their password, and go Active on first sign-in.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <Select
                    id="team-member-position"
                    label="Position"
                    value={formData.position}
                    onChange={e => setFormData({ ...formData, position: e.target.value })}
                  >
                    {POSITIONS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                    <option value="custom">Custom Position...</option>
                  </Select>
                  <Select
                    id="team-member-role"
                    label="Role"
                    value={formData.role}
                    onChange={e => setFormData({ ...formData, role: e.target.value as 'admin' | 'intern' })}
                  >
                    <option value="intern">Member</option>
                    <option value="admin">Admin</option>
                  </Select>
                </div>

                {formData.position === 'custom' && (
                  <Input
                    id="team-member-custom-position"
                    label="Custom Position Name"
                    placeholder="e.g. Session Musician"
                    value={customPosition}
                    onChange={e => setCustomPosition(e.target.value)}
                  />
                )}

                <Select
                  id="team-member-managed-by"
                  label="Reports To"
                  value={formData.managed_by}
                  onChange={e => setFormData({ ...formData, managed_by: e.target.value })}
                >
                  <option value="">No Manager (Top Level)</option>
                  {adminsAndOwners
                    .filter(m => m.id !== editingMember?.id)
                    .map(m => (
                      <option key={m.id} value={m.id}>
                        {m.display_name} ({getPositionLabel(m.position ?? 'intern')})
                      </option>
                    ))}
                </Select>

                <div className="grid grid-cols-2 gap-4">
                  <Input
                    id="team-member-phone"
                    label="Phone"
                    placeholder="(555) 123-4567"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  />
                  <Input
                    id="team-member-start-date"
                    label="Start Date"
                    type="date"
                    value={formData.start_date}
                    onChange={e => setFormData({ ...formData, start_date: e.target.value })}
                  />
                </div>

                <Select
                  id="team-member-status"
                  label="Status"
                  value={formData.status}
                  onChange={e => setFormData({ ...formData, status: e.target.value as 'active' | 'inactive' })}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </Select>
                </>
                )}

                {/* ─── Step 2 — Templates ─── */}
                {!createdMember && !editingMember && step === 2 && (
                  <div className="space-y-6">
                    <div>
                      <h3 className="text-sm font-semibold flex items-center gap-2 text-text">
                        <ClipboardList size={14} className="text-gold" aria-hidden="true" />
                        Assign templates
                      </h3>
                      <p className="text-xs text-text-muted mt-1">
                        Pick the daily and weekly checklists this member should run on first
                        sign-in. Defaults for their position are pre-checked.
                      </p>
                    </div>

                    {templatesLoading ? (
                      <div className="flex items-center gap-2 text-xs text-text-muted">
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                        Loading templates…
                      </div>
                    ) : (
                      <>
                        <TemplatePicker
                          label="Daily templates"
                          templates={dailyTemplates}
                          selectedIds={selectedDailyTemplateIds}
                          onToggle={(id) => {
                            setSelectedDailyTemplateIds((prev) => {
                              const next = new Set(prev)
                              if (next.has(id)) next.delete(id)
                              else next.add(id)
                              return next
                            })
                          }}
                        />
                        <TemplatePicker
                          label="Weekly templates"
                          templates={weeklyTemplates}
                          selectedIds={selectedWeeklyTemplateIds}
                          onToggle={(id) => {
                            setSelectedWeeklyTemplateIds((prev) => {
                              const next = new Set(prev)
                              if (next.has(id)) next.delete(id)
                              else next.add(id)
                              return next
                            })
                          }}
                        />
                      </>
                    )}

                    <p className="text-[11px] text-text-light">
                      You can skip this step and assign templates later from the Templates page.
                    </p>
                  </div>
                )}

                {/* ─── Step 3 — Review ─── */}
                {!createdMember && !editingMember && step === 3 && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold flex items-center gap-2 text-text">
                        <UserCheck size={14} className="text-gold" aria-hidden="true" />
                        Review &amp; create
                      </h3>
                      <p className="text-xs text-text-muted mt-1">
                        Confirm everything below. You'll get a secure setup link to send to{' '}
                        <span className="font-semibold text-text">{formData.display_name || 'the new member'}</span>{' '}
                        right after.
                      </p>
                    </div>

                    <ReviewSummary
                      label="Profile"
                      rows={[
                        ['Name', formData.display_name],
                        ['Email', normalizeEmail(formData.email)],
                        ['Role', formData.role],
                        ['Position', formData.position === 'custom' ? customPosition : getPositionLabel(formData.position)],
                        ['Manager', getManagerName(formData.managed_by) ?? 'None'],
                        ['Phone', formData.phone || '—'],
                        ['Start date', formData.start_date || '—'],
                        ['Onboarding', 'Setup link generated for you to send'],
                      ]}
                    />

                    <ReviewSummary
                      label="Templates"
                      rows={[
                        [
                          'Daily',
                          selectedDailyTemplateIds.size === 0
                            ? 'None'
                            : Array.from(selectedDailyTemplateIds)
                                .map((id) => dailyTemplates.find((t) => t.id === id)?.name ?? id)
                                .join(', '),
                        ],
                        [
                          'Weekly',
                          selectedWeeklyTemplateIds.size === 0
                            ? 'None'
                            : Array.from(selectedWeeklyTemplateIds)
                                .map((id) => weeklyTemplates.find((t) => t.id === id)?.name ?? id)
                                .join(', '),
                        ],
                      ]}
                    />
                  </div>
                )}
              </div>

              <div className="sticky bottom-0 flex items-center justify-between gap-2 px-6 py-4 border-t border-border bg-surface">
                {createdMember ? (
                  // Lean 1 — success state: only show Done. Closing
                  // also tears down the createdMember state so the
                  // next "Add Member" click starts fresh on Step 1.
                  <>
                    <span />
                    <Button type="button" variant="primary" onClick={closeForm}>
                      Done
                    </Button>
                  </>
                ) : (
                  <>
                    {/* Left: Back / Cancel */}
                    <div>
                      {!editingMember && step > 1 ? (
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={handleBack}
                          iconLeft={<ChevronLeft size={14} aria-hidden="true" />}
                        >
                          Back
                        </Button>
                      ) : (
                        <Button type="button" variant="ghost" onClick={closeForm}>
                          Cancel
                        </Button>
                      )}
                    </div>
                    {/* Right: Next / Create / Update */}
                    <div className="flex items-center gap-2">
                      {!editingMember && step < 3 ? (
                        <Button
                          type="button"
                          variant="primary"
                          onClick={handleNext}
                          iconLeft={<ChevronRight size={14} aria-hidden="true" />}
                        >
                          Next
                        </Button>
                      ) : (
                        <Button
                          type="submit"
                          variant="primary"
                          loading={submitting}
                          iconLeft={!submitting ? <Save size={16} aria-hidden="true" /> : undefined}
                        >
                          {editingMember ? 'Update Member' : 'Create & Get Setup Link'}
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </form>
          </aside>
        </div>
      )}

      {removeTarget && (
        <RemoveMemberModal
          memberId={removeTarget.id}
          memberName={removeTarget.name}
          onClose={() => setRemoveTarget(null)}
          onDone={(action) => {
            toast(
              action === 'archived'
                ? `${removeTarget.name} archived — history kept, login disabled`
                : `${removeTarget.name} deleted — their email can be re-added anytime`,
              'success',
            )
            setRemoveTarget(null)
            loadMembers()
          }}
        />
      )}

      {linkModal && (
        <SetupLinkModal
          email={linkModal.email}
          displayName={linkModal.displayName}
          setupLink={linkModal.setupLink}
          headline={linkModal.headline}
          subhead={linkModal.subhead}
          onClose={() => setLinkModal(null)}
        />
      )}
    </div>
  )
}

// ─── Step 2 helper: template multi-select list ───────────────────────

function TemplatePicker({
  label,
  templates,
  selectedIds,
  onToggle,
}: {
  label: string
  templates: ReportTemplate[]
  selectedIds: Set<string>
  onToggle: (id: string) => void
}) {
  return (
    <div>
      <p className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">
        {label}
      </p>
      {templates.length === 0 ? (
        <p className="text-xs text-text-light italic">
          No {label.toLowerCase()} available. Create one from the Templates page first.
        </p>
      ) : (
        <ul className="space-y-1.5 rounded-lg border border-border divide-y divide-border/60">
          {templates.map((t) => {
            const checked = selectedIds.has(t.id)
            return (
              <li key={t.id}>
                <label
                  className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-surface-alt/60 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(t.id)}
                    className="w-4 h-4 rounded border-border accent-gold focus-ring"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-text truncate">{t.name}</p>
                    <p className="text-[11px] text-text-light truncate">
                      {t.fields?.length ?? 0} item{(t.fields?.length ?? 0) === 1 ? '' : 's'}
                      {t.position ? ` · default for ${t.position}` : ''}
                    </p>
                  </div>
                  {t.is_default && (
                    <Badge variant="gold" size="sm">
                      Default
                    </Badge>
                  )}
                </label>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// ─── Step 3 helper: read-only summary block ──────────────────────────

function ReviewSummary({
  label,
  rows,
}: {
  label: string
  rows: Array<[string, string]>
}) {
  return (
    <div className="rounded-lg border border-border bg-surface-alt/40 overflow-hidden">
      <p className="px-4 py-2 border-b border-border text-[11px] font-semibold text-text-muted uppercase tracking-wide">
        {label}
      </p>
      <dl className="divide-y divide-border/60">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[120px_1fr] gap-3 px-4 py-2">
            <dt className="text-xs text-text-muted">{k}</dt>
            <dd className="text-xs text-text break-words">{v || '—'}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

// PR #49 — table helpers ported from MyTeam.tsx so this file is the
// canonical Members admin surface. `Tm` prefix avoids any future
// collision with similarly-named atoms in other files.

function TmHeaderCell({ children, className }: { children: React.ReactNode; className?: string }) {
  return <th className={`px-5 py-3 text-left text-label ${className ?? ''}`}>{children}</th>
}

function TmAccessBadge({ role }: { role?: string }) {
  const isAdmin = role === 'admin' || role === 'owner'
  if (isAdmin) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-gold bg-gold/10 border border-gold/25 px-2 py-0.5 rounded">
        <Shield size={10} aria-hidden="true" />
        Admin
      </span>
    )
  }
  return (
    <span className="inline-flex items-center text-[10px] font-semibold text-text-muted bg-surface-alt border border-border px-2 py-0.5 rounded">
      Standard
    </span>
  )
}

function formatDate(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/**
 * Term cell — "Jan 15, 2024 – present" when end_date is absent,
 * otherwise "Jan 15, 2024 – Jun 30, 2024". Em-dash if no start_date.
 */
function formatTerm(m: TeamMember): string {
  const start = m.start_date ? formatDate(m.start_date) : null
  if (!start || start === '—') return '—'
  const end = m.end_date ? formatDate(m.end_date) : 'present'
  return `${start} – ${end}`
}
