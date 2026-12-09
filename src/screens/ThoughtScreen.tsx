import { useMemo } from "react";
import { ThoughtEditor } from "../components/ThoughtEditor";
import { goBack, navigate, useLive, useThoughtDraft } from "../hooks";
import * as db from "../lib/db";
import { promptById } from "../lib/prompts";
import type { Thought } from "../types";

/**
 * New thought (#/new, optionally ?prompt=… or ?reply=…) or an existing one
 * (#/thought/<id>). Both save as you type.
 */
export function ThoughtScreen({ id, params }: { id: string | null; params: URLSearchParams }) {
  const seed = useMemo<Partial<Thought>>(() => {
    const s: Partial<Thought> = {};
    const p = params.get("prompt");
    const r = params.get("reply");
    if (p) s.promptId = p;
    if (r) s.replyToThoughtId = r;
    return s;
  }, [params]);

  const draft = useThoughtDraft(id, seed);
  const thought = useLive(async () => (draft.id ? db.getThought(draft.id) : undefined), [draft.id]);
  const songs = useLive(db.listSongs);

  const promptId = thought?.promptId ?? seed.promptId;
  const replyId = thought?.replyToThoughtId ?? seed.replyToThoughtId;
  const prompt = promptById(promptId);
  const replyTo = useLive(async () => (replyId ? db.getThought(replyId) : undefined), [replyId]);
  const inSongs = songs?.filter((s) => draft.id && s.thoughtIds.includes(draft.id)) ?? [];

  if (draft.missing) {
    return (
      <main className="screen">
        <TopBar onDone={() => goBack("thoughts")} />
        <p className="muted">This thought no longer exists.</p>
      </main>
    );
  }

  async function remove() {
    if (!draft.id) return goBack("today");
    if (!confirm("Delete this thought? It will also be removed from any songs.")) return;
    await db.deleteThought(draft.id);
    goBack("thoughts");
  }

  return (
    <main className="screen thought-screen">
      <TopBar
        title={id ? "Thought" : "New thought"}
        onDone={async () => {
          await draft.close();
          goBack(id ? "thoughts" : "today");
        }}
      />

      {prompt && (
        <blockquote className="context">
          <span className="eyebrow">Responding to</span>
          <p className="prompt-text small-prompt">{prompt.text}</p>
        </blockquote>
      )}
      {replyTo && (
        <blockquote className="context">
          <span className="eyebrow">Writing back to</span>
          <button className="thought-quote" onClick={() => navigate(`thought/${replyTo.id}`)}>
            {replyTo.text}
          </button>
        </blockquote>
      )}

      {(draft.loaded || !id) && (
        <ThoughtEditor
          draft={draft}
          autoFocus={!id}
          placeholder={prompt ? "Your response…" : replyTo ? "What does it spark now?" : "What's provoking you?"}
        />
      )}

      {thought && (
        <p className="small muted meta-line">
          Captured{" "}
          {new Date(thought.createdAt).toLocaleString(undefined, {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
        </p>
      )}

      {inSongs.length > 0 && (
        <section className="pinned-in">
          <h2 className="eyebrow">Pinned to</h2>
          <ul className="link-list">
            {inSongs.map((s) => (
              <li key={s.id}>
                <button className="btn-link" onClick={() => navigate(`song/${s.id}`)}>
                  {s.title || "Untitled"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {draft.id && (
        <div className="danger-zone">
          <button className="btn-danger" onClick={remove}>
            Delete thought
          </button>
        </div>
      )}
    </main>
  );
}

export function TopBar({ title, onDone, doneLabel = "Done" }: { title?: string; onDone: () => void; doneLabel?: string }) {
  return (
    <div className="top-bar">
      <span className="top-title">{title}</span>
      <button className="btn-text strong" onClick={onDone}>
        {doneLabel}
      </button>
    </div>
  );
}
