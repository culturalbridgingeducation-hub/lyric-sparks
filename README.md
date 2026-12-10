# Lyric Sparks

A personal iPhone web app for catching thoughts that provoke, and gathering them into songs. See [PLAN.md](PLAN.md) for the full plan.

Phase 1 is built: capture, the daily prompt, resurfacing, thoughts, songs, writing-sheet export, backup and restore, and offline use.

## Run it on the Mac

```bash
npm install
npm run dev
```

Then open the address it prints. `npm run dev` also prints a network address you can open on your iPhone (same Wi-Fi), which is handy for a quick look, but it is not how the app should live on the phone: see below.

## Other commands

| Command | What it does |
|---|---|
| `npm test` | Runs the tests (dates, daylight saving, prompts, resurfacing, storage, backup round-trip) |
| `npm run build` | Builds the finished app into `dist/` |
| `npm run preview` | Serves the built app locally, with offline support |
| `node scripts/make-icons.mjs` | Redraws the app icons |

## Getting it onto the iPhone

The app must be served over HTTPS for "Add to Home Screen" and offline use to work. Any free static host will do: upload the contents of `dist/` after `npm run build`. Only the app's code goes there. Thoughts, songs and backups stay on the phone.

Then on the iPhone: open the address in Safari, tap Share, then "Add to Home Screen".

Your data belongs to that exact address. If the app ever moves to a new address, make a backup first (Settings → Back up everything) and restore it at the new one.

## Where things are

| Path | What's in it |
|---|---|
| `src/content/prompts.json` | The 60 daily prompts. File order is publishing order |
| `src/lib/days.ts` | Calendar-day maths and the launch date |
| `src/lib/resurface.ts` | Which old thought comes back each day |
| `src/lib/db.ts` | All storage, in one place |
| `src/lib/exporting.ts` | Song writing sheets, backups and restore |
| `src/screens/` | Today, Thoughts, a single thought, Songs, Settings |
