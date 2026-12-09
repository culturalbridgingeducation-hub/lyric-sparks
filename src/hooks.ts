import { useCallback, useEffect, useRef, useState } from "react";
import * as db from "./lib/db";
import { localDateKey, msUntilNextMidnight } from "./lib/days";
import type { Thought } from "./types";

/** Run an async query and re-run it whenever stored data changes. */
export function useLive<T>(query: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    let alive = true;
    const run = () => query().then((v) => alive && setValue(v));
    run();
    const unsub = db.subscribe(run);
    return () => {
      alive = false;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

/** Today's local date key. Rolls over at local midnight, even if the app stays open. */
export function useToday(): string {
  const [today, setToday] = useState(() => localDateKey(new Date()));
  useEffect(() => {
    const check = () => setToday(localDateKey(new Date()));
    let timer: number;
    const schedule = () => {
      timer = window.setTimeout(() => {
        check();
        schedule();
      }, msUntilNextMidnight(new Date()) + 1000);
    };
    schedule();
    // Timers pause while the phone sleeps, so re-check whenever the app comes back.
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
    };
  }, []);
  return today;
}

// ---- hash routing ---------------------------------------------------------

export type Route = { path: string[]; params: URLSearchParams };

function parseHash(): Route {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [p, q = ""] = raw.split("?");
  return { path: p.split("/").filter(Boolean), params: new URLSearchParams(q) };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

/** How many screens deep we've pushed inside the app since it opened. */
let depth = 0;

/** Open a screen. Use `replace` for tab switches so they don't pile up history. */
export function navigate(to: string, opts: { replace?: boolean } = {}) {
  const hash = `#/${to.replace(/^\//, "")}`;
  if (opts.replace) {
    window.location.replace(hash);
  } else {
    depth++;
    window.location.hash = hash;
  }
}

/** Go back inside the app, or to `fallback` if this screen was opened directly. */
export function goBack(fallback: string) {
  if (depth > 0) {
    depth--;
    window.history.back();
  } else {
    navigate(fallback, { replace: true });
  }
}

// ---- autosaving thought editor -------------------------------------------

const SAVE_DELAY = 400;

/**
 * Holds one thought being written. Nothing is created until the first
 * character; after that every change is saved shortly after typing stops,
 * and immediately if the app is hidden or closed. A thought left empty is
 * removed when the editor closes.
 */
export function useThoughtDraft(existingId: string | null, seed: Partial<Thought> = {}) {
  const [id, setId] = useState<string | null>(existingId);
  const [text, setText] = useState("");
  const [source, setSource] = useState("");
  const [loaded, setLoaded] = useState(existingId === null);
  const [status, setStatus] = useState<"idle" | "pending" | "saved">("idle");
  const [missing, setMissing] = useState(false);

  const idRef = useRef<string | null>(existingId);
  const latest = useRef({ text: "", source: "" });
  const dirty = useRef(false);
  const timer = useRef<number>();
  const creating = useRef<Promise<string> | null>(null);
  const seedRef = useRef(seed);
  seedRef.current = seed;

  useEffect(() => {
    if (!existingId) return;
    db.getThought(existingId).then((t) => {
      if (!t) {
        setMissing(true);
        return;
      }
      latest.current = { text: t.text, source: t.source ?? "" };
      setText(t.text);
      setSource(t.source ?? "");
      setLoaded(true);
    });
  }, [existingId]);

  const ensureId = useCallback(async (): Promise<string> => {
    if (idRef.current) return idRef.current;
    if (!creating.current) {
      creating.current = db
        .createThought({ ...seedRef.current, text: latest.current.text, source: latest.current.source || undefined })
        .then((t) => {
          idRef.current = t.id;
          setId(t.id);
          return t.id;
        });
    }
    return creating.current;
  }, []);

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    const tid = await ensureId();
    await db.updateThought(tid, { text: latest.current.text, source: latest.current.source || undefined });
    setStatus("saved");
  }, [ensureId]);

  const change = useCallback(
    (field: "text" | "source", value: string) => {
      latest.current = { ...latest.current, [field]: value };
      if (field === "text") setText(value);
      else setSource(value);
      dirty.current = true;
      setStatus("pending");
      if (!idRef.current) ensureId();
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, SAVE_DELAY);
    },
    [ensureId, flush],
  );

  /** Save now; if nothing was written, remove the empty thought. */
  const close = useCallback(async () => {
    await flush();
    const tid = idRef.current;
    if (!tid) return;
    const t = await db.getThought(tid);
    if (t && db.isEmptyThought(t)) await db.deleteThought(tid);
  }, [flush]);

  /** Close this thought and start a fresh blank one in the same editor. */
  const reset = useCallback(async () => {
    await close();
    idRef.current = null;
    creating.current = null;
    latest.current = { text: "", source: "" };
    setId(null);
    setText("");
    setSource("");
    setStatus("idle");
  }, [close]);

  // Save when the app is hidden (switched away, locked, closed) and on unmount.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      close();
    };
  }, [flush, close]);

  return { id, text, source, loaded, status, missing, change, ensureId, flush, close, reset };
}

/** Grow a textarea to fit its content. */
export function useAutoGrow(value: string) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return ref;
}
