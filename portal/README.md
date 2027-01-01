# Checkmark client portal

The signed-in Clients page at `/clients` opens the studio walkthrough until a valid staff origin is set. The Client and Engineer views in this mode share sample records in memory only. Leaving the page or reloading clears them. Neither role sends email, links real projects, or calls the studio service. The audio tools work locally. Open live directory leads back to the existing Workspace booking directory. With a configured origin the route renders only the authenticated staff inbox. A failed login never selects demo mode. The client site has a separate build, origin, authentication issuer and session cookie. The existing booking directory at `/sessions#clients` remains the source for studio contacts. Portal records reference an explicit client UUID. Legacy bookings with only a name stay unlinked until an administrator checks them. No existing data is copied into the portal during migration.

## Local verification

Run from the repository root with Node 22+ and FFmpeg with libmp3lame on PATH.

```sh
npm ci
npm test
npm run test:clients
npm run build:clients
npx wrangler@4 deploy --config portal/wrangler.toml --dry-run
```

The tests create disposable PGlite databases. The integration suite runs the Worker, replaces every outbound provider in memory, and uses a synthetic silent WAV. Its failure cases deliberately log a storage 503 and a quarantine. The real antivirus signature database is a separate staging check.

For a local client walkthrough, run `node portal/integration.mjs --serve` and `npm run dev:clients -- --host 127.0.0.1` in separate terminals. Visit `http://127.0.0.1:5271/`, sign in as `sarah@example.test` and enter `123456`. Use synthetic data only. Stopping the test server discards all records and files. The test gateway binds only to loopback. It has no real authentication, mail, antivirus or Dropbox connection. Never expose it through a tunnel. Worker assets are built solely from portal/web. Workspace hosted samples disable the staff gateway.

## Staging and release

1. Use a staging copy of the Workspace schema with synthetic data and isolated calendar credentials. Review the existing Google Calendar trigger destination before enabling it in staging. Apply `20261222100000_client_portal.sql` after the existing migrations. Keep the private schema outside PostgREST's exposed schemas. Verify that `anon` and `authenticated` cannot execute `public.portal_api`. Its caller identity parameters must only be supplied by the trusted gateway. The client portal never receives a Workspace JWT.
2. Create a separate Supabase Auth project. Enable email OTP and custom SMTP with a verified studio sender. Put the one-time token in both confirmation and magic-link templates using `{{ .Token }}`. Set expiration to 10 minutes. The gateway checks the invitation and browser challenge before creating an opaque, revocable 14-day host-only session. Initial invitations last seven days. A changed contact email, archival, reinvitation or revocation invalidates existing portal sessions. Prevent logging codes, emails, bearer headers, cookies or full URLs with file tickets.
3. Register a dedicated Dropbox **App Folder** OAuth application. Use offline access and only files.metadata.read, files.content.read and files.content.write. Verify the existing staff Media token cannot read this folder. If the legacy app has full Dropbox access, isolate the portal on a different studio-owned account or restrict the old integration before connecting. Keep the app folder private. Never distribute its access or refresh token. Files are indexed by immutable IDs and pinned revisions, with human-readable names and version history in Postgres. Changes made directly inside Dropbox do not publish files.
4. Bind the Worker to the HTTPS client hostname as a custom domain, set the exact origins below without a trailing slash and keep the Worker disabled until staging is ready. Configure verified Resend sending. Store secrets in the platform secret manager. The example Wrangler config defaults to off. Set deployment-specific variables via a private config or Wrangler variables, run the asset build and validate the bundle before enabling. Keep the rate limiter binding and scheduled trigger.
5. Run the private processor on a scheduled host. Build with `docker build -t checkmark-client-processor portal`. The image runs unprivileged. Mount an updated ClamAV signature database read-only at `/var/lib/clamav`. Provide bounded writable temporary storage, memory and CPU limits, a read-only root filesystem and outbound access only to the necessary provider endpoints. Schedule a run every minute. Jobs use 90-minute leases. The command drains the queue then exits. Provision a monitored process for updating signatures separately. Files remain unavailable until the scan and format checks pass.
6. Set the Workspace production build variable only after validating the Worker. Install the new staff build. Open Booking & Clients, check the exact email, then open Clients, choose the record, select active engineers and save. Invite only approved pilot participants. Each email can have one active contact binding. Staff can explicitly link an internal project to a song for task creation. This does not grant the client access to Workspace Projects.
7. Confirm staff access with the real admin and engineer roles in staging. Test two artists, dropped transfers, playback seeking, download bytes, an intentionally missing file, retries, sign-out, blocked attachments, invitation expiration, changing assignments and a concurrent booking conflict. Check iOS Safari and Android Chrome on real devices. Verify the session appears once in the studio calendar, syncs once to Google and contains no portal message or private note. Check email delivery and spam placement. Pilot with Gavin and a second engineer before enabling more users.

| Setting | Placement | Meaning |
|---|---|---|
| VITE_CLIENT_PORTAL_ORIGIN | Staff build only | Public HTTPS origin, absent to use the studio demo |
| PORTAL_ORIGIN, WORKSPACE_ORIGIN | Worker | Exact HTTPS origins for client and staff respectively |
| AUTH_URL, AUTH_KEY | Worker | Separate client authentication URL and publishable key |
| WORKSPACE_ANON | Worker | Studio publishable key to validate staff access tokens |
| WORKSPACE_URL, WORKSPACE_KEY | Worker and processor | Studio Supabase URL and server-only service role JWT for the restricted RPC |
| BOX_KEY, BOX_SECRET, BOX_REFRESH | Worker and processor | Dedicated App Folder app key, secret and refresh token |
| MAIL_FROM, MAIL_KEY | Worker | Verified sender and Resend sending credential |
| MAX_FILE_BYTES | Worker | Transfer limit, defaults to 2,047 MiB. Maximum 10 GiB with a compatible scanner |
| LARGE_FILE_SCANNER | Processor only | Optional absolute path of a trusted scanner wrapper for larger files |
| ENABLED | Worker and processor | Exact string `true` to enable each service |

