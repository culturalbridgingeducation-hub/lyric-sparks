# Lyric Sparks — build plan (v2)

Working title. Rename freely.

## What it is

A personal iPhone app, for one person, that catches thoughts that provoke and gathers them into raw material for songs. The lyrics themselves get written on the laptop.

It has three jobs:

1. **Capture.** When a thought hits, get it in before it's gone: typed, spoken, recorded or photographed.
2. **Provoke.** Each day the app offers one prompt to react to, and brings back one old thought to see what it sparks now.
3. **Gather.** Pin thoughts to a song page, then send that page to the laptop as a writing sheet.

It is not a lyric editor, has no AI, no account, no sharing and no feed.

## Settled

| Question | Answer |
|---|---|
| Who it's for | Me only. One user, no sign-in |
| Phone | iPhone |
| How thoughts get in | Typing, dictation to text, audio recordings, photos and screenshots |
| Where thoughts come from | My own head; things I read or hear (with the source noted); a daily prompt; my own old thoughts resurfaced |
| AI | None. Only my words |
| Where lyrics get written | On the laptop |
| Getting material to the laptop | Export when I choose |
| How thoughts become a song | Song pages with pinned thoughts |
| How it gets onto the iPhone | A web app added to the home screen |

## Build route: web app

Decided. It is free, needs no Xcode, and is the fastest way to something usable on the phone.

What that choice means for the build:

- The app's code is served from free static web hosting. Thoughts, audio and photos never leave the phone.
- Data is held on the phone by the browser, which is less dependable than a native app. Backup and restore are therefore part of Phase 1, not an extra.
- Audio and photos work but behave differently on iPhone, so they are isolated in Phase 2 and tested on the real phone.
- Capture from the lock screen, the share sheet or a widget is not possible. If those turn out to matter, a native rebuild is listed in Phase 3; the data model and export format are designed to carry over unchanged.

## Screens

Four tabs: **Today, Thoughts, Songs, Settings.** A capture button is reachable from every screen.

**Today** (the app opens here)
- A capture field at the top, ready to type into: "What's provoking you?"
- Today's prompt. Tapping "Respond" starts a new thought linked to that prompt.
- One resurfaced thought ("From 3 weeks ago"). Actions: write a new thought in reply, pin it to a song, or dismiss it for today.

**Capture** (the field on Today, or the capture button anywhere)
- Text is the main input. Dictation comes free from the iPhone keyboard.
- Optional: "Where's this from?" (a book, a person, a song, a conversation).
- Optional: record audio, add a photo or screenshot, pin to a song.
- Saves as you go. No save button, nothing lost if the app is closed mid-thought.
- Speed is the test: from tapping the icon to typing should take one tap at most.

**Thoughts**
- Everything captured, newest first, with search across text and source.
- Filters: not yet pinned to a song; has audio; has a photo; came from a prompt.
- Open a thought to edit it, play its audio, see its photos, see which songs it's pinned to.

**Songs**
- A list of song pages. Each has a working title, its pinned thoughts in an order you can change, and a scratch area for rough lines.
- One thought can be pinned to several songs.
- "Send to laptop" exports the song as a writing sheet (see Export).

**Settings**
- Back up everything, restore from a backup, date of last backup, delete everything.
- A short note that nothing leaves the phone unless exported.

## Data

```ts
type Thought = {
  id: string;
  createdAt: string;         // ISO timestamp
  updatedAt: string;
  text: string;
  source?: string;           // where it came from, free text
  promptId?: string;         // set when responding to a daily prompt
  replyToThoughtId?: string; // set when replying to a resurfaced thought
  attachmentIds: string[];
};

type Attachment = {
  id: string;
  thoughtId: string;
  kind: "audio" | "photo";
  blob: Blob;
  mimeType: string;
  durationSeconds?: number;  // audio only
  createdAt: string;
};

type Song = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  thoughtIds: string[];      // pinned thoughts, in display order
  scratch: string;           // rough lines
};

type Prompt = {
  id: string;
  text: string;
  kind: "question" | "claim" | "experiment";
  theme: string;
};
```

Store everything in IndexedDB (audio and photos are too big for `localStorage`). Keep all reads and writes behind one storage module so a native rebuild or a sync layer can replace it.

## Daily prompt

- Prompts ship with the app in `src/content/prompts.json`. File order is publishing order.
- Today's prompt = `prompts[dayNumber % prompts.length]`, where `dayNumber` is whole local calendar days since a fixed launch date.
- Same prompt all day, changes at local midnight, including if the app is left open overnight. Test this, including a daylight-saving boundary and wrap-around.

Write 60 original prompts. Rules:

