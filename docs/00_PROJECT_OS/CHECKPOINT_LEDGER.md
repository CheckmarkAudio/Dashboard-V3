# Checkpoint Ledger

Purpose: append-only record of who did what, when, why, with verification and open gaps.

This file helps future sessions answer "where were we?" and "who tackles what?" without relying on chat memory.

## Entry Template

```text
## YYYY-MM-DD HH:MM TZ - ACTOR - Short title

Lane:
- [role lane]

Summary:
- [what changed]

Files changed:
- [paths]

Verification:
- [commands, previews, manual checks, or not run]

Open gaps:
- [NEEDS-DIRECTOR / NEEDS-WORKER-TEST / ASSUMPTION / BLOCKED]

Token/source note:
- [displayed token usage if visible, or exact token total not visible]

Signature:
- ACTOR:
```

## 2026-07-08 18:46 MDT - CODEX - Project OS foundation and daily tasks proof point

Lane:
- Codex: repo/documentation architecture, roadmap wiring, scoped `/daily` implementation, verification.

Summary:
- Created the first Project OS layer so the broad Checkmark vision, shared language, safety laws, roles, history process, design system, and accountability protocol are durable repo infrastructure.
- Preserved `docs/pwa/APP_BUILD_ROADMAP.md` as the master phase order.
- Reframed `/daily` Tasks as the first tactical proof point of the broader website/UI reform, not the core vision itself.
- Converted `/daily` to open on My Tasks with secondary task contexts behind a sidebar/pane system earlier in this session.

Files changed:
- `docs/00_PROJECT_OS/README.md`
- `docs/00_PROJECT_OS/01_VISION_AND_PURPOSE.md`
- `docs/00_PROJECT_OS/02_LANGUAGE_AND_KEYS.md`
- `docs/00_PROJECT_OS/03_LAWS_AND_SAFETY.md`
- `docs/00_PROJECT_OS/04_ROLES_AND_ACCOUNTABILITY.md`
- `docs/00_PROJECT_OS/05_HISTORY_AND_LEARNING.md`
- `docs/00_PROJECT_OS/06_ART_AND_DESIGN_SYSTEM.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`
- `docs/AI_CODERS_READ_THIS_FIRST.md`
- `docs/pwa/APP_BUILD_ROADMAP.md`
- `docs/pwa/WEB_INTERFACE_POLISH_ROADMAP.md`
- `docs/pwa/PWA_STRATEGY.md`
- `docs/ux/WORKER_OBVIOUSNESS_AUDIT.md`
- `docs/ux/TASKS_PAGE_REDESIGN_PLAN.md`
- `docs/ux/SCHEDULE_UX_REDESIGN_PLAN.md`
- `docs/ux/MESSAGES_DISCOVERY_PLAN.md`
- `.claude/commands/start-session.md`
- `.claude/skills/worker-obviousness/SKILL.md`
- `.claude/skills/project-os/SKILL.md`
- `docs/PROJECT_STATE.md`
- `docs/claude-web-dev-guardrails.md`
- `src/pages/DailyChecklist.tsx`

Verification:
- `npm run build` passed earlier in the session after the `/daily` runtime change.
- `git diff --check` passed after Project OS wiring.
- `npm run build` passed after Project OS wiring.
- `rg` checks confirmed Project OS references in startup, roadmap, guardrail, skill, state, and UX files.

Open gaps:
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: Gavin or another worker should test whether `/daily` now clearly starts on My Tasks and whether secondary panes are understandable.
- <span style="color:#d97706">NEEDS-DIRECTOR</span>: vacation/time-off final wording and data model need director approval before backend work.
- <span style="color:#7c3aed">ASSUMPTION</span>: historical docs should be indexed before any destructive consolidation.

Token/source note:
- Exact token total not visible in this repo file. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-09 05:23 MDT - CODEX - Overview and dashboard main-view shells

Lane:
- Codex: scoped landing-page UI refinement, existing-widget reuse, verification.

Summary:
- Added a Today View / Widget View toggle to the member Overview page.
- Added a Command View / Widget View toggle to the admin Dashboard page.
- Added left sidebars on both pages using the same `AdminSectionNavItem` formula as Tasks, Settings, and Members.
- Kept Overview aesthetically softer and personal with Today, My Tasks, Calendar, and Messages panes.
- Kept Dashboard more operational with Command, Requests, Schedule, and Alerts panes.
- Preserved the existing full `WorkspacePanel` widget layout behind Widget View on both pages.
- Reused existing widget components and data sources; no Supabase or query behavior changed.

Files changed:
- `src/pages/Dashboard.tsx`
- `src/pages/admin/Hub.tsx`
- `docs/pwa/WEB_INTERFACE_POLISH_ROADMAP.md`
- `docs/ux/WORKER_OBVIOUSNESS_AUDIT.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `npm run build` passed.

Open gaps:
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: Confirm whether Today View vs Widget View and Command View vs Widget View are obvious without explanation.
- <span style="color:#7c3aed">ASSUMPTION</span>: Reusing existing widget components inside non-draggable cards is acceptable for this first hierarchy pass.

Token/source note:
- Exact token total not visible in this repo file. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-09 05:37 MDT - CODEX - Overview and Dashboard action/social rail polish

Lane:
- Codex: scoped landing-page UI refinement, existing-widget reuse, verification.

Summary:
- Moved the social media icon/count strip out of the crowded page-header action area on the main Overview and Dashboard views.
- Put Overview's social strip plus `Book a Session` into a warmer `Home base` sidebar footer so the page reads more like a personal landing area.
- Put Dashboard's `Quick Assign` and social strip into a neutral `Command` sidebar footer so admin action stays close without making the page feel identical to Tasks.
- Kept the previous full widget layouts behind `Widget View`, with the primary action still available beside the member strip there.
- Left data queries, Supabase behavior, routing, auth, widgets, and modal internals unchanged.

Files changed:
- `src/pages/Dashboard.tsx`
- `src/pages/admin/Hub.tsx`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `npm run build` passed.

Open gaps:
- <span style="color:#2563eb">NEEDS-VISUAL-QA</span>: Browser automation timed out on the in-app browser connection, so final visual judgment should be checked manually in the running preview.
- <span style="color:#7c3aed">ASSUMPTION</span>: Keeping social icons in the main-view side rails and keeping primary actions beside the member strip only in Widget View is the least-cluttered placement for this slice.

Token/source note:
- Exact token total not visible in this repo file. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-09 05:46 MDT - CODEX - Stabilized top action strips for social and booking controls

Lane:
- Codex: scoped landing-page UI refinement, worker-obviousness implementation, verification.

Summary:
- Replaced the moving Overview/Dashboard rail-footer action clusters with stable top action strips beneath the member row.
- Added a compact `SocialStatsBar` variant so social media links can render as slimmer professional pills instead of only large circular bubbles.
- Kept `Book a Session` and `Quick Assign` visible near the top, but grouped them with the compact social strip in a cleaner horizontal layout.
- Removed the height-dependent rail footer placement that made the controls appear to jump when selecting different sidebar panes.
- Left data queries, social links/counts, modals, Supabase behavior, auth, routing, and widget rendering unchanged.

Files changed:
- `src/components/members/MemberHighlights.tsx`
- `src/pages/Dashboard.tsx`
- `src/pages/admin/Hub.tsx`
- `src/components/Layout.tsx`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `npm run build` passed.

Open gaps:
- <span style="color:#2563eb">NEEDS-VISUAL-QA</span>: User should review the running preview for final taste, spacing, and whether the compact social pills feel approachable enough.

Token/source note:
- Exact token total not visible in this repo file. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-09 06:02 MDT - CODEX - Removed action-strip subtext and captured score-block direction

Lane:
- Codex: scoped landing-page UI correction, roadmap capture, verification.

Summary:
- Removed the recently-added visible "Studio pulse", "Social reach + booking", "Fast lane", and "Assign + studio reach" subtext from Overview and Dashboard.
- Kept the compact social links plus `Book a Session` / `Quick Assign` actions in stable top action strips.
- Captured the next Overview/Dashboard direction as real numbered feature blocks: tasks left, message follow-up left, sessions left today, and media added today.
- Documented that those blocks must use live product data and link back to Tasks, Forum/DMs, Booking, and Media.
- Documented that daily score history should be backend snapshot data with CSV export, not a browser-written CSV file.

Files changed:
- `src/pages/Dashboard.tsx`
- `src/pages/admin/Hub.tsx`
- `docs/pwa/WEB_INTERFACE_POLISH_ROADMAP.md`
- `docs/ux/WORKER_OBVIOUSNESS_AUDIT.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `npm run build` passed.

