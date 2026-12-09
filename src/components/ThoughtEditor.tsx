import { useState } from "react";
import { useAutoGrow, type useThoughtDraft } from "../hooks";
import { PinSheet } from "./PinSheet";

type Draft = ReturnType<typeof useThoughtDraft>;

/**
 * The writing surface for one thought: the text, where it came from, and
 * pinning. `compact` hides the extras until something has been written.
 */
export function ThoughtEditor({
  draft,
  placeholder = "What's provoking you?",
  compact = false,
  autoFocus = false,
  label = "Thought",
}: {
  draft: Draft;
  placeholder?: string;
  compact?: boolean;
  autoFocus?: boolean;
  label?: string;
}) {
  const ref = useAutoGrow(draft.text);
  const [pinning, setPinning] = useState<string | null>(null);
  const started = draft.text.length > 0 || draft.source.length > 0 || draft.id !== null;
  const fieldId = `thought-${draft.id ?? "new"}`;

  async function openPin() {
    const id = await draft.ensureId();
    await draft.flush();
    setPinning(id);
  }

  return (
    <div className="editor">
      <label className="visually-hidden" htmlFor={fieldId}>
        {label}
      </label>
      <textarea
        id={fieldId}
        ref={ref}
        className="thought-input"
        placeholder={placeholder}
        value={draft.text}
        onChange={(e) => draft.change("text", e.target.value)}
        rows={compact ? 2 : 4}
        autoFocus={autoFocus}
        autoCapitalize="sentences"
        spellCheck
      />
      {(!compact || started) && (
        <>
          <label className="source-field">
            <span className="small muted">Where's this from?</span>
            <input
              className="input"
              placeholder="A book, a person, a song, a conversation…"
              value={draft.source}
              onChange={(e) => draft.change("source", e.target.value)}
              autoComplete="off"
            />
          </label>
          <div className="editor-actions">
            <button className="btn-quiet" type="button" onClick={openPin} disabled={!draft.text.trim() && !draft.source.trim()}>
              Pin to song
            </button>
            <span className="save-state small muted" aria-live="polite">
              {draft.status === "saved" ? "Saved" : draft.status === "pending" ? "Saving…" : ""}
            </span>
          </div>
        </>
      )}
      {pinning && <PinSheet thoughtId={pinning} onClose={() => setPinning(null)} />}
    </div>
  );
}
