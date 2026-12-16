import { isSampleMode } from '../preview/sampleMode'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'http://localhost'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'dev-placeholder'

if (!__SAMPLE_BUILD__ && !import.meta.env.DEV && (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY)) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env and fill in values.'
  )
}

/**
 * Explicit client options tuned for production stability.
 *
 *   - persistSession + autoRefreshToken keep users signed in across
 *     refreshes without requiring them to re-authenticate.
 *   - detectSessionInUrl is critical for password recovery — it's how
 *     supabase-js picks up the recovery token from the email-link URL.
 *   - flowType defaults to 'implicit' (NOT PKCE). We tried PKCE
 *     earlier; it encodes recovery tokens as `?code=…` query params
 *     rather than `#type=recovery&access_token=…` hash fragments,
 *     which broke our inline detection script in src/index.html.
 *     Implicit flow keeps the hash-based URL that matches every
 *     other part of our recovery plumbing.
 *   - lock replaced with a no-op to eliminate the "Lock 'lock:sb-…-
 *     auth-token' was released because another request stole it" error
 *     at the source. For a focused single-user admin dashboard, the
 *     lock's guarantees buy very little vs the blocking errors it can
 *     produce. supabase-js tolerates parallel refreshes idempotently.
 */
const samplePreview = (import.meta.env.DEV || __SAMPLE_BUILD__) && isSampleMode()
export const supabase = createClient(samplePreview ? window.location.origin : supabaseUrl, samplePreview ? 'sample-preview' : supabaseAnonKey, {
  ...((import.meta.env.DEV || __SAMPLE_BUILD__) && samplePreview ? { global: { fetch: (async (...args: Parameters<typeof fetch>) => {
    const { sampleFetch } = await import('../preview/sampleFetch')
    return sampleFetch(...args)
  }) as typeof fetch } } : {}),
  auth: {
    persistSession: !samplePreview,
    autoRefreshToken: !samplePreview,
    detectSessionInUrl: !samplePreview,
    // Explicit: implicit flow keeps recovery tokens as `#type=recovery&access_token=…`
    // hash fragments, which our index.html script catches before any JS loads.
    // PKCE encodes them as `?code=…` query params, which breaks that detection.
    flowType: 'implicit',
    lock: (_name, _acquireTimeout, fn) => fn(),
  },
})

/**
 * Run an async supabase operation with silent retries on transient,
 * known-recoverable errors (auth token lock contention, network
 * glitches). Errors that persist after all retries propagate.
 *
 * Use this around supabase reads that are worth retrying; avoid it on
 * write/mutation paths where a retry could duplicate a change.
 *
 * Example:
 *   const rows = await withSupabaseRetry(async () => {
 *     const { data, error } = await supabase.from('team_members').select('*')
 *     if (error) throw error
 *     return data ?? []
 *   })
 */
export async function withSupabaseRetry<T>(
  fn: () => Promise<T>,
  {
    maxAttempts = 3,
    initialDelayMs = 200,
  }: { maxAttempts?: number; initialDelayMs?: number } = {},
): Promise<T> {
  let lastErr: unknown
  let delay = initialDelayMs
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (err) {
      lastErr = err
      if (!isTransientSupabaseError(err) || attempt === maxAttempts) throw err
      await new Promise((r) => setTimeout(r, delay))
      delay *= 2 // exponential backoff
    }
  }
  throw lastErr
}

/**
 * Classify a supabase/fetch error as "safe to retry silently."
 *
 * Matches:
 *   - Auth token lock contention (`Lock "lock:sb-…" was released…`)
 *   - "auth-token was released" variants
 *   - Network failures (`Failed to fetch`, `NetworkError`)
 *   - Aborts / timeouts (`AbortError`)
 *
 * Everything else (permission denied, not found, validation) bubbles up
 * so the user sees the real error and doesn't sit through retries on a
 * legitimately broken request.
 */
function isTransientSupabaseError(err: unknown): boolean {
  if (!err) return false
  const message = (() => {
    if (typeof err === 'string') return err
    if (err instanceof Error) return err.message
    if (typeof err === 'object' && err && 'message' in err) {
      const m = (err as { message?: unknown }).message
      if (typeof m === 'string') return m
    }
    return ''
  })()
  return /Lock "lock:sb-.*auth-token"|was released because another request stole it|Failed to fetch|NetworkError|AbortError|fetch failed/i.test(
    message,
  )
}