Open gaps:
- <span style="color:#d97706">NEEDS-DIRECTOR</span>: Define exact metric semantics before implementation: message follow-up, sessions left, team vs personal scope, and media count scope.
- <span style="color:#d97706">NEEDS-DIRECTOR</span>: Approve backend snapshot table/export design before any automatic daily CSV-style logging work.

Token/source note:
- Exact token total not visible in this repo file. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-09 06:11 MDT - CODEX - Clarified personal-first score block semantics

Lane:
- Codex: roadmap capture, metric-scope clarification, verification.

Summary:
- Recorded that Overview score blocks are personal-first by default.
- Clarified that teamwide details should be a later toggle or drill-in, not the default worker view.
- Clarified that `Tasks left` means the user's own incomplete active task list, not only daily tasks.
- Clarified that `Message follow-up left` means personal unread/follow-up message notifications.
- Clarified that `Media added` should use a monthly count so it feels meaningful.
- Preserved the product goal: make the Overview feel fun, gratifying, and accomplishment-oriented while still tied to real data.

Files changed:
- `docs/pwa/WEB_INTERFACE_POLISH_ROADMAP.md`
- `docs/ux/WORKER_OBVIOUSNESS_AUDIT.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- Docs-only update; `git diff --check` passed.

Open gaps:
- <span style="color:#d97706">NEEDS-DIRECTOR</span>: Later implementation still needs code-level review of exact message follow-up source and snapshot-table permissions.

Token/source note:
- Exact token total not visible in this repo file. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-09 05:02 MDT - CODEX - Tasks admin-sidebar formula alignment

Lane:
- Codex: scoped `/daily` UI refinement, existing design-pattern alignment, verification.

Summary:
- Changed `/daily` from a temporary custom task rail to the same `AdminSectionNavItem` sidebar pattern used by Settings and Members.
- Kept the task choices as My Tasks, Team Tasks, Studio Tasks, and Widget View.
- Preserved task data, Supabase behavior, completion, reorder, filter, and detail-modal behavior.

Files changed:
- `src/pages/DailyChecklist.tsx`
- `docs/ux/TASKS_PAGE_REDESIGN_PLAN.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `npm run build` passed.
- In-app browser check confirmed `/daily` has the shared task-section sidebar and opens on My Tasks.

Open gaps:
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: Confirm the sidebar label names feel obvious to employees.
- <span style="color:#7c3aed">ASSUMPTION</span>: The responsive behavior should match Settings/Members, including stacking below the desktop breakpoint.

Token/source note:
- Exact token total not visible in this repo file. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-09 05:08 MDT - CODEX - Tasks main-widget view split correction

Lane:
- Codex: scoped `/daily` UI correction, existing design-pattern alignment, verification.

Summary:
- Moved Widget View out of the `/daily` sidebar and made it a page-header toggle.
- Restored Widget View as the full-width task `WorkspacePanel` layout instead of a nested right-pane option.
- Kept the focused main-view sidebar limited to My Tasks, Team Tasks, and Studio Tasks.
- Changed the main task grid to stretch the sidebar down to match the content panel height.
- Preserved task data, Supabase behavior, completion, reorder, filter, and detail-modal behavior.

Files changed:
- `src/pages/DailyChecklist.tsx`
- `docs/ux/TASKS_PAGE_REDESIGN_PLAN.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `git diff --check` passed.
- `npm run build` passed.

Open gaps:
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: Confirm the Main View / Widget View toggle feels obvious to employees.

Token/source note:
- Exact token total not visible in this repo file. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-08 21:58 MDT - CODEX - Public-safe AI worker preview harness

Lane:
- Codex: safe preview strategy, fake-data static page, worker-obviousness documentation.

Summary:
- Added a public-safe, fake-data preview page that ChatGPT or another AI reviewer can explore without accessing the real login-protected workspace.
- Documented the page as an AI usability preview harness, not live app truth.
- Explicitly warned against exposing `npm run dev` publicly because local dev has a development auth bypass.

Files changed:
- `public/ai-worker-preview.html`
- `docs/ux/WORKER_OBVIOUSNESS_AUDIT.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `git diff --check` passed.
- `npm run build` passed.
- Build copied the page to `dist/ai-worker-preview.html`.
- Browser plugin blocked direct `file://` reload by policy; user will review the generated HTML/browser page manually.

Open gaps:
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: ChatGPT/AI review can find obvious friction, but real employee testing still needs Gavin or another worker.
- <span style="color:#7c3aed">ASSUMPTION</span>: Vercel preview will serve the static page at `/ai-worker-preview.html` after deployment.

Token/source note:
- Exact token total not visible in this tool. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-08 22:56 MDT - CODEX - ChatGPT role boundary and optional preview todo

Lane:
- Codex: AI role policy, safety boundaries, roadmap documentation.

Summary:
- Recorded the real-app ChatGPT preview path as a deferred, low-priority TODO rather than a default QA workflow.
- Expanded ChatGPT's lane toward public research with citations, usability scripts, microcopy, worker roleplay, feedback synthesis, and plain-language tradeoff summaries.
- Reconfirmed that ChatGPT is not a source of truth for current repo architecture, branch status, migrations, RLS, production readiness, or secrets.

Files changed:
- `docs/AI_CODERS_READ_THIS_FIRST.md`
- `docs/00_PROJECT_OS/04_ROLES_AND_ACCOUNTABILITY.md`
- `docs/pwa/APP_BUILD_ROADMAP.md`
- `docs/ux/WORKER_OBVIOUSNESS_AUDIT.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `git diff --check` passed.

Open gaps:
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: real employees still need to test worker-obviousness; ChatGPT can help prepare scripts and summarize feedback, but cannot replace worker truth.
- <span style="color:#7c3aed">ASSUMPTION</span>: ChatGPT research is only evidence-grade when the session can browse and cite sources.

Token/source note:
- Exact token total not visible in this tool. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-09 01:00 MDT - CODEX - Daily clean-audit mobile follow-up

Lane:
- Codex: scoped `/daily` review, mobile polish, verification, checkpointing.

Summary:
- Reviewed Claude's clean-session `/daily` audit output.
- Confirmed the core `/daily` behavior is structurally sound: My Tasks opens first, My Tasks interactions stay inside `MyTasksCard`, and secondary task contexts render as panes.
- Applied the two low-risk mobile fixes from the audit: hid the redundant mobile sidebar heading and made the tall pane/content min-heights desktop-only.

Files changed:
- `src/pages/DailyChecklist.tsx`
- `docs/ux/TASKS_PAGE_REDESIGN_PLAN.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `git diff --check` passed before the docs note.
- `npm run build` passed after the `/daily` mobile fixes.

Open gaps:
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: real employee testing still needs to confirm Team Tasks vs Studio Tasks wording.
- <span style="color:#7c3aed">ASSUMPTION</span>: Claude's audit was static code review, not a live browser click-through.

Token/source note:
- Exact token total not visible in this tool. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-09 03:24 MDT - CODEX - ChatGPT nav research sanitized and integrated

Lane:
- Codex: documentation architecture, research intake guardrails, UX source-of-truth extraction.

Summary:
- Compressed two ChatGPT-generated navigation/task research drafts into one sanitized research proposal.
- Removed raw draft files that contained overbroad "final" and direct implementation-prompt language.
- Preserved useful source leads and product hypotheses while marking them as research intake, not roadmap truth.
- Extracted durable ideas into the web polish roadmap, Messages discovery plan, and Tasks redesign plan.

