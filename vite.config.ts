import { checkPreviewEnvironment } from './scripts/check-preview-env.mjs'
import { defineConfig } from 'vite'
import { APP_RELEASE } from './src/app/release'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'path'

// Base path for the built app.
//
//  - Vercel (primary host) serves from the domain root, so the default
//    is '/'.
//  - The legacy GitHub Pages workflow still overrides this during the
//    transition by setting VITE_BASE_PATH=/Dashboard-V3/ before
//    `npm run build`. Once Vercel is the single source of truth, the
//    override and the workflow can both be removed.
//
// Note: the old `deployToRoot` plugin that copied `dist/` into the repo
// root has been removed. It existed only for the GitHub Pages
// "serve from branch root" setup, and it's the mechanism that caused
// local `npm run build` to silently ship to production. Vercel builds
// from source on push, so no copy step is needed.
const BASE_PATH = process.env.VITE_BASE_PATH ?? '/'

// Lean 2 — preview-login lockdown (defense layer 3 / 4).
//
// Vercel sets VERCEL_ENV at build time:
//   - 'production' for the production deployment
//   - 'preview'    for branch previews + PR previews
//   - 'development' for local dev / `vercel dev`
//
// When the build is targeting production we statically replace the
// preview-auto-login env vars with `undefined` so they NEVER end up
// in the production JS bundle, even if some future admin accidentally
// pastes them into Vercel's Production scope. This is the strongest
// bundle-level guard on the auto-login; the runtime guards live in
// src/pages/Login.tsx.
const appBuildId = process.env.VERCEL_GIT_COMMIT_SHA ?? new Date().toISOString()
const vercelEnv = process.env.VERCEL_ENV ?? 'local'
const isVercelProductionBuild = vercelEnv === 'production'

const sampleBuild = checkPreviewEnvironment(process.env) === 'sample'
const defineEnv: Record<string, string> = {
  __SAMPLE_BUILD__: JSON.stringify(sampleBuild),
  'import.meta.env.VITE_DEPLOY_ENV': JSON.stringify(vercelEnv),
  'import.meta.env.VITE_APP_BUILD_ID': JSON.stringify(appBuildId),
}

// Prevent inherited VITE_* values and local .env files from reaching a sample bundle.
if (sampleBuild) {
  defineEnv['import.meta.env.VITE_SUPABASE_URL'] = 'undefined'
  defineEnv['import.meta.env.VITE_SUPABASE_ANON_KEY'] = 'undefined'
  console.info('Building isolated sample preview. No database connection.')
}
if (isVercelProductionBuild || vercelEnv === 'preview') {
  defineEnv['import.meta.env.VITE_PREVIEW_LOGIN_EMAIL'] = 'undefined'
  defineEnv['import.meta.env.VITE_PREVIEW_LOGIN_PASSWORD'] = 'undefined'
  defineEnv['import.meta.env.VITE_PREVIEW_LOGIN_ALLOWED'] = 'undefined'
}

export default defineConfig({
  envPrefix: sampleBuild ? [] : 'VITE_',
  plugins: [sampleBuild && {
    name: 'isolate-sample-preview',
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: "connect-src 'self'; form-action 'none'; frame-src 'none'; img-src 'self' data: blob:; media-src 'self' data: blob:",
      }, injectTo: 'head-prepend' }]
    },
  }, react(), tailwindcss(), { name: 'public-release-announcement', transformIndexHtml() { return [{ tag: 'meta', attrs: { name: 'checkmark-build', content: appBuildId }, injectTo: 'head' }] }, generateBundle() { this.emitFile({ type: 'asset', fileName: 'app-release.json', source: JSON.stringify({ ...APP_RELEASE, build: appBuildId }) }) } }],
  base: BASE_PATH,
  root: 'src',
  envDir: resolve(__dirname),
  publicDir: resolve(__dirname, 'public'),
  define: defineEnv,
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: resolve(__dirname, 'src/index.html'),
    },
  },
})
