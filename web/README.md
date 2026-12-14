# ViralLens — web

Next.js 14 (App Router) + TypeScript + Tailwind + Framer Motion. Talks to the Express API in `../server` through a
Next rewrite (`/api/*` → `BACKEND_URL`), so the session cookie is first-party.

```bash
npm install
npm run dev      # http://localhost:3000  (needs the API running on BACKEND_URL, default http://localhost:4000)
```

Routes: `/` landing · `/signup` · `/login` · `/workspace` (library + chat + source viewer). Unauthenticated visits to
`/workspace` redirect to `/login`.

## Where things are
- `lib/api.ts` typed fetch client (`ApiError` carries the server's message); `lib/types.ts` shared shapes.
- `app/workspace/page.tsx` session guard, library polling while documents process, upload / new version / delete,
  chat, and the toasts that explain what happened to the user's documents.
- `components/SourcePanel.tsx` shows the cited passage (or the table with the matching row highlighted) and an
  "Open original" link.

## Design language
"Camera lens": near-black canvas, amber light, Instrument Serif, film grain, letterbox open, rotating aperture,
masked headline reveals, auto-playing landing demo. Respects `prefers-reduced-motion`. Fonts come from Google Fonts
with system fallbacks.

## Trust states in the UI
Verified-quote badge and clickable `[n]` citations · "No supporting passage found" / "Couldn't verify an answer" instead
of a guess · retired versions listed as excluded from answers · instruction-like-text notice on flagged documents ·
permanent-delete confirmation that lists what is erased · "Private to you" indicator.

The answer text is revealed word by word for effect; the server has already verified it before it arrives.