Files changed:
- `docs/ux/CHATGPT_TASK_FIRST_NAV_RESEARCH_PROPOSAL.md`
- `docs/ux/Dashboard-V3_Nav_Task_Research_Reports.md`
- `docs/ux/Dashboard-V3_Task_First_Nav_Reform_Plan.md`
- `docs/pwa/WEB_INTERFACE_POLISH_ROADMAP.md`
- `docs/ux/MESSAGES_DISCOVERY_PLAN.md`
- `docs/ux/TASKS_PAGE_REDESIGN_PLAN.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `git diff --check` passed after the docs update.
- `rg` check confirmed no remaining raw "Gavin owner" or "Begin implementing Phase 1" handoff language in the UX/PWA docs; remaining matches are intentional warning/checkpoint text.

Open gaps:
- <span style="color:#d97706">NEEDS-DIRECTOR</span>: Later global shell decision remains open: keep Overview as logged-in landing, or make `/daily` the default once task UI is proven.
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: Test whether employees find "Messages" or "Direct Messages" clearer.
- <span style="color:#7c3aed">ASSUMPTION</span>: ChatGPT source links are preserved as research leads, not independently verified citations.

Token/source note:
- Exact token total not visible in this repo file. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-09 03:34 MDT - CODEX - Messages discovery first UI slice

Lane:
- Codex: scoped worker-obviousness implementation, UI-only Messages/Forum discovery pass, verification.

Summary:
- Made the header Messages entry more discoverable by adding a visible label on wider desktop screens.
- Clarified the Messages dropdown as direct teammate chats.
- Strengthened unread states with text/counts, not only color dots.
- Made the Forum Direct Messages section more visible with a stronger header, subtitle, labeled New button, and a clear empty-state action.

Files changed:
- `src/components/messages/MessagesBell.tsx`
- `src/pages/Content.tsx`
- `docs/ux/MESSAGES_DISCOVERY_PLAN.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `git diff --check` passed before the build.
- `npm run build` passed.

Open gaps:
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: Have Gavin or another worker try to find and start a DM without coaching.
- <span style="color:#7c3aed">ASSUMPTION</span>: This first slice improves discovery without needing the later full app-shell/sidebar nav reform.

Token/source note:
- Exact token total not visible in this repo file. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-09 04:02 MDT - CODEX - Tasks sidebar widget-view priority fix

Lane:
- Codex: scoped `/daily` UI refinement, worker-obviousness implementation, verification.

Summary:
- Updated `/daily` to make the left sidebar match the requested task-group model: My Tasks, Team Tasks, Studio Tasks, and Widget View.
- Removed Checklist as a primary task-group pane for this slice so the sidebar is less busy.
- Restored the full task widget layout behind the Widget View option using the existing `WorkspacePanel` and `TASKS_WIDGET_DEFINITIONS`.
- Kept task data, Supabase queries, task completion, and realtime behavior unchanged.

Files changed:
- `src/pages/DailyChecklist.tsx`
- `docs/ux/TASKS_PAGE_REDESIGN_PLAN.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `git diff --check` passed before docs update.
- `npm run build` passed.

Open gaps:
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: Confirm whether "Widget View" is understandable to employees and whether Checklist being inside Widget View feels discoverable enough.

Token/source note:
- Exact token total not visible in this repo file. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-22 06:14 MDT - CODEX - Member presence persistence PR1

Lane:
- Codex: schema/RLS/RPC/auth-shell, production migration application, contract typing, checkpointing.

Summary:
- Completed the Member Activity & Presence PR1 foundation on `codex/member-presence-sessions` / PR #304.
- Added a lightweight persisted heartbeat model with `member_presence_sessions`, one open session per member, and a 10-minute idle rollover.
- Added `presence_ping(p_idle_minutes default 10)` and `presence_close()` SECURITY DEFINER RPCs; members/admins can read through RLS, writes stay RPC-only.
- Added `src/lib/queries/presence.ts` with the exported `PresenceSession` contract that PR2 `buildActivityDay` and PR3 widgets will consume.
- Wired `usePresenceHeartbeat()` into `Layout` so authenticated app sessions ping on mount, visible-tab interval, visible-tab return, and route change; sign-out awaits `presence_close()`.
- Updated `src/types/database.ts` with the matching table/RPC shape because the Supabase type-generation command requires a missing `SUPABASE_ACCESS_TOKEN` in this environment.

Files changed:
- `supabase/migrations/20260722120000_member_presence_sessions.sql`
- `src/lib/queries/presence.ts`
- `src/lib/presence/usePresenceHeartbeat.ts`
- `src/components/Layout.tsx`
- `src/types/database.ts`
- `docs/PROJECT_STATE.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `npm run build` passed after the type-contract update.
- `supabase db query --linked -f supabase/migrations/20260722120000_member_presence_sessions.sql` applied the migration to linked production.
- Direct linked-db verification confirmed `public.member_presence_sessions`, `presence_ping`, and `presence_close` exist.
- Direct linked-db policy verification confirmed exactly two RLS SELECT policies: members read own sessions and admins read team sessions.
- Direct linked-db function-shape verification confirmed `presence_ping` and `presence_close` are SECURITY DEFINER, `search_path=public`, executable by `authenticated`, and not executable by `anon` or `public`.
- `supabase db lint --linked --schema public --level warning --fail-on error` was not runnable here because the CLI needs `SUPABASE_ACCESS_TOKEN`; true Supabase Advisor/MCP verification remains a follow-up.

Open gaps:
- <span style="color:#d97706">NEEDS-DIRECTOR</span>: run Supabase Advisor / `get_advisors` from a session with Supabase Management access and confirm no new ERRORs; expected new notices, if any, should be the standard SECURITY DEFINER executable notices already accepted in this project.
- <span style="color:#d97706">NEEDS-DIRECTOR</span>: run true generated types (`supabase gen types typescript --project-id ncljfjdcyswoeitsooty`) once `SUPABASE_ACCESS_TOKEN` is available; `src/types/database.ts` currently has a hand-applied generated-shape patch for this PR's table/RPCs.
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: after PR #304 preview/main deploy, open the app as a real member, confirm a row appears, wait for the heartbeat to advance `last_seen_at`, and sign out to confirm `ended_at` is set.
- <span style="color:#7c3aed">ASSUMPTION</span>: no UI should read this table until PR2 computes activity intervals; PR1 intentionally writes only.

Token/source note:
- Exact token total not visible in this tool. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-22 08:14 MDT - CODEX - Presence PR2 handoff notes

Lane:
- Codex: documentation handoff, project-state clarification, Claude lane setup.

Summary:
- Updated `docs/PROJECT_STATE.md` so PR #304 is no longer described as in flight; it is now recorded as merged on `main` at `de402d9`.
- Added a dedicated Claude handoff anchor for Member Activity PR2 with the confirmed `PresenceSession` contract, lane boundaries, required behavior, non-goals, and verification checklist.
- Kept this pass docs-only to avoid intersecting with the existing dirty task-request modal work in `src/components/tasks/requests/TaskRequestModal.tsx`.

Files changed:
- `docs/PROJECT_STATE.md`
- `docs/00_PROJECT_OS/HANDOFF_CLAUDE_PR2_MEMBER_ACTIVITY.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `git diff --check -- docs/PROJECT_STATE.md docs/00_PROJECT_OS/HANDOFF_CLAUDE_PR2_MEMBER_ACTIVITY.md docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md` passed.

Open gaps:
- <span style="color:#2563eb">NEEDS-CLAUDE</span>: PR2 should implement the pure/data `buildActivityDay` layer only; PR3 owns the widget UI.
- <span style="color:#d97706">NEEDS-DIRECTOR</span>: Supabase Advisor and true type regeneration from PR1 still need a session with `SUPABASE_ACCESS_TOKEN`.

Token/source note:
- Exact token total not visible in this tool. Use the Codex app/session token meter if available.

Signature:
- CODEX:

## 2026-07-22 (MDT) - CLAUDE - Member Activity PR2: pure day builder + read layer

Lane:
- Claude/Fable: pure/data activity aggregation for Member Activity (no UI, no schema, no writes) — the PR2 lane defined in HANDOFF_CLAUDE_PR2_MEMBER_ACTIVITY.md.

Summary:
- Added `src/lib/activity/buildActivityDay.ts` — a pure, sync, injected-`now` day builder that consumes PR1's `PresenceSession` contract (imported TYPE-ONLY so the pure/test path never pulls the Supabase client). A presence session is the active interval `[started_at, ended_at ?? now]`. Intervals are clipped to the requested local day, merged (overlapping AND adjacent) so active time is never double-counted, and unioned with per-event action-bracketing (each same-day event contributes a small interval). Returns a UI-ready `ActivityDayModel`: `scheduledWindow`, colored `segments` (`on`/`late`/`off`), `markers`, `totals`, `activeMinutes`, `firstActiveAt`, `lateArrival`, `minutesLate`. Late arrival = the first in-schedule segment whose start is past a 15-min grace gets a ≤15-min `late` head, the remainder stays `on` (both tunable via input).
- Added `src/lib/activity/queries.ts` — read-only, RLS-scoped helpers PR3 composes: `fetchMemberPresenceSessions` (member/day overlap query), `fetchMemberActivityEvents` (member/day flywheel events → normalized `ActivityEvent[]`), pure mappers `flywheelRowToActivityEvent` + `toScheduledWindows` (approved-only), and a `memberActivityKeys` React-Query key factory. No writes.
- Added `src/lib/activity/buildActivityDay.test.ts` — 20 focused tests (clipping, overlap+adjacent merging, open sessions ending at `now`, idle-separated sessions, day-boundary clipping, grace vs late head, off-schedule, no-schedule, event bracketing, marker sort, totals, out-of-day + after-now event drops). Runs on Node's built-in runner via native TS stripping — no new dependency.
- Tooling: added `"test": "node --test 'src/**/*.test.ts'"` to package.json; excluded `src/**/*.test.ts` from `tsconfig.app.json` (tests use `.ts` import extensions for Node's runtime resolver and Node-runtime patterns, so they run via `npm test` rather than the app typecheck).

Files changed:
- `src/lib/activity/buildActivityDay.ts` (new)
- `src/lib/activity/queries.ts` (new)
- `src/lib/activity/buildActivityDay.test.ts` (new)
- `package.json` (test script)
- `tsconfig.app.json` (exclude test files)
- `docs/PROJECT_STATE.md`, `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

