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
