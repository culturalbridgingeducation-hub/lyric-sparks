/**
 * All reads and writes go through this module. Swap it out for a native
 * store or a sync layer later without touching the screens.
 */
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Attachment, Resurfacing, Song, Thought } from "../types";

interface ProvokeDB extends DBSchema {
  thoughts: { key: string; value: Thought; indexes: { createdAt: string } };
  songs: { key: string; value: Song; indexes: { updatedAt: string } };
  attachments: { key: string; value: Attachment; indexes: { thoughtId: string } };
  resurfacings: { key: string; value: Resurfacing };
  meta: { key: string; value: { key: string; value: unknown } };
}

const DB_NAME = "provoke";
let dbPromise: Promise<IDBPDatabase<ProvokeDB>> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = openDB<ProvokeDB>(DB_NAME, 1, {
      upgrade(d) {
        d.createObjectStore("thoughts", { keyPath: "id" }).createIndex("createdAt", "createdAt");
        d.createObjectStore("songs", { keyPath: "id" }).createIndex("updatedAt", "updatedAt");
        d.createObjectStore("attachments", { keyPath: "id" }).createIndex("thoughtId", "thoughtId");
        d.createObjectStore("resurfacings", { keyPath: "date" });
        d.createObjectStore("meta", { keyPath: "key" });
      },
    });
  }
  return dbPromise;
}

/** Test helper: forget the open connection so a fresh database can be used. */
export async function _resetForTests() {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}

// ---- change notifications -------------------------------------------------

type Listener = () => void;
const listeners = new Set<Listener>();
export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function changed() {
  listeners.forEach((fn) => fn());
}

// ---- ids & time -----------------------------------------------------------

export function newId(): string {
  return crypto.randomUUID();
}
const nowIso = () => new Date().toISOString();

// ---- thoughts -------------------------------------------------------------

export async function listThoughts(): Promise<Thought[]> {
  const all = await (await db()).getAll("thoughts");
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getThought(id: string): Promise<Thought | undefined> {
  return (await db()).get("thoughts", id);
}

export async function createThought(fields: Partial<Thought> = {}): Promise<Thought> {
  const t: Thought = {
    id: newId(),
    createdAt: nowIso(),
    updatedAt: nowIso(),
    text: "",
    attachmentIds: [],
    ...fields,
  };
  await (await db()).put("thoughts", t);
  changed();
  return t;
}

export async function updateThought(id: string, patch: Partial<Thought>): Promise<void> {
  const d = await db();
  const tx = d.transaction("thoughts", "readwrite");
  const t = await tx.store.get(id);
  if (!t) return tx.done;
  await tx.store.put({ ...t, ...patch, id, updatedAt: nowIso() });
  await tx.done;
  changed();
}

/** Deletes a thought, its attachments, and unpins it from every song. */
export async function deleteThought(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(["thoughts", "songs", "attachments"], "readwrite");
  await tx.objectStore("thoughts").delete(id);
  const atts = await tx.objectStore("attachments").index("thoughtId").getAllKeys(id);
  for (const k of atts) await tx.objectStore("attachments").delete(k);
  for (const s of await tx.objectStore("songs").getAll()) {
    if (s.thoughtIds.includes(id)) {
      await tx.objectStore("songs").put({ ...s, thoughtIds: s.thoughtIds.filter((x) => x !== id) });
    }
  }
  await tx.done;
  changed();
}

/** A thought with no words and nothing attached is not worth keeping. */
export function isEmptyThought(t: Thought): boolean {
  return t.text.trim() === "" && (t.source ?? "").trim() === "" && t.attachmentIds.length === 0;
}

// ---- attachments ----------------------------------------------------------

export async function listAttachments(): Promise<Attachment[]> {
  return (await db()).getAll("attachments");
}

// ---- songs ----------------------------------------------------------------

export async function listSongs(): Promise<Song[]> {
  const all = await (await db()).getAll("songs");
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getSong(id: string): Promise<Song | undefined> {
  return (await db()).get("songs", id);
}

export async function createSong(title = ""): Promise<Song> {
  const s: Song = { id: newId(), title, createdAt: nowIso(), updatedAt: nowIso(), thoughtIds: [], scratch: "" };
  await (await db()).put("songs", s);
  changed();
  return s;
}

export async function updateSong(id: string, patch: Partial<Song>): Promise<void> {
  const d = await db();
  const tx = d.transaction("songs", "readwrite");
  const s = await tx.store.get(id);
  if (!s) return tx.done;
  await tx.store.put({ ...s, ...patch, id, updatedAt: nowIso() });
  await tx.done;
  changed();
}

export async function deleteSong(id: string): Promise<void> {
  await (await db()).delete("songs", id);
  changed();
}

export async function setPinned(songId: string, thoughtId: string, pinned: boolean): Promise<void> {
  const s = await getSong(songId);
  if (!s) return;
  const has = s.thoughtIds.includes(thoughtId);
  if (pinned && !has) await updateSong(songId, { thoughtIds: [...s.thoughtIds, thoughtId] });
  if (!pinned && has) await updateSong(songId, { thoughtIds: s.thoughtIds.filter((x) => x !== thoughtId) });
}

export async function moveInSong(songId: string, thoughtId: string, delta: -1 | 1): Promise<void> {
  const s = await getSong(songId);
  if (!s) return;
  const ids = [...s.thoughtIds];
  const i = ids.indexOf(thoughtId);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await updateSong(songId, { thoughtIds: ids });
}

// ---- resurfacing ----------------------------------------------------------

export async function listResurfacings(): Promise<Resurfacing[]> {
  return (await db()).getAll("resurfacings");
}

export async function putResurfacing(r: Resurfacing): Promise<void> {
  await (await db()).put("resurfacings", r);
  changed();
}

// ---- meta -----------------------------------------------------------------

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get("meta", key))?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await (await db()).put("meta", { key, value });
  changed();
}

// ---- whole-database operations (backup / restore / delete) ---------------

export type Snapshot = {
  thoughts: Thought[];
  songs: Song[];
  attachments: Attachment[];
  resurfacings: Resurfacing[];
  meta: { key: string; value: unknown }[];
};

export async function snapshot(): Promise<Snapshot> {
  const d = await db();
  return {
    thoughts: await d.getAll("thoughts"),
    songs: await d.getAll("songs"),
    attachments: await d.getAll("attachments"),
    resurfacings: await d.getAll("resurfacings"),
    meta: await d.getAll("meta"),
  };
}

/** Replace everything with the given snapshot, in one transaction. */
export async function replaceAll(s: Snapshot): Promise<void> {
  const d = await db();
  const stores = ["thoughts", "songs", "attachments", "resurfacings", "meta"] as const;
  const tx = d.transaction(stores, "readwrite");
  for (const name of stores) await tx.objectStore(name).clear();
  for (const t of s.thoughts) await tx.objectStore("thoughts").put(t);
  for (const x of s.songs) await tx.objectStore("songs").put(x);
  for (const a of s.attachments) await tx.objectStore("attachments").put(a);
  for (const r of s.resurfacings) await tx.objectStore("resurfacings").put(r);
  for (const m of s.meta) await tx.objectStore("meta").put(m);
  await tx.done;
  changed();
}

export async function deleteEverything(): Promise<void> {
  await replaceAll({ thoughts: [], songs: [], attachments: [], resurfacings: [], meta: [] });
}