What PR3 can consume:
- `buildActivityDay({ presenceSessions, events, scheduledWindows, dayStart, now, ... })` → `ActivityDayModel`, ready to render the frozen widget spec directly (segments → bar colors, markers → proximity icons/ticks, totals + activeMinutes → summary, scheduledWindow → header "Scheduled …"). Fetch inputs via `queries.ts`; map the member's `expandSchedule` output through `toScheduledWindows`.

Verification:
- `npm run build` clean (tsc -b + vite build; only the pre-existing chunk-size warning).
- `npm test` → 20/20 pass on Node 24's built-in runner.

Non-goals held: no widget UI, no admin surface, no attendance exceptions, no schema/RPC/migration, no clock-button changes, no direct writes, no notification/forum/task-request/calendar UI. Did not touch Codex's presence.ts / schema / RLS.

Open gaps:
- <span style="color:#2563eb">NEEDS-CLAUDE</span>: PR3 builds `MyActivityTodayWidget` on member Overview to the frozen visual spec, consuming this layer.
- <span style="color:#7c3aed">ASSUMPTION</span>: `deliverable` flywheel source maps to the `video` marker type; `checklist` folds into `task`. Revisit if PR3 wants finer categories.

Signature:
- CLAUDE:

## 2026-07-23 MDT - CODEX - Schedule request language branch reconstruction

Lane:
- Codex: cross-agent branch overlap review, source-branch reconstruction, behavior audit, verification, and publishing.

Summary:
- Reviewed Claude's schedule-language handoff against current `origin/main`.
- Found the original `codex/schedule-ux-language-pass` branch was based before PRs #307–#309, so publishing the branch wholesale would have reintroduced unrelated task/admin diffs and shown a migration deletion.
- Reconstructed the change from current `origin/main` using only the isolated schedule-language commit.
- Confirmed the final code diff is limited to the four intended schedule surfaces.
- Confirmed the visible "Request time off" path is informational only: it renders no form, has no submit handler, and calls no schedule mutation.

Files changed:
- `src/components/admin/WorkScheduler.tsx`
- `src/components/dashboard/MyScheduleWidget.tsx`
- `src/components/schedule/ScheduleRequestModal.tsx`
- `src/pages/Calendar.tsx`
- `docs/PROJECT_STATE.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `git diff --name-status origin/main..HEAD` showed only the intended schedule files before checkpoint docs were added.
- `git diff --check origin/main..HEAD` passed.
- `npm run build` passed from the clean worktree.
- Manual source audit confirmed existing weekly and one-time mutation functions are unchanged and the time-off placeholder performs no write.

Open gaps:
- <span style="color:#d97706">NEEDS-DIRECTOR</span>: Time-off submission remains intentionally unavailable until PR4's schema/RLS/RPC contract is reviewed and approved.
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: Verify the three schedule choices and both existing submit paths in the Vercel preview on desktop and phone.
- <span style="color:#7c3aed">ASSUMPTION</span>: "Time off" remains the director-approved worker term for the upcoming data-backed path.

Token/source note:
- Exact token total not visible in this tool.

Signature:
- CODEX:

## 2026-07-24 00:54 MDT - CODEX - PR4A time-off schedule contract

Lane:
- Codex: schedule schema, ownership boundary, RLS, generated-type contract,
  and pure effective-schedule integration. No time-off UI.

Summary:
- Added `team_id` to recurring schedules and one-off blocks, backfilled it
  from each target member, made it required, and installed a trigger that
  derives ownership from `member_id` on every insert or ownership update.
- Replaced the prior globally readable schedule policies and admin-global
  writes with direct, indexed team-scoped RLS. Member request/withdraw
  policies remain self-only, pending-only, and are now team-scoped too.
- Added block `kind`, constrained to `work | time_off`; existing and omitted
  values default to `work`.
- Added shared pure interval helpers and one effective-schedule resolver:
  approved work windows are merged, then approved time off is subtracted.
  Pending/denied time off never changes the effective schedule.
- Updated Member Activity to preserve distinct effective windows. The
  compatibility `scheduledWindow` envelope remains for existing display
  consumers, while new/correct consumers use `scheduledWindows`.

Files changed:
- `supabase/migrations/20260724100000_schedule_time_off_and_team_scope.sql`
- `src/lib/time/intervals.ts`
- `src/lib/schedule/effective.ts`
- `src/lib/schedule/effective.test.ts`
- `src/lib/schedule/expand.ts`
- `src/lib/schedule/mutations.ts`
- `src/lib/activity/buildActivityDay.ts`
- `src/lib/activity/buildActivityDay.test.ts`
- `src/lib/activity/queries.ts`
- `src/types/index.ts`
- `src/types/database.ts`
- `docs/PROJECT_STATE.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Production migration and security verification:
- Applied the canonical migration idempotently to linked Supabase project
  `ncljfjdcyswoeitsooty`.
- Recorded migration version `20260724100000` as
  `schedule_time_off_and_team_scope`.
- Post-apply data: 18 recurring rows, 0 block rows, 0 null `team_id` rows.
- Verified `team_id` is NOT NULL on both tables, `kind` is NOT NULL with
  default `work`, both foreign keys and the `work | time_off` check exist,
  and both ownership triggers are installed.
- Runtime RLS check as authenticated member
  `08a3f059-61ef-4852-a627-5a270c7e8912` returned 18 own-team rows and
  0 cross-team rows.
- Transactional member-request test derived the correct team, defaulted
  `kind=work`, enforced `status=pending`, and was rolled back.
- Supabase hosted Security Advisor: 0 errors.
- Supabase hosted Performance Advisor: 0 errors.

Verification:
- `npm test -- --run`: 26/26 pass.
- `npm run build`: passed; only the pre-existing Vite chunk-size warning.
- TypeScript schema shape was synchronized against the verified live catalog,
  including both new team foreign-key relationships.

Open gaps:
- <span style="color:#2563eb">NEEDS-CLAUDE</span>: PR4B may wire the existing
  Time-off placeholder to `kind='time_off'`; members create pending requests,
  admins may create approved rows for any member in their team.
- <span style="color:#d97706">TOOLING</span>: automated
  `supabase gen types --linked` and CLI `db lint` remain unavailable because
  this machine has linked SQL-query access but no `SUPABASE_ACCESS_TOKEN`.
  Hosted advisors and direct catalog/RLS checks were used instead; do not
  represent the type file as CLI-generated.

Signature:
- CODEX:

## 2026-07-24 (MDT) - CLAUDE - PR4B: Time Off schedule experience

