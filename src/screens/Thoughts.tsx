import { useState } from "react";
import { Spark } from "../components/Spark";
import { navigate, useLive } from "../hooks";
import * as db from "../lib/db";
import { promptById } from "../lib/prompts";
import type { Song, Thought } from "../types";

type Filter = "all" | "unpinned" | "prompt" | "audio" | "photo";

export function Thoughts({ params }: { params: URLSearchParams }) {
  const promptFilter = params.get("prompt");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const data = useLive(async () => {
    const [thoughts, songs, attachments] = await Promise.all([db.listThoughts(), db.listSongs(), db.listAttachments()]);
    return { thoughts: thoughts.filter((t) => !db.isEmptyThought(t)), songs, attachments };
  });

  if (!data) return <main className="screen" />;
  const { thoughts, songs, attachments } = data;
  const pinned = new Set(songs.flatMap((s) => s.thoughtIds));
  const kindsOf = (t: Thought) => new Set(attachments.filter((a) => a.thoughtId === t.id).map((a) => a.kind));
  const hasAudio = attachments.some((a) => a.kind === "audio");
  const hasPhoto = attachments.some((a) => a.kind === "photo");

  const q = query.trim().toLowerCase();
  const shown = thoughts.filter((t) => {
    if (promptFilter && t.promptId !== promptFilter) return false;
    if (filter === "unpinned" && pinned.has(t.id)) return false;
    if (filter === "prompt" && !t.promptId) return false;
    if (filter === "audio" && !kindsOf(t).has("audio")) return false;
    if (filter === "photo" && !kindsOf(t).has("photo")) return false;
    if (q && !`${t.text}\n${t.source ?? ""}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const filters: [Filter, string][] = [
    ["all", "All"],
    ["unpinned", "Not in a song"],
    ["prompt", "From a prompt"],
    ...(hasAudio ? ([["audio", "Has audio"]] as [Filter, string][]) : []),
    ...(hasPhoto ? ([["photo", "Has photo"]] as [Filter, string][]) : []),
  ];

  const prompt = promptById(promptFilter ?? undefined);

  return (
    <main className="screen">
      <h1 className="screen-title">Thoughts</h1>

      {prompt ? (
        <div className="filter-banner small">
          <span>
            Responses to “{prompt.text}”
          </span>
          <button className="btn-text" onClick={() => navigate("thoughts", { replace: true })}>
            Show all
          </button>
        </div>
      ) : (
        <>
          <label className="visually-hidden" htmlFor="thought-search">
            Search thoughts
          </label>
          <input
            id="thought-search"
            className="input search"
            type="search"
            placeholder="Search words or sources"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="chips" role="group" aria-label="Filter thoughts">
            {filters.map(([key, label]) => (
              <button key={key} className="chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {label}
              </button>
            ))}
          </div>
        </>
      )}

      {thoughts.length === 0 ? (
        <p className="empty">
          <Spark />
          Nothing captured yet. Whatever's on your mind, start with that.
        </p>
      ) : shown.length === 0 ? (
        <p className="empty">No thoughts match.</p>
      ) : (
        <ThoughtList thoughts={shown} songs={songs} />
      )}
    </main>
  );
}

/** What sparked a thought; sets the colour of its marker. */
function kindOf(t: Thought): "reply" | "prompt" | "found" | "own" {
  if (t.replyToThoughtId) return "reply";
  if (t.promptId) return "prompt";
  if (t.source) return "found";
  return "own";
}

export function ThoughtList({ thoughts, songs }: { thoughts: Thought[]; songs: Song[] }) {
  // Group by calendar month, keeping the order the thoughts arrived in.
  const groups: { label: string; items: Thought[] }[] = [];
  for (const t of thoughts) {
    const label = new Date(t.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(t);
    else groups.push({ label, items: [t] });
  }

  return (
    <>
      {groups.map((g) => (
        <section key={g.label} className="month">
          <h2 className="month-head">{g.label}</h2>
          <ul className="thought-list">
            {g.items.map((t) => {
              const count = songs.filter((s) => s.thoughtIds.includes(t.id)).length;
              return (
                <li key={t.id}>
                  <button className="thought-row" data-kind={kindOf(t)} onClick={() => navigate(`thought/${t.id}`)}>
                    <span className="thought-row-text">{t.text || "(no text)"}</span>
                    {t.source && <span className="source">{t.source}</span>}
                    <span className="thought-row-meta">
                      <span>{new Date(t.createdAt).toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}</span>
                      {t.promptId && <span className="tag">prompt</span>}
                      {t.replyToThoughtId && <span className="tag">wrote back</span>}
                      {count > 0 && <span className="tag tag-song">{count === 1 ? "in 1 song" : `in ${count} songs`}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
