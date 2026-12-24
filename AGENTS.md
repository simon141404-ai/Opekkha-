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

## Brand mark and boot splash

- `public/opekkha-emblem.svg` is the crescent + hourglass badge with its own `<style>` block, so the motion still runs when the file is loaded through an `<img>` (the boot splash does exactly that). It carries no text.
- The wordmark is always live Bengali text, never drawn paths. Hand-built glyph paths for "অপেক্ষা" never shape correctly; `<text>` inside an `<img>`-loaded SVG cannot reach the web font either, so the word is typeset in HTML/CSS wherever it appears (splash, `<OpekkhaMark variant="full" />`, header, footer).
- `<OpekkhaMark />` (`src/components/OpekkhaMark.tsx`) is the in-app entry point and draws the same artwork as the file, so the two never drift: keep the paths, the gradients and the `24 20 176 208` viewBox in step when the emblem changes. The header (36px) and footer (40px) use `variant="emblem"`; `variant="full"` stacks the emblem over the wordmark for 160px and up; `plate` wraps the mark in a `#F8FAFA` rounded card (error boundary) because a square plate cannot be drawn inside a non-square viewBox.
- The artwork is drawn on a 240×240 canvas but only fills `24..200 × 20..228` once the crescent swing (6° + 1.03 scale) and the hourglass flip (180°) are measured, so both the file and the component crop the viewBox to that envelope. Cropping is what keeps the mark readable at 36px and lets the boot plate stay at 136px; a full-canvas viewBox leaves ~25% dead margin. Re-measure the envelope (union of `getBoundingClientRect` over one 6s loop) before shrinking the viewBox further.
- Emblem keyframes live in `src/index.css` under `okm-` prefixes (`.okm-crescent`, `.okm-hourglass`, `.okm-sand-top`, `.okm-sand-bottom`, `.okm-sand-stream`); the standalone SVG uses unprefixed names inside its own `<style>`. Both stop under `prefers-reduced-motion: reduce`, and the `animated={false}` prop drops the classes entirely.
- Palette: deep teal `#0E4D45` → `#196F63`, amber `#D9822B` → `#B85D19`, plate `#F8FAFA`. The emblem carries no background of its own; every surface that shows it supplies the plate.
- The boot splash lives in `index.html` outside `#root` so it paints before the bundle downloads. Its motion graphic is: orbit ring chasing the plate (`okbSpin` + `okbDash`), breathing plate shadow, wordmark wipe (`okbWipe`) followed by the terracotta underline drawing under it (`okbDraw`), and a pulsing caption. It reads the saved reading theme and sets `data-theme` before first paint, and carries its own palette for all 13 themes. `main.tsx` fades it out after React's first frame; a 12s failsafe and a `noscript` rule guarantee it never traps a visitor.
- Icons: `public/icon.svg` (favicon) and the PWA PNGs come from the same emblem. Regenerate the PNGs by rendering the emblem at 192/512/180 on a `#F8FAFA` plate with the art at 107% of the canvas (the art is 82% of its own canvas, so 107% lands at ~88% of the icon); the maskable variant keeps the art at 88% so Android's mask cannot clip it. Bump `SHELL_CACHE` in `public/sw.js` whenever these change — the emblem and the icons are precached, so an unchanged cache version keeps serving the old logo to returning visitors.

## Routing (clean URLs)

- There is no react-router here. `src/utils/routing.ts` maps `PageRoute` to a real path (`routeToPath`) and back (`parsePathToRoute`), and `App.tsx` drives it with the History API: `navigate()` calls `history.pushState`, a `popstate` listener re-parses `window.location.pathname`.
- `vercel.json` rewrites everything to `/index.html` so `/admin`, `/media` and article URLs survive a reload. Vercel applies rewrites after the filesystem check, so `/api/*` functions still win.
- `migrateLegacyHashUrl()` in `main.tsx` rewrites old `/#/article/…` bookmarks to the clean path before the first render; keep it until old shared links die out.
- Header nav items are `<button>`s calling `onNavigate`; only the home cards render real `<a href>` (with `linkNavHandler` keeping ctrl/cmd-click working).

## Article audio reader

- `src/components/ArticleAudioPlayer.tsx` is the sticky Text-to-Speech player mounted by `ArticleView`, so every article page gets it automatically. It needs only `title`, `subtitle`, `image`, `body` and the four action-bar callbacks.
- Speech is chunked (~170 chars per utterance) because Web Speech has no seek API: the player keeps a word-count based timeline (`WORDS_PER_MINUTE = 130`) and restarts from the chunk that matches the requested time on seek, ±15s and rate change.
- The timeline is the source of truth for the slider; utterance `onend` only snaps the clock forward and finishes the article. Errors that fire before `onstart` mean the browser has no usable voice — the player pauses and shows a toast instead of racing to the end.
- `speakBengali`/`stopSpeaking` in `utils/audioSynth.ts` dispatch `opekkha:tts-reset`; the player listens so the header "শুনুন" button and the reader never speak over each other.

### Language detection and voices

- `src/utils/ttsVoice.ts` owns detection: it counts letters per Unicode script and returns a BCP-47 tag (`bn-BD`, `en-US`, `hi-IN`, `ar-SA`, …). Latin text is treated as `en-US`, and empty or digit-only text falls back to `bn-BD`.
- `loadVoices()` resolves on the first non-empty `getVoices()`, the `voiceschanged` event, or a 300 ms poll that gives up after 5 s — Chrome, Android and Firefox all need a different one of those.
- `rankVoices()` puts exact locale matches first, then same-language regions, then voices whose name names the language; the dropdown shows matching voices in one `optgroup` and everything else under "অন্যান্য ভাষা". The player always sets both `utterance.lang` (detected tag) and `utterance.voice`.

### Server voice fallback (`/api/tts`)

- When the device has no voice for the detected language — or the user picks "সার্ভার ভয়েস" — the reader fetches each chunk from `api/tts.ts` (Google Translate's public read-aloud endpoint, no API key) and plays it through a hidden `<audio>` element. `server.ts` mounts the same handler for local dev.
- That engine keeps every control working: Play/Pause drive `audio.play()/pause()`, the slider maps to a chunk plus `currentTime` offset, speed maps to `playbackRate`, sleep timers call the same `pause()`. Position comes from `timeupdate` instead of the word-count clock.
- Chunks are capped at 190 characters (`MAX_TTS_CHARS`) because the upstream endpoint truncates longer text; responses are cached for a week, keyed by text + language.
- If the endpoint fails the player pauses and shows "সার্ভার ভয়েস পাওয়া যাচ্ছে না" instead of pretending to play.

## Article reading layout

- `ArticleView` uses a 3-column grid from `lg` up: sticky left tools + TOC (`220px`/`260px`), the article column (`max-w-3xl`, so the measure stays readable) and the sticky audio reader (`250px`/`290px`). Columns are pinned with `col-start`/`row-start`, not DOM order.
- The audio reader is first in the DOM so mobile shows it directly under the hero image; the left sidebar and article are placed explicitly for desktop. The TOC and related cards (`tocCard` / `relatedCard`) stay in the left sidebar on desktop and in an `lg:hidden` block after the article on tablet/mobile.
- The sidebar is `sticky top-24` with `max-h-[calc(100vh-7rem)] overflow-y-auto` (class `sidebar-scroll`), so tall content scrolls inside it instead of being clipped on short screens.
- TOC entries come from the rendered prose (`useLayoutEffect` over `h2, h3` in `proseRef`), not from parsing the body, so anchors always resolve. `extractHeadings` is only the pre-measurement fallback.