Actor: Claude (Sonnet 5)
Lane: Claude/Fable focused implementation (UI only, per Codex's handoff)
Branch: `claude/pr4b-time-off`, off `origin/main` at `4253ca6` (confirmed contains
both PR #312 and PR #311 before starting, per handoff step 3)

Summary:
- Replaced `ScheduleRequestModal.tsx`'s `TimeOffPlaceholder` with a real
  `TimeOffForm` (start date + end date, same date = one day, optional
  reason) submitting `requestScheduleBlock({ ..., kind: 'time_off' })`.
  Removed the "Soon" badge.
- Added an "Add time off" admin action (`AdminTimeOffForm`) to
  `WorkScheduler.tsx` calling `createBlockAsAdmin({ ..., kind: 'time_off',
  status: 'approved' })` — admin entries auto-approve, member requests stay
  pending through the existing `approveBlock`/`denyBlock` review path.
  Pending-review rows and the approved one-off list both show a distinct
  "Time off" label + date-range (not time-range) display.
- Time off renders with a distinct sky-blue treatment (never the purple
  work-shift styling, never a work wash block) in `MyScheduleWidget.tsx`,
  `ProfileWeeklySchedule.tsx`, and Calendar's Team Schedule tab (a separate
  diagonal-striped full-day band, layered apart from the existing
  avatar-segment work-shift wash).
- No migrations, RLS, RPC, or schema changes — consumed the landed PR4A
  contract (`ScheduleBlockKind`, `requestScheduleBlock`,
  `createBlockAsAdmin`, `approveBlock`/`denyBlock`,
  `resolveEffectiveWorkWindows`) as-is.

Bug found and fixed while implementing (presentation layer only):
- `expandSchedule()` (`src/lib/schedule/expand.ts`) emits one row per
  one-off block, not one row per day it spans. Every surface that buckets
  entries "by day" (`MyScheduleWidget`'s 7-day list, Calendar's Team
  Schedule tab) was keying off `starts_at`'s date only — a 3-day time-off
  request would only have appeared to cover its first day. Fixed by
  bucketing each entry into every local day it overlaps. `expandSchedule()`
  and `resolveEffectiveWorkWindows()` themselves were not modified.

Files changed:
- `src/components/schedule/ScheduleRequestModal.tsx`
- `src/components/admin/WorkScheduler.tsx`
- `src/components/dashboard/MyScheduleWidget.tsx`
- `src/components/members/ProfileWeeklySchedule.tsx`
- `src/pages/Calendar.tsx`
- `src/lib/schedule/expand.ts` (added shared `formatTimeOffDateRange` helper)
- `docs/ux/SCHEDULE_UX_REDESIGN_PLAN.md`, `docs/PROJECT_STATE.md`

Verification:
- `npm test -- --run`: 26/26 pass, unchanged (5 pre-existing cases cover
  time-off interval subtraction in `resolveEffectiveWorkWindows`).
- `npx tsc -b`: clean.
- `npm run build`: clean (pre-existing chunk-size warning only).
- Date-math (full-day span construction, no UTC/off-by-one drift under
  America/Denver) verified with a rolled-back transaction test directly
  against production (`ncljfjdcyswoeitsooty`) via Supabase MCP.
- Modal UI verified in a local dev preview: mode switching, no stale
  "Soon" badge, correct today-based date defaults, multi-day date-range
  selection all behave correctly.

Open gaps:
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: this session's
  local dev preview had no reachable Supabase backend (every request
  resolved to `localhost` and failed — a pre-existing environment
  limitation unrelated to this change, confirmed via network inspection).
  The actual submit → pending row → admin approve/deny round trip and
  dark-mode/mobile screenshots could not be captured live. Recommend a
  short manual pass on the PR's Vercel preview before merge.
- Token note: exact token total not visible in this tool.

Signature:
- CLAUDE:

## 2026-07-26 (MDT) - CLAUDE - PR5: retire Clock In/Out button + "On the Clock" widget

Lane:
- Claude/Fable: global header change (auth-shell adjacent) + admin widget retirement. Touches AuthContext — flagged for extra care given roles-doc guidance on auth-shell changes.

Summary:
- Director: "fully retire the clock in clock out button and put the bar at the top in place of it... for the on the clock widget, we can retire it."
- **Header:** removed the Clock In/Out button (PR #50, `time_clock_entries`-backed) and its state/queries/mutations from `Layout.tsx` entirely. New `src/components/HeaderActivityBar.tsx` takes its place — a passive, glance-only presence indicator (compact mini bar on the same 7a–9p axis as My Activity / Team Activity, live pulse dot when a presence session is open, live-updating every 60s). Clicking it navigates to Overview, where the full My Activity card lives. No click-to-act — presence is heartbeat-driven (`usePresenceHeartbeat`, already mounted separately), not a manual punch anymore.
- **Sign-out regression caught and fixed:** the retired Clock Out modal's "Log Out" path was, per a PR #67 comment, the ONLY sign-out entry point besides the member's own Profile page — and Profile's `handleSignOut` never called `closePresence()`. Rather than leave presence sessions open forever after signing out via Profile, moved `closePresence()` into `AuthContext.signOut()` itself (best-effort, before the local session clears) so EVERY sign-out path gets it automatically, not just whichever caller remembers.
- **`SelfReportModal` ("what went well / to improve") is now unwired** — it was reachable only via Clock Out, which no longer exists. Per the locked 2026-07 decision to "preserve the reflection as an optional end-of-day prompt, decoupled from any punch," did NOT delete the component. Left it in place, unwired — **NEEDS-DIRECTOR** on where it should live now (see Open gaps).
- **Retired `admin_clock_in` ("On the Clock")**: deleted `AdminClockInWidget.tsx` outright (it had `defaultPlacements: []` already — dormant since an earlier cleanup, confirmed via ground-truth grep before deleting) and removed it from the `AdminWidgetId` union + `ADMIN_WIDGET_REGISTRATIONS` + the `adminWidgetComponents` map. Superseded by `admin_team_activity` (PR #321), which covers the same "who's active" question plus schedule context.
- Added a non-urgent backlog item to `docs/00_PROJECT_OS/00_PRIORITY_QUEUE.md` (Active, `ASAP: no`, matching the existing convention): director wants the schedule widgets' purple chip treatment replaced with Checkmark brand colors — not built here, just tracked so it isn't lost.
- `WORKSPACE_LAYOUT_VERSION` 39 → 40 (sanitizes any saved Hub layout that had manually added the now-deleted "On the Clock"). **Three-way collision**: PR #319 and PR #321 each independently bump this same constant to 40 on their own branches off an earlier main. Whichever of these three PRs merges LAST needs a bump to 42 (documented inline at the constant).

Files changed:
- `src/components/HeaderActivityBar.tsx` (new)
- `src/components/Layout.tsx` (clock button + wiring removed; HeaderActivityBar in its place)
- `src/contexts/AuthContext.tsx` (`closePresence()` centralized into `signOut()`)
- `src/components/admin/AdminClockInWidget.tsx` (deleted)
- `src/components/dashboard/widgetRegistry.tsx`, `src/domain/workspaces/types.ts`, `src/domain/workspaces/registry.ts` (admin_clock_in removed; layout version bump)
- `docs/00_PROJECT_OS/00_PRIORITY_QUEUE.md` (schedule-widget-colors backlog item)
- `docs/PROJECT_STATE.md`, `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- `npm run build` clean, `npm test` 26/26 pass.
- Local dev preview (isolated worktree/port): confirmed via direct DOM inspection — header's right-side cluster now reads [theme toggle, HeaderActivityBar (`aria-label="My Activity today"`), profile, messages, notifications]; no "Clock In"/"Clock Out" text anywhere; no render/vite error. Admin `/admin` Hub confirmed no "On the Clock" text, no error. (This session's local dev has no reachable Supabase backend — every module's queries fail uniformly, a pre-existing environment limitation unrelated to this change, already noted in the PR4B checkpoint entry; HeaderActivityBar degrades gracefully to its not-active default state under that condition, which is the correct behavior.)
- `time_clock_entries` table, `clock_in`/`clock_out` RPCs, and the Members → Clock Data historical shift table are UNTOUCHED — real shift history stays intact and readable, per the original PR5 scope ("keep history read-only, do NOT drop").

Open gaps:
- <span style="color:#d97706">NEEDS-DIRECTOR</span>: where should the "what went well / to improve" reflection prompt (`SelfReportModal.tsx`) live now that it has no trigger? Options: fire it optionally from Profile's sign-out action; a small standalone "Reflect on today" affordance somewhere; or retire it too. Not decided here — didn't want to guess through it.
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: visual check on the Vercel preview with a real signed-in session — confirm HeaderActivityBar's mini bar renders with real color segments, and that sign-out via Profile still works end-to-end (closePresence + supabase signOut + redirect).
- Three-way `WORKSPACE_LAYOUT_VERSION` collision with PR #319 / PR #321 — resolve at merge time per the inline note.

Signature:
- CLAUDE:

## 2026-07-28 (MDT) - CLAUDE - Calendar Team Schedule tab redesign

Summary:
- Director: "can we build or commit push the visual calendar rework with the team schedule hours and coordinated colors?" — building the direction already approved across three mockup rounds this session (see `docs/ux/SCHEDULE_UX_REDESIGN_PLAN.md` "Locked decisions").
- **New `src/components/calendar/TeamScheduleGrid.tsx`** replaces the old schedule overlay that lived directly on the shared Bookings hour-grid. Layout: one row per active team member (avatar + name), one column per weekday, each day-cell a mini timeline with the member's real scheduled block(s) positioned/sized by `starts_at`/`ends_at` on a 7a–8p axis — same `pct()` percentage-mapping approach already proven in `HeaderActivityBar`. Time off renders as a muted "Off" label instead of a block.
- **New `src/lib/calendar/teamScheduleColors.ts`** — `resolveScheduleColor()` matches the director's locked picks by first name (Bridget red-orange, Checkmark gold, Christian blue, Matthan gray, Richard green, Tony red), falling back to the existing avatar-extraction system (`teamMemberColors`/`memberColor`, unchanged) for anyone else. This is a deliberate, documented stand-in for the not-yet-built "customizable per-member schedule colors" admin-Settings item — a real per-member setting should replace this hardcoded table when that ships, not grow it by hand.
- **Toggle**: both tab segments now share one solid gold-fill active state (`bg-gold text-[#241d08]`), replacing the old asymmetric pair (a faint shadow for Bookings, a purple tint for Team Schedule) — director: "make the toggle extremely easy to notice."
- **Filter pills**: recolored from the shared purple active-state to each member's own resolved color, so a pill and its grid row read as the same identity.
- **Bookings tab is untouched.** Its Google-Calendar-style hour grid, booking blocks, studio-hours-of-operation overlay, and right-click booking actions are exactly as before, still gated to `activeTab === 'bookings'`.
- **Dead code removed, not left stubbed:** the old schedule-overlay segment-merge + start/end-avatar renderer and the old time-off diagonal-stripe overlay (both now permanently unreachable once the shared hour-grid section was scoped to `activeTab === 'bookings'` — confirmed via `tsc`'s "no overlap" errors on the leftover `activeTab === 'schedule'` checks inside that branch); the empty-cell right-click "Request schedule here" menu + its `cellMenu` state (the header's "+ Request schedule" button remains the entry point — a deliberate scope trim, not an oversight); the `hoveredMemberId` hover-spotlight system (superseded by always-visible per-member color, which was the whole point of this redesign — whether a hover-highlight layer should come back on top is still an open question for the director, not decided here).
- Unused imports/helpers cleaned up as a consequence: `memberColor` import, `memberById`, `ShiftSpan`/`ScheduleSegment`/`buildScheduleSegments`.
- Also fixed a stale doc reference caught mid-session: `docs/PROJECT_STATE.md`'s Snapshot table still named the Supabase project "Checkmark Intern Manager" — it was renamed director-side to "CM- Audio Workspace" (same project ref `ncljfjdcyswoeitsooty`); corrected.

Files changed:
- `src/components/calendar/TeamScheduleGrid.tsx` (new)
- `src/lib/calendar/teamScheduleColors.ts` (new)
- `src/pages/Calendar.tsx` (toggle + pill restyle; old schedule overlay/time-off overlay/cellMenu/hoveredMemberId removed; TeamScheduleGrid wired in)
- `docs/PROJECT_STATE.md` (new "Currently active" row + Supabase project name fix)
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md` (this entry)

Verification:
- `npm run build` clean (`tsc -b && vite build`), `npm test` 26/26 pass.
- Local dev preview (isolated worktree/port): confirmed via screenshot in both light and dark mode — gold-filled toggle on whichever tab is active, member-rows grid renders with distinct per-member ring colors on avatars, filter pills recolored. This session's local dev has no reachable Supabase backend (same pre-existing environment limitation noted on the PR4B/PR5 entries above — every `/rest/v1/...` call resolves to `localhost` and fails), so no real schedule blocks were visible to confirm the hour-positioning math against live data.
- **Not verified yet, needs the Vercel preview:** real filled timeline blocks against actual `team_schedule_blocks`/`team_schedule_recurring` rows for the real 6-person team, confirming the locked colors land on the right people and block width/position matches real hours.

Open gaps:
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: Vercel preview pass with real schedule data — the one thing local dev couldn't confirm.
- Not built from the same director brief (still open in the priority queue): the schedule-edit modal's "show your current schedule while editing" visual breakdown, and the hour-accuracy investigation (whether any perceived mismatch was a real bug or an artifact of the old segment-merge rendering, which no longer exists).
- <span style="color:#d97706">NEEDS-DIRECTOR</span>: whether the retired hover-highlight interaction (dim everyone, light up on hover) should be layered back on top of the new always-visible colors, or stays retired — flagged, not decided.

Signature:
- CLAUDE:

## 2026-07-28 (MDT) - CLAUDE - Schedule redesign follow-ups (modal + purple sweep completion)

Summary:
- Director gave standing authorization to proceed through the remaining Calendar/schedule
  priority-queue items without asking permission on each one ("go with this next, as many
  things as possible that you can do without asking approval, do").
- **Schedule-edit modal current-schedule view**: `ScheduleRequestModal.tsx` now fetches and
  shows a "Your current schedule" 7-day pill strip above the mode picker, and
  `RecurringForm` seeds from the member's real approved recurring schedule
  (`fetchMemberRecurring()`, new in `mutations.ts`) instead of a hardcoded Tue–Sat 10–6
  template — closes the "I couldnt tell what I was updating" complaint directly.
- **Hour-accuracy investigation**: resolved by construction, no code change needed — PR
  #328's grid already positions blocks from real `starts_at`/`ends_at` via the same
  percentage-mapping proven in `HeaderActivityBar`.
- **Hover-highlight NEEDS-DIRECTOR**: decided to stay retired (my call, under the standing
  authorization above) — bringing back dim-until-hover would partially undo the redesign's
  own stated goal (identity readable without hovering).
- **Purple cleanup finished**: swept the codebase for remaining purple schedule chips beyond
  the two files originally named, found two more (`WorkScheduler.tsx`,
  `ProfileWeeklySchedule.tsx`), did all four in one pass. Multi-member surfaces get
  per-member `resolveScheduleColor`; single-person surfaces get flat gold.

Files changed:
- `src/components/schedule/ScheduleRequestModal.tsx`, `src/lib/schedule/mutations.ts`
- `src/components/dashboard/MyScheduleWidget.tsx`, `src/components/admin/WorkScheduler.tsx`,
  `src/components/admin/AdminEmployeeScheduleWidget.tsx`,
  `src/components/members/ProfileWeeklySchedule.tsx`
- `docs/ux/SCHEDULE_UX_REDESIGN_PLAN.md`, `docs/00_PROJECT_OS/00_PRIORITY_QUEUE.md` (moved
  both schedule-redesign priority items to Done), `docs/PROJECT_STATE.md`

Verification:
- `npm run build` clean, `npm test` 26/26 pass.
- Local dev preview: confirmed the modal's current-schedule strip renders correctly
  (loading state, then either populated gold pills or the empty-state message) and that
  `RecurringForm` correctly waits for the fetch to settle before mounting (no stale
  default-template flash). Real populated data (a member with an actual approved schedule)
  couldn't be exercised locally — no reachable Supabase backend in this environment, same
  known limitation as every other session this week — verified the strip's visual treatment
  instead via a synthetic DOM injection reproducing the exact classes of the compiled build.
  `AdminEmployeeScheduleWidget.tsx`'s per-member chip recolor could not be visually
  confirmed with real data for the same reason; verified by code review against the
  already-proven `resolveScheduleColor` pattern from PR #328.

Open gaps:
- <span style="color:#2563eb">NEEDS-WORKER-TEST</span>: Vercel preview pass with real
  schedule data for both the modal's current-schedule strip and the Hub widget's per-member
  chips.
- Left deliberately out of scope: whether resubmitting a weekly schedule should replace the
  member's existing approved rows in place, versus the current behavior (a fresh pending
  request alongside them). The modal's copy is honest about this now rather than implying
  in-place replacement; flagged in `SCHEDULE_UX_REDESIGN_PLAN.md` as a possible future item,
  not decided or built here.

Signature:
- CLAUDE:


## 2026-09-29 12:55 MDT - CODEX - Project spaces direction and interaction concept

Lane:
- Codex: local project-code inspection, product/data architecture draft, responsive interaction concept.

Summary:
- Captured the director's installed computer/phone-first direction for Studio Glow-Up: nested spaces, tasks, notes, measurements, room images, and prompt-based starters.
- Linked the focused draft from Phase 3 of the existing app roadmap; auth/shell release prerequisites remain in place.
- Built an in-conversation sample concept with nested navigation, task-to-space promotion, focus/completion, task and idea capture, measurement editing, image preview, and a clearly labeled starter preset.

Files changed:
- `docs/ux/PROJECT_SPACES_PLAN.md` (new DRAFT)
- `docs/pwa/APP_BUILD_ROADMAP.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`
- Conversation visual: `/Users/bridges/.codex/visualizations/2026/09/29/01a0ee75-9227-7ec0-9991-87300829ea9e/studio-project-space.html`

Verification:
- Local browser walkthrough: Cleaning → Closet, task-to-space promotion, Focus completion and next step, quick task creation, starter preview, and measurement retained across navigation.
- Visual inspection at desktop and 390px/320px phone viewport widths; root scroll width matched client width at both phone sizes.
- JavaScript syntax check passed. Browser reported no error/warning logs at final inspection.
- Found and fixed preview sandbox form submission handling before delivery.
- `git diff --check` passed. No app runtime changes; no application build or production checks performed.

Open gaps:
- This is sample content held in memory, not saved project data. Actual AI is not connected; starter layout is explicitly a preset.
- Private uploads, backend schema/RLS, real persistence, concurrent editing, installed-device behavior, and production rollout remain unimplemented.
- Image picker and light theme have not received a browser walkthrough in this pass.
- NEEDS-WORKER-TEST: director/employee validation of navigation and task-to-space behavior.
- NEEDS-DIRECTOR before live AI integration: provider/account, budget cap, and acceptable project-data handling.
- Existing unrelated priority-queue, Supabase temp, and public-site handoff changes were preserved.

Token/source note:
- Exact token total not visible. Inputs: director request/screenshot, Project OS, existing Projects source/query layer, and W3C dragging-movements guidance linked in the draft.

Signature:
- CODEX:


## 2026-09-29 13:20 MDT - CODEX - Furniture dimensions and shopping mockup refinement

Lane:
- Codex: scoped interaction design and visual verification; no app runtime or backend changes.

Summary:
- Matched the current Soft Gold palette from workspace.css, Inter/serif typography, and compact shared desktop button sizing with larger phone touch targets.
- Built three arrangements in one interactive conversation mockup: measurements beside Shopping, inside Shopping, and linked directly beneath shopping items on phone.
- Added quick furniture entry with Add/Return, reopening entries for details, editable notes and units, shopping-item creation, and links to shared measurements.
- Captured the director's refinements in the existing project-spaces draft.

Files changed:
- `docs/ux/PROJECT_SPACES_PLAN.md`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`
- Conversation visual: `/Users/bridges/.codex/visualizations/2026/09/29/01a0ee75-9227-7ec0-9991-87300829ea9e/shopping-and-measurements.html`

Verification:
- JavaScript syntax check passed.
- Browser: Return added a named furniture entry with dimensions; entry reopened; room/notes saved in memory and survived placement changes.
- Browser: inches-to-cm converted 30 x 14 x 20 to 76.2 x 35.56 x 50.8; linked shopping reference updated after Save.
- Browser: shopping item added, measurement linked, bought state updated; Add inside placement worked.
- Visual inspection at desktop, 1024px, 390px, and 320px; 320px root width/scroll width both 288px inside the preview frame.
- Native drag gesture did not change placement in the automated in-app browser. Click/tap placement is verified; native drag remains unverified.

Open gaps:
- All entries are explicit sample data held in memory; reload resets them. No production persistence, app release, or Supabase changes.
- NEEDS-WORKER-TEST: review with the director before promoting any arrangement to a production design standard.
- Existing unrelated changes preserved.

Token/source note:
- Exact token total not visible. Sources: director's refinement, workspace.css, index.css, shared Button, and existing project-spaces draft.

Signature:
- CODEX:


## 2026-09-29 13:32 MDT - CODEX - Full Studio Glow-Up project-page concept

Lane:
- Codex: visual concept integration, no production application changes.

Summary:
- Integrated the reviewed Shopping/dimensions interactions into a complete Soft Gold project page: workspace sidebar, project heading/team/progress, project views, shortcuts, Cleaning subspaces, tasks, room plans, and ideas.
- Preserved the existing conversation mockups and created a separate full-page version.

Files changed:
- Conversation visual: `/Users/bridges/.codex/visualizations/2026/09/29/01a0ee75-9227-7ec0-9991-87300829ea9e/studio-glow-up-project.html`
- `docs/00_PROJECT_OS/CHECKPOINT_LEDGER.md`

Verification:
- JavaScript syntax check passed.
- Browser walkthrough verified Add to project → furniture → Return creates an entry; room-reference view; Closet task completion updates project progress; At the store and All dimensions shortcuts.
- Visual checks at desktop 1024px and phone 390px; root width equaled scroll width at 390px and 320px. No browser errors/warnings in inspected logs.
- All data is sample/in-memory. No backend, persistence, upload, or installed-device validation claimed. File-picker upload preview was not exercised.

Open gaps:
- NEEDS-WORKER-TEST: director review of the full project composition. Native drag remains unverified as recorded in the prior concept checkpoint.

Token/source note:
- Exact token total not visible. Reused the approved-direction Soft Gold prototype and previously inspected app styling.

Signature:
- CODEX:


## 2026-09-29 14:18 MDT - CODEX - Project mockup readability refinement

Summary:
- Simplified project labels, removed duplicate navigation/captions, and preserved Soft Gold styling.
- Left-aligned text and reflowed narrow task actions; measurement units appear once with explicit Width, Depth, and Height labels.

Verification:
- JavaScript syntax passed. Desktop 1024px and phone 320px inspected; no horizontal overflow in the checked controls.
- Return added a measurement with details deferred. Phone shopping references remained readable. No browser errors in inspected logs.

Scope:
- Updated conversation visual `studio-glow-up-project.html` only, plus this ledger. Sample data remains in memory; no production changes.
- Native drag remains unverified.

Signature:
- CODEX:


## 2026-10-14 - CODEX - Modular Project tools beta

Lane: scoped implementation, database contract, accessibility and release verification.

Summary:
- Implemented the real Projects workspace with a searchable Tool bank and five typed tools: Measurements, Shopping list, Task list, Notes, Sketchpad.
- Reused existing task mutations/permissions and widget chrome. Added drag/tap insertion, pointer/keyboard reorder, move controls, wide cards, explicit saving, conflict/error recovery and account-scoped in-memory drafts.
- Added the additive project_toolboards migration, read/write permissions, bounded JSON validation, optimistic concurrency, and mirrored database types. Existing project records/tasks are unchanged.

Verification:
- 43 Node tests, TypeScript/build and release-marker check passed; existing Vite bundle warning remains.
- Isolated PostgreSQL tests cover validation, references, revisions, RLS/roles, inactive/unknown users and cascading cleanup.
- Browser verified bank drag, keyboard reorder, move buttons, measurements/links, saving/error recovery, mouse drawing/undo and narrow light/dark layouts. iPad pencil validation remains open.
- Read-only production schema audit confirmed dependencies and no existing toolboards table. No migration applied and no live data edited.

Files: src/components/projects/, src/domain/projectTools/, src/lib/queries/projectTools.ts, src/pages/Projects.tsx, database types, development-only sample fixtures/adapter, SQL migration/test runner, Project Spaces plan and app roadmap.

Open: migration approval under .cursor/skills/supabase-migrate/SKILL.md; deployment and authorized-device smoke test. Nested spaces/images/AI remain later slices. Existing unrelated priority queue, website handoff and CLI temp changes preserved.

Token note: exact token total not visible.
Signature: CODEX:

## 2026-10-24 MDT - CODEX - Projects beta database rollout

Director explicitly approved the prepared database update. Applied only `20261014120000_project_toolboards.sql` to linked CM-Audio Workspace (`ncljfjdcyswoeitsooty`) with `supabase db query --linked --file`; recorded it with `supabase migration repair 20261014120000 --status applied --linked`.

Live verification: RLS enabled; authenticated SELECT and save RPC allowed; direct INSERT and anonymous read/save denied. Exercised an authenticated project-owner save, readback, and stale-revision rejection inside a rolled-back transaction. Verified zero toolboards afterward, so test content did not persist.

PR #346 remains draft. Code CI passed; the existing Vercel preview deployment failed. CLI reports an invalid saved token; Chrome GitHub sign-in reached Vercel authenticator verification. User asked to finish sign-in before deployment diagnosis can continue. No production frontend release claimed. Existing unrelated priority queue, CLI temp file and public-site handoff changes preserved.

Files: Project Spaces plan, Project State, checkpoint ledger. No application code changed in this checkpoint. Token note: exact token total not visible.
Signature: CODEX:


## 2026-11-25 - CODEX - Priority 1 app functionality

Director made the task/project app for Bridget and Gavin Priority 1 across computer, phone, iPad and tablets. Recorded precedence in the queue and master app roadmap. Built on merged #346/#347 and verified current main production deployment green.

Implemented: Projects-first install manifest and shortcuts, install guide, phone bottom navigation/safe areas, safe sign-in return paths, public-only reconnect worker, focus/reconnect refresh, sheet save controls, readable mobile fields/modals, shopping names and linked clearance notes, note/sketch titles, and theme-colored app chrome. No new migration or live project edits.

Verification: 66 tests passed; production TypeScript/Vite build and release-marker check passed (existing bundle-size warning). Browser checks covered 320/390px phones and 820px tablet, synthetic measurement/shopping save confirmation, linked dimensions/notes, mouse drawing and Tasks navigation. Sample data resets on reload. Physical device/Pencil, two-account workflow and native-store packaging remain open. Nested spaces and prompt starters are still planned.

Release: preparing codex/app-priority-one through normal PR checks; deployment status must be recorded after release. Unrelated priority queue public-site entry, CLI temp change and website handoff preserved.
Signature: CODEX:


## 2026-12-10 — CODEX — Approved desktop workbench release preparation

- Implemented the approved desktop draft in the real project gallery and application shell; real Projects/My tasks/Calendar/Forum/Messages routes retain their existing data and permissions.
- Added responsive project tools, top navigation, paste-to-recipient quick send, and standalone-only hiding of the install button.
- Selected top-down background proposal B. The director requested brighter project boxes while keeping the darker wood unchanged.
- Validation: TypeScript, production build, release-bundle guard, and 95 automated tests pass. Browser checks cover expanded/collapsed project controls, filters, the dedicated Messages route, paste-to-recipient selection, and draft preservation on navigation. No real coworker message was sent during QA.
- Publication is pending merge/deployment verification; do not treat this checkpoint as proof of live deployment. Preview deployments retain the existing separate-backend guard.


## 2026-12-10 — CODEX — Project workbench expansion

- Preserved the approved wood background, transparent Projects sidebar, and soft blue controls inside project details. The selected card expands into a translucent detail surface with nested items, Close project, and a sidebar project switcher.
- Shared card/surface transition names animate navigation; OS and explicit saved reduced-motion settings bypass animation. Existing project data operations and unsaved-change guards remain in place.
- Sidebar collapse preference survives gallery/detail navigation. Compact windows use the project switcher drawer; phone layout stays intact.
- Validation: 95 tests, TypeScript, production build, and release-bundle guard pass. Browser checks covered 1366px desktop, 980px switching drawer, 390px phone, nested detail selection, switching, closing, and collapse persistence. No production data was modified during QA.
- Publication pending PR checks and production deployment verification. Existing preview-backend isolation guard remains unchanged.


## 2026-12-10 — CODEX — Narrow desktop fix and task-list drafts

- Diagnosed the apparently old in-app view: the under-760px breakpoint selected the phone skin. Mouse/trackpad windows now retain the wood workbench and wrap the top navigation and quick-send controls.
- Added two development-only interactive task-list proposals at /project-list-draft: A, a notepad module; B, a list directly on the page. Both allow immediate checking, editing, adding, and filtering of synthetic tasks, with inline notes and shopping. No production task renderer or project data was changed. Awaiting director selection.
- Validation: 95 tests, TypeScript, production build, and release guard passed; draft markers absent from production assets. Browser verified gallery/detail workbench at 660px without horizontal overflow and checked draft checkbox/add/filter/A-B interactions.
- Release of the narrow-window correction pending deployment verification.


## 2026-12-10 — CODEX — Direct project lists, movable sections, automatic updates

- Implemented approved draft B: full task titles and immediate completion controls directly on the page, plus one-click inline task-name editing through existing mutations. Notes, shopping, measurements, sketches, and inspiration are visible inline.
- Added pointer/keyboard section dragging and up/down controls. Optional sectionOrder metadata saves through the existing project toolboard RPC with revision conflict protection; legacy boards and existing tool content are preserved. Save workspace persists layout/notes; task completions retain their independent save behavior.
- Per director follow-up, updates are automatic across builds. Public build metadata is uncached, checked each minute and on focus/reconnect. Reload waits for 30 seconds idle, no unfinished/focused inputs, no retained project draft, and no pending mutation. Detailed announcements remain optional. Pre-updater installations need one ordinary reopen/refresh, never a reinstall.
- Validation: 102 tests passed, including legacy/serialized section order, invalid metadata, silent/announced build detection, and automatic-update safety gates. Browser verified pointer and keyboard dragging, up/down moves, save/revisit persistence, direct task edit, 660px layout, and Later. A two-production-build local test held build A while unfinished form text existed, then automatically reloaded build B after the field was cleared and idle elapsed. No production task data changed during QA.
- Release pending normal PR and production checks. Preview backend isolation remains unchanged.

- Director added a brighter-gray page request before release. Updated the page fills while preserving the wood, and included it in the release announcement.

## 2026-12-29 12:17 MST - CODEX - Employee task request usability

- Reviewed the Checkmark Workspace project conversations and compared the task-first plan with `main` at `b4537fd`.
- Updated `TaskRequestModal.tsx`, `FloatingDetailModal.tsx`, `useFocusTrap.ts`, `TaskActions.css`, and `TaskShortcuts.tsx`. The request form focuses the title, shows one flame toggle, and retains drafts the server could not confirm. Floating dialogs stay above task row actions.
- Updated `docs/ux/TASKS_PAGE_REDESIGN_PLAN.md` with the employee flow and acceptance checks. The broader usability plan follows the existing Tasks and Projects priority.
- Verification covered 157 automated tests, the production build, and the release-bundle guard. Local synthetic browser checks covered Chromium at 320px and 1440px and WebKit at 390px and 820px in light and dark modes, including draft focus, the request payload, partial failure, and retry. No production request was submitted during verification.
- NEEDS-WORKER-TEST: Check a signed-in member and admin, physical-device keyboard behavior, and the installed app. Compare the admin dialog with open PR #301 before implementing its redesign. The employee update is on local branch `codex/employee-task-request-usability`.

CODEX:

## 2026-12-29 15:30 MST - CODEX - Today and workspace usability release

- The owner requested implementation and publication of the workspace assessment. The default signed-in entry now opens Today in My Tasks. The Projects start preference is per account on this device. Existing installed launch URLs work with either choice, and direct links remain available.
- Today reads current assignments, private reminders, requests, shifts and studio bookings. It prioritizes due work, labels overdue items, offers Do first and Undo, and keeps pending, scheduled and restricted work separate. The admin review link uses the waiting request count.
- Made filters visible, connected request drafts, used a shared assignment form in Assign and Hub, and adapted the recipient and studio choices from the design reviewed in #301. Project checklists open ahead of layout settings. Also updated the messaging audience, schedule search, phone bookings and upload feedback.
- Verification covered 161 automated tests, a production build and the release bundle check. Local Chrome and WebKit runs covered member and admin screens, including widths of 320, 390, 820 and 1280 pixels. Simulated saves covered completion and undo, private reminders, partial submissions, member and studio assignments and media retry. The tests used isolated sample data. No schema, role or credential changes.
- NEEDS-WORKER-TEST: Run the first-day prompts with new staff and leads on installed devices. Verify invitation handling, assistive technology, keyboard and safe areas, reconnect, and both sides of a real assignment using dedicated test accounts. Web deployment uses the existing GitHub and Vercel checks.
- Addressed both review findings on PR #392 before publish. Confirmed Review requests opens from another admin pane and Widget View. Checked booking sync status, the Calendar link, a simulated sync error, session URLs and offline draft recovery. All 161 tests and the release bundle guard passed again.
