# SessionSmith

**SessionSmith by Skarupa Solutions** is a fast, private session-notes app. Build a note template once, pick from your own reusable prompt library (interventions, observations, modes, durations), and copy or print a finished note in seconds.

## Features

- Customisable note templates and a drag-and-drop prompt library
- Local-first: data lives in your browser (IndexedDB), no account required (Guest mode)
- Optional Google sign-in with backup to your private Drive `appDataFolder` (the app cannot see your other files)
- JSON import/export of the prompt library and full-app backups
- Copy-to-clipboard and print output, plus several visual themes

## Tech stack

React 19, TypeScript, Vite, Tailwind CSS 4, Zustand + IndexedDB, dnd-kit. Builds to a single `index.html`; deployed on Vercel.

## Getting started

```bash
npm install
cp .env.example .env   # then add your Google OAuth client ID
npm run dev
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Typecheck and build to `dist/` |
| `npm run lint` | Run ESLint |

### Google sign-in (optional)

Create an OAuth 2.0 Web client in Google Cloud Console, add your dev/production origins as authorised JavaScript origins, enable the Drive API, and set `VITE_GOOGLE_CLIENT_ID` in `.env`. The app only requests the `drive.appdata` scope.

### Sync behaviour

Changes auto-save to Drive after a short pause. If the Drive backup was changed from another device since this one last synced, auto-save pauses with a warning instead of overwriting it: pull from Drive first, or push manually from Settings to overwrite.

---

&copy; Skarupa Solutions
