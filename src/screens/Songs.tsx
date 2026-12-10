import { useEffect, useRef, useState } from "react";
import { Sheet } from "../components/Sheet";
import { Spark } from "../components/Spark";
import { goBack, navigate, useAutoGrow, useLive } from "../hooks";
import * as db from "../lib/db";
import { hueStyle } from "../lib/hue";
import { shareOrDownload, songExportFiles } from "../lib/exporting";
import type { Attachment, Song, Thought } from "../types";
import { TopBar } from "./ThoughtScreen";

export function Songs() {
  const songs = useLive(db.listSongs);

  async function startSong() {
    const s = await db.createSong("");
    navigate(`song/${s.id}?new=1`);
  }

  return (
    <main className="screen">
      <div className="title-row">
        <h1 className="screen-title">Songs</h1>
        <button className="btn" onClick={startSong}>
          New song
        </button>
      </div>
      {songs && songs.length === 0 && (
        <p className="empty">
          <Spark />A song page gathers the thoughts that belong together. Start one, pin thoughts to it, then send it to
          your laptop to write from.
        </p>
      )}
      <ul className="sleeves">
        {songs?.map((s) => (
          <li key={s.id}>
            <button className="sleeve" style={hueStyle(s.id)} onClick={() => navigate(`song/${s.id}`)}>
              <span className="sleeve-count">
                {s.thoughtIds.length} thought{s.thoughtIds.length === 1 ? "" : "s"}
              </span>
              <span className="sleeve-title">{s.title || "Untitled"}</span>
              <span className="sleeve-date">
                {new Date(s.updatedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

const SAVE_DELAY = 400;

export function SongScreen({ id, isNew }: { id: string; isNew: boolean }) {
  const data = useLive(async () => {
    const [song, thoughts, attachments] = await Promise.all([db.getSong(id), db.listThoughts(), db.listAttachments()]);
    return { song, thoughts, attachments };
  }, [id]);

  if (!data) return <main className="screen" />;
  if (!data.song) {
    return (
      <main className="screen">
        <TopBar onDone={() => goBack("songs")} />
        <p className="muted">This song no longer exists.</p>
      </main>
    );
  }
  return <SongEditor song={data.song} thoughts={data.thoughts} attachments={data.attachments} isNew={isNew} />;
}

function SongEditor({ song, thoughts, attachments, isNew }: { song: Song; thoughts: Thought[]; attachments: Attachment[]; isNew: boolean }) {
  // Title and scratch are edited locally and saved shortly after typing stops.
  const [title, setTitle] = useState(song.title);
  const [scratch, setScratch] = useState(song.scratch);
  const pending = useRef<Partial<Song>>({});
  const timer = useRef<number>();
  const scratchRef = useAutoGrow(scratch);
  const [adding, setAdding] = useState(false);
  const [status, setStatus] = useState("");

  const flush = useRef(async () => {});
  flush.current = async () => {
    window.clearTimeout(timer.current);
    const patch = pending.current;
    pending.current = {};
    if (Object.keys(patch).length) await db.updateSong(song.id, patch);
  };
  function edit(patch: Partial<Song>) {
    pending.current = { ...pending.current, ...patch };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flush.current(), SAVE_DELAY);
  }
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && flush.current();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      // Save, and drop a song that was started and left completely blank.
      flush.current().then(async () => {
        const s = await db.getSong(song.id);
        if (s && !s.title.trim() && !s.scratch.trim() && s.thoughtIds.length === 0) await db.deleteSong(s.id);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const byId = new Map(thoughts.map((t) => [t.id, t]));
  const pinned = song.thoughtIds.map((tid) => byId.get(tid)).filter((t): t is Thought => !!t);

  async function send() {
    // Build the files synchronously from what's on screen so the share sheet
    // opens straight from the tap (Safari refuses a share after a delay).
    const current = { ...song, title, scratch };
    const files = songExportFiles(current, thoughts, attachments);
    flush.current();
    const result = await shareOrDownload(files, current.title || "Untitled song");
    setStatus(
      result === "shared"
        ? "Sent."
        : result === "downloaded"
          ? "Downloaded."
          : result === "blocked"
            ? "The phone blocked the share. Tap Send to laptop again."
            : "",
    );
  }

  async function remove() {
    if (!confirm(`Delete “${title || "Untitled"}”? The thoughts pinned to it are kept.`)) return;
    window.clearTimeout(timer.current);
    pending.current = {};
    await db.deleteSong(song.id);
    goBack("songs");
  }

  return (
    <main className="screen song-screen">
      <TopBar
        onDone={async () => {
          await flush.current();
          goBack("songs");
        }}
      />

      <div className="song-banner" style={hueStyle(song.id)}>
        <label className="eyebrow" htmlFor="song-title">
          Song title
        </label>
        <input
          id="song-title"
          className="song-title-input"
          placeholder="Working title"
          value={title}
          autoFocus={isNew}
          onChange={(e) => {
            setTitle(e.target.value);
            edit({ title: e.target.value });
          }}
          autoComplete="off"
        />
      </div>

      <section aria-labelledby="pinned-heading">
        <div className="title-row">
          <h2 id="pinned-heading" className="eyebrow">
            Pinned thoughts
          </h2>
          <button className="btn-quiet" onClick={() => setAdding(true)}>
            Add thoughts
          </button>
        </div>
        {pinned.length === 0 ? (
          <p className="muted small">Nothing pinned yet.</p>
        ) : (
          <ol className="pinned-list">
            {pinned.map((t, i) => (
              <li key={t.id} className="pinned-item">
                <button className="pinned-text" onClick={() => navigate(`thought/${t.id}`)}>
                  {t.text || "(no text)"}
                  {t.source && <span className="source">{t.source}</span>}
                </button>
                <div className="pinned-tools">
                  <button
                    className="icon-btn"
                    aria-label={`Move up: ${t.text.slice(0, 40)}`}
                    disabled={i === 0}
                    onClick={() => db.moveInSong(song.id, t.id, -1)}
                  >
                    ↑
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={`Move down: ${t.text.slice(0, 40)}`}
                    disabled={i === pinned.length - 1}
                    onClick={() => db.moveInSong(song.id, t.id, 1)}
                  >
                    ↓
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={`Unpin: ${t.text.slice(0, 40)}`}
                    onClick={() => db.setPinned(song.id, t.id, false)}
                  >
                    ×
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="scratch-block">
        <label className="eyebrow" htmlFor="song-scratch">
          Rough lines
        </label>
        <textarea
          id="song-scratch"
          ref={scratchRef}
          className="scratch-input"
          placeholder="Fragments, a hook, a line that won't leave you alone…"
          value={scratch}
          rows={4}
          onChange={(e) => {
            setScratch(e.target.value);
            edit({ scratch: e.target.value });
          }}
        />
      </section>

      <div className="send-block">
        <button className="btn btn-wide" onClick={send}>
          Send to laptop
        </button>
        <p className="small muted" aria-live="polite">
          {status || "Shares a text writing sheet. Choose AirDrop, Save to Files or Mail."}
        </p>
      </div>

      <div className="danger-zone">
        <button className="btn-danger" onClick={remove}>
          Delete song
        </button>
      </div>

      {adding && <AddThoughtsSheet song={song} thoughts={thoughts} onClose={() => setAdding(false)} />}
    </main>
  );
}

function AddThoughtsSheet({ song, thoughts, onClose }: { song: Song; thoughts: Thought[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const list = thoughts
    .filter((t) => !db.isEmptyThought(t))
    .filter((t) => !q || `${t.text}\n${t.source ?? ""}`.toLowerCase().includes(q));
  return (
    <Sheet title="Add thoughts" onClose={onClose}>
      <label className="visually-hidden" htmlFor="add-search">
        Search thoughts
      </label>
      <input
        id="add-search"
        className="input search"
        type="search"
        placeholder="Search words or sources"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {list.length === 0 && <p className="muted">No thoughts to add.</p>}
      <ul className="check-list">
        {list.map((t) => (
          <li key={t.id}>
            <label className="check-row">
              <input
                type="checkbox"
                checked={song.thoughtIds.includes(t.id)}
                onChange={(e) => db.setPinned(song.id, t.id, e.target.checked)}
              />
              <span className="check-title clamp">{t.text || "(no text)"}</span>
            </label>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
