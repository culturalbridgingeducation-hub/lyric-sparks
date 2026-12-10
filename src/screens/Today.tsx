import { useEffect, useState } from "react";
import { PinSheet } from "../components/PinSheet";
import { Spark } from "../components/Spark";
import { ThoughtEditor } from "../components/ThoughtEditor";
import { navigate, useLive, useThoughtDraft, useToday } from "../hooks";
import * as db from "../lib/db";
import { agoPhrase, daysBetween, localDateKey } from "../lib/days";
import { PROMPTS, promptForDate } from "../lib/prompts";
import { pickResurface } from "../lib/resurface";
import type { Thought } from "../types";

const BACKUP_NUDGE_DAYS = 14;

export function Today() {
  const today = useToday();
  const date = new Date(`${today}T12:00:00`);
  const prompt = promptForDate(date);
  const promptNumber = String(PROMPTS.indexOf(prompt) + 1).padStart(3, "0");
  const draft = useThoughtDraft(null);

  const responses = useLive(
    async () => (await db.listThoughts()).filter((t) => t.promptId === prompt.id),
    [prompt.id],
  );
  const tally = useLive(async () => {
    const [thoughts, songs] = await Promise.all([db.listThoughts(), db.listSongs()]);
    return { thoughts: thoughts.filter((t) => !db.isEmptyThought(t)).length, songs: songs.length };
  });

  return (
    <main className="screen today">
      <header className="today-head">
        <div>
          <p className="date">{date.toLocaleDateString(undefined, { day: "numeric", month: "long" })}</p>
          <h1 className="today-day">{date.toLocaleDateString(undefined, { weekday: "long" })}</h1>
        </div>
        {tally && tally.thoughts > 0 && (
          <p className="tally">
            <span>
              <b>{tally.thoughts}</b> {tally.thoughts === 1 ? "thought" : "thoughts"}
            </span>
            <span>
              <b>{tally.songs}</b> {tally.songs === 1 ? "song" : "songs"}
            </span>
          </p>
        )}
      </header>

      <section className="capture-card rise" aria-label="Capture a thought">
        <ThoughtEditor draft={draft} compact label="Capture a thought" />
        {(draft.text || draft.source) && (
          <div className="capture-done">
            <button className="btn" onClick={() => draft.reset()}>
              Done
            </button>
          </div>
        )}
      </section>

      <section className="prompt-card rise" aria-labelledby="prompt-heading">
        <div className="prompt-meta">
          <h2 id="prompt-heading" className="eyebrow">
            <Spark className="pulse" /> Today's provocation
          </h2>
          <span className="eyebrow prompt-number">
            <span aria-hidden="true">Nº {promptNumber} · </span>
            {prompt.theme}
          </span>
        </div>
        <p className="prompt-text">{prompt.text}</p>
        <div className="row">
          <button className="btn btn-spark" onClick={() => navigate(`new?prompt=${prompt.id}`)}>
            Respond
          </button>
          {responses && responses.length > 0 && (
            <button className="btn-text" onClick={() => navigate(`thoughts?prompt=${prompt.id}`)}>
              {responses.length === 1 ? "1 response" : `${responses.length} responses`}
            </button>
          )}
        </div>
      </section>

      <Resurfaced today={today} />
      <BackupNudge today={today} />
      <InstallHint />
    </main>
  );
}

function Resurfaced({ today }: { today: string }) {
  const [pinning, setPinning] = useState<string | null>(null);
  const [thought, setThought] = useState<Thought | null>(null);
  const history = useLive(db.listResurfacings);
  const record = history?.find((r) => r.date === today);

  // Choose today's thought once, and remember the choice for the rest of the day.
  useEffect(() => {
    if (!history || record) return;
    (async () => {
      const [thoughts, songs] = await Promise.all([db.listThoughts(), db.listSongs()]);
      const pinned = new Set(songs.flatMap((s) => s.thoughtIds));
      const pick = pickResurface(thoughts, pinned, history, today);
      if (pick) await db.putResurfacing({ date: today, thoughtId: pick, dismissed: false });
    })();
  }, [history, record, today]);

  useEffect(() => {
    if (!record?.thoughtId) {
      setThought(null);
      return;
    }
    db.getThought(record.thoughtId).then((t) => setThought(t ?? null));
  }, [record?.thoughtId]);

  if (!record || record.dismissed || !thought) return null;

  const ago = agoPhrase(localDateKey(new Date(thought.createdAt)), today);
  return (
    <section className="resurface rise" aria-labelledby="resurface-heading">
      <h2 id="resurface-heading" className="eyebrow">
        From {ago}
      </h2>
      <div className="scrap">
        <button className="thought-quote" onClick={() => navigate(`thought/${thought.id}`)}>
          {thought.text || "(no text)"}
          {thought.source && <span className="source">{thought.source}</span>}
        </button>
      </div>
      <div className="row">
        <button className="btn" onClick={() => navigate(`new?reply=${thought.id}`)}>
          Write back
        </button>
        <button className="btn-quiet" onClick={() => setPinning(thought.id)}>
          Pin to song
        </button>
        <button className="btn-text" onClick={() => db.putResurfacing({ ...record, dismissed: true })}>
          Not today
        </button>
      </div>
      {pinning && <PinSheet thoughtId={pinning} onClose={() => setPinning(null)} />}
    </section>
  );
}

function BackupNudge({ today }: { today: string }) {
  const show = useLive(async () => {
    const [thoughts, last] = await Promise.all([db.listThoughts(), db.getMeta<string>("lastBackupAt")]);
    const real = thoughts.filter((t) => !db.isEmptyThought(t));
    if (real.length === 0) return false;
    if (!last) return true;
    const changedSince = real.some((t) => t.updatedAt > last);
    return changedSince && daysBetween(localDateKey(new Date(last)), today) >= BACKUP_NUDGE_DAYS;
  }, [today]);
  if (!show) return null;
  return (
    <p className="nudge small">
      Your thoughts live only on this phone.{" "}
      <button className="btn-link" onClick={() => navigate("settings", { replace: true })}>
        Back them up
      </button>
    </p>
  );
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function InstallHint() {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem("installHintHidden") === "1";
    } catch {
      return false;
    }
  });
  if (hidden || isStandalone()) return null;
  return (
    <aside className="install-hint small">
      <p>
        <strong>Put Lyric Sparks on your home screen:</strong> tap the Share button, then “Add to Home Screen”. It opens
        like an app and works offline.
      </p>
      <button
        className="btn-text"
        onClick={() => {
          try {
            localStorage.setItem("installHintHidden", "1");
          } catch {
            /* private mode: just hide for now */
          }
          setHidden(true);
        }}
      >
        Hide
      </button>
    </aside>
  );
}