Keep the client build free of environment credentials. Sign-in uses same-origin HTTP. Only the exact studio origin may send staff requests, which must also carry a verified Workspace bearer token. Do not place any server key in a VITE variable.

## Operations and recovery

- Booking defaults are 9 am through 10 pm Mountain time, Studios A and B, in 30-minute increments up to eight hours, within the next year. Confirm opening hours and lead times with the studio before activating. A request does not reserve a slot. Confirmation rechecks both resources. Existing calendar overrides remain available for unrelated bookings. Clients can withdraw a request and ask for changes to an existing session. The current booking remains in force until approval.
- Incoming files appear in each client's inbox count. The studio reviews and explicitly publishes checked drafts. Original files remain separate from MP3 listening copies. Listen-only discourages redistribution but cannot prevent recording. Withdrawal blocks new requests. It cannot erase downloaded copies or recall bytes already streamed. Keep the client informed of the actual retention policy.
- Transfers use 8 MiB chunks. Resume in the same browser by reselecting the same project and unchanged file. A lost Dropbox commit is reconciled against its unique path. Expired provider sessions can restart at zero. The transfer allowance is separate from antivirus limits. The bundled scanner blocks encrypted archives and suspicious files. Its per-file ceiling is 2,047 MiB and its expanded scan limit is 4,000 MiB. Split larger archives into independently scannable parts. To enable larger transfers, mount an approved local large-file scanner wrapper and test it against clean, compromised, encrypted, oversized and malformed files before raising MAX_FILE_BYTES. It receives one file path and must exit zero and print only CLEAN after a complete inspection. Missing tools, partial checks and failures must quarantine the file. Never bypass quarantine to meet a delivery deadline.
- Monitor 401/403/409/5xx rates, storage capacity, mail retries, blocked files, unfinished transfers and expired job leases. Alert if jobs remain pending for 10 minutes or a processor stops. Mail retries every five minutes with provider idempotency keys. After five failed attempts the client profile offers retry. Resolve the underlying issue first. Deactivated staff immediately lose file access at the next authorization check. Reassign their clients before disabling their accounts.
- Back up the private schema and its related Workspace rows together and independently copy originals and listening derivatives to an encrypted studio-controlled backup. Record file IDs, provider revisions, sizes and content hashes in the protected backup manifest. Before promising long-term retention, restore to an isolated instance, verify hashes and update restored file references to the new revisions where necessary. Invalidate restored logins, challenges and tickets and suppress stale email jobs. Verify two clients' visibility and downloads before reopening. Never use production credentials in a restore drill.
- For rollback disable the Worker and processor and remove the staff flag. Preserve stored files, accounts and confirmed sessions. The additive migration retains the contact revocation and slot protection triggers. Do not drop the private schema to disable access. Review storage, transfer, worker, mail and backup costs against the pilot before expanding.

## Client and engineer hub

- A session request holds no time. A proposed time returns to the request queue when the client agrees. Only the requested, active, assigned engineer can approve a booking, change or cancellation. The database repeats the conflict checks under lock before writing to the calendar.
- Admins and owners issue prepaid time under Credits. They can record USD paid, including discounted and complimentary blocks. Assigned engineers and admins apply time manually after work. Booking and approval never change credit. The append-only ledger stores signed minutes, optional cents, a reason, actor and timestamp. Correct mistakes by recording an offsetting entry. Only the reason, time and date appear in the client's history. At zero the client panel disappears. No payment is processed.
- Edit song info reads MP3, WAV, M4A, FLAC, AIFF, OGG and AAC. Clients can use a local file or a downloadable track. They can rename it, change tags, use a studio cover or select a JPG or PNG up to 15 MiB. The tool verifies the edited copy before download. Playback support for artwork varies by player, especially WAV. The original stays unchanged.
- Convert audio supports MP3, WAV, FLAC, M4A (AAC or Apple Lossless), AIFF, raw AAC, OGG Vorbis, Opus and WMA. It exports a new file with one audio stream. WMA and Opus exports omit artwork. These two tools process audio up to 128 MiB locally in a modern browser. They require WebAssembly, and conversion requires workers and DecompressionStream. The memory limit is separate from the transfer limit. Neither tool can access listen-only originals.
- The client build prepares an isolated FFmpeg worker with a same-origin compressed core. Keep the codec folder, worker, WebAssembly assets and notices in the client deployment. Check a tagged download with an independent player before activating a studio. Verify cover bytes, track properties, approval after a new time suggestion and a prepaid balance reaching zero on each supported device.
- The studio skin uses Checkmark's logo and oak desk background with a generated room photograph and four original generated cover options.

## Studio update

[Mobile editor](../docs/pages/client-portal/edit-song.png) · [Client home](../docs/pages/client-portal/studio-home.png)

## Initial pilot screenshots

[Client home on desktop](../docs/pages/client-portal/desktop.png) · [Client home on mobile](../docs/pages/client-portal/mobile.png) · [Music delivery](../docs/pages/client-portal/delivery.png) · [Workspace client profile](../docs/pages/client-portal/workspace.png)

The walkthrough used Chromium at 1366 × 840 and 375 × 840 with synthetic records. Staff authentication and external providers were simulated.