- Original wording. No quotations, nothing lifted from books, songs or the web.
- One or two sentences. No answer supplied, no advice, no moral.
- It should resist a quick answer.
- Lean toward what a song can be made from: a specific memory, a person, a place, a contradiction, something unsaid. Avoid abstract debate topics.
- Mix questions, claims to argue with, and small thought experiments. Never the same theme two days running.

The bar, by example:

- What do you believe mainly because the people around you believe it?
- Who taught you something you have never thanked them for, and why haven't you?
- Name a place you can't go back to. What did it smell like?
- Most apologies are requests. Argue against that.
- Suppose you could send one sentence to yourself at fifteen. Why wouldn't they listen?

## Resurfacing

- Each day, show one thought that is at least 14 days old and has not been resurfaced in the last 30 days. Prefer thoughts not yet pinned to any song.
- The choice is stable for the day.
- If nothing qualifies yet, hide the section rather than showing an empty state.

## Export (the bridge to the laptop)

Export uses the iPhone share sheet, so AirDrop to the Mac, Save to Files and Mail all work. Fall back to a plain download if sharing files isn't available.

- **Song writing sheet.** One plain text file: the song title, the scratch lines, then each pinned thought in order with its date, source and text. Audio and photos pinned to those thoughts go along as separate files with matching names.
- **Full backup.** One archive holding every thought and song as readable text, every attachment, and a data file the app can restore from.
- **Restore.** Load a full backup back into the app. This is the safety net if the phone or the browser loses the data.
- **Backup nudge.** If there are new thoughts and no backup in 14 days, show one quiet line on Today. No pop-ups.

## Look and feel

Quiet and typographic: closer to a notebook page than an app dashboard. One serif for thoughts and prompts, one sans for everything else, one accent colour. Light and dark themes following the phone.

Built for one-handed use on an iPhone: large tap targets, controls within thumb reach, text that respects the phone's text-size setting, readable contrast, and proper labels for VoiceOver.

## Stack

- Vite + React + TypeScript, plain CSS with custom properties
- IndexedDB through a small wrapper library
- Installable and fully usable offline (manifest, icons, service worker)
- Audio through the browser's recording API; photos through the camera and photo-library picker
- Dictation through the iPhone keyboard only. Do not build on the browser speech-recognition API
- Ask the browser for persistent storage on first run
- Vitest for prompt selection, resurfacing and export formatting
- No analytics, no third-party scripts, no network calls after load
- Static hosting for the app's code only. No user data is ever uploaded

Things that behave differently on iPhone and must be checked on the real phone, not just a desktop browser: the audio format the recorder produces and whether it plays back; the microphone permission prompt inside a home-screen app; whether data survives closing the app and restarting the phone; sharing several files at once.

## Phases

### Phase 1 — on the phone, text end to end

Today, capture (typed and dictated, with source), daily prompt, Thoughts with search, Songs with pinning and scratch lines, song writing sheet export, full backup and restore, installed on the home screen and working offline.

Done when:

- `npm install` then `npm run dev` runs it with no further setup; `npm run build` is clean.
- A thought typed with the app closed mid-sentence is still there on reopening.
- Today's prompt is stable all day and changes at local midnight; tests pass.
- A thought can be pinned to two songs and reordered within each.
- A song exports as a text file that reads cleanly in any text editor.
- Back up, delete everything, restore: all thoughts and songs return.
- With the network off, the app opens and every feature works.
- Usable at 375px wide, in light and dark mode, with large text enabled.
- Hosting is proposed and confirmed with me before anything is deployed or any account is created.
- I have added it to my iPhone home screen and captured a real thought.

### Phase 2 — audio, photos, resurfacing

Audio recording and playback on a thought, photo and screenshot attachments, attachments included in song exports and backups, the resurfaced thought on Today, the backup nudge.

Done when each of the iPhone checks listed under Stack has been tested on the real phone and the results reported.

### Phase 3 — where it could go

Not commitments. Decide after a few weeks of real use.

- Rebuild as a native iPhone app, for capture from the lock screen, the share sheet ("send this to Lyric Sparks" from any app) and a home-screen widget.
- Themes or tags, if search alone stops being enough.
- A folder on the Mac that fills automatically, instead of exporting by hand.
- Rhyme and syllable tools, if "only my words" starts to feel too bare.

## If it later moves to native

Same screens, data and export format. SwiftUI with on-device storage, the system audio recorder, the system photo picker and the system share sheet. Requires Xcode on the Mac and an Apple Developer Program membership ($99 a year). A full backup from the web app should restore into it.

## How to hand this to Claude Code

Put this file at the root of an empty project folder, open Claude Code there, and say:

> Read PLAN.md. Build Phase 1 only. Write the 60 prompts yourself following the content rules. Before you call it done, run the tests and the build, open the app in a browser at phone width, and check each item under "Done when". Ask me before deploying anywhere or creating any account. Tell me anything you couldn't verify.
