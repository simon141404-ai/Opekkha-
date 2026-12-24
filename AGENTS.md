# Working in this repo

Opekkha (অপেক্ষা) — Bengali reading platform. React 19 + Vite 8 + TypeScript, data in
Firebase/Firestore, deployed on Vercel from `main`.

- `npm run dev` runs `server.ts` (Express + Vite middleware, in-memory OTP store) on :3000.
- `npm run build` → `dist/`. `npm run lint` = `tsc --noEmit` (only covers `src/`).
- Production auth lives in `api/auth/*.ts` (Vercel functions). OTP state is signed into an
  HttpOnly cookie because serverless instances share no memory; `SESSION_SECRET` must be
  set in Vercel env or every session check fails.
- `OTP_DEMO_MODE=true` shows the code on screen when no email provider is configured.
  Reader sessions never grant admin; admin is Google sign-in + PIN only.
- Keep `index.html` at the repo root pointing at `/src/main.tsx`; modules assume the
  `src/components`, `src/components/cms`, `src/utils`, `src/data` and `src/assets/images`
  layout. Uploading files flat breaks the build.

## Routing (clean URLs)

- There is no react-router here. `src/utils/routing.ts` maps `PageRoute` to a real path (`routeToPath`) and back (`parsePathToRoute`), and `App.tsx` drives it with the History API: `navigate()` calls `history.pushState`, a `popstate` listener re-parses `window.location.pathname`.
- `vercel.json` rewrites everything to `/index.html` so `/admin`, `/media` and article URLs survive a reload. Vercel applies rewrites after the filesystem check, so `/api/*` functions still win.
- `migrateLegacyHashUrl()` in `main.tsx` rewrites old `/#/article/…` bookmarks to the clean path before the first render; keep it until old shared links die out.
- Header nav items are `<button>`s calling `onNavigate`; only the home cards render real `<a href>` (with `linkNavHandler` keeping ctrl/cmd-click working).
