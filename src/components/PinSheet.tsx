import { useState } from "react";
import { useLive } from "../hooks";
import * as db from "../lib/db";
import { Sheet } from "./Sheet";

/** Choose which songs a thought is pinned to, or start a new song with it. */
export function PinSheet({ thoughtId, onClose }: { thoughtId: string; onClose: () => void }) {
  const songs = useLive(db.listSongs);
  const [newTitle, setNewTitle] = useState("");

  async function createAndPin(e: React.FormEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    setNewTitle(""); // clear at once so quick typing starts a fresh title
    const s = await db.createSong(title);
    await db.setPinned(s.id, thoughtId, true);
  }

  return (
    <Sheet title="Pin to a song" onClose={onClose}>
      <form className="row-form" onSubmit={createAndPin}>
        <label className="visually-hidden" htmlFor="new-song-title">
          New song title
        </label>
        <input
          id="new-song-title"
          className="input"
          placeholder="New song: working title"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          autoComplete="off"
        />
        <button className="btn" type="submit">
          Start
        </button>
      </form>

      {songs && songs.length === 0 && <p className="muted">No songs yet. Start one above.</p>}
      <ul className="check-list">
        {songs?.map((s) => {
          const pinned = s.thoughtIds.includes(thoughtId);
          return (
            <li key={s.id}>
              <label className="check-row">
                <input type="checkbox" checked={pinned} onChange={(e) => db.setPinned(s.id, thoughtId, e.target.checked)} />
                <span className="check-title">{s.title || "Untitled"}</span>
                <span className="muted small">{s.thoughtIds.length} pinned</span>
              </label>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
