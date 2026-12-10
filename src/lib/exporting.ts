import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { Attachment, Song, Thought } from "../types";
import type { Snapshot } from "./db";
import { promptById } from "./prompts";

export const BACKUP_FORMAT = "provoke-backup";
export const BACKUP_VERSION = 1;

// ---- naming ---------------------------------------------------------------

export function slugify(s: string, fallback = "untitled"): string {
  const slug = s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return slug || fallback;
}

const EXT: Record<string, string> = {
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/heic": "heic",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function extensionFor(mime: string): string {
  return EXT[mime.split(";")[0].trim()] ?? "bin";
}

function dateLabel(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

// ---- song writing sheet ---------------------------------------------------

/** Name used for a thought's attachment files inside a song export. */
function attachmentFileName(songSlug: string, thoughtIndex: number, attIndex: number, a: Attachment): string {
  return `${songSlug}-thought-${thoughtIndex + 1}-${a.kind}-${attIndex + 1}.${extensionFor(a.mimeType)}`;
}

/** The plain-text writing sheet for one song. Reads cleanly in any editor. */
export function songSheetText(song: Song, thoughts: Thought[], attachments: Attachment[] = []): string {
  const byId = new Map(thoughts.map((t) => [t.id, t]));
  const songSlug = slugify(song.title);
  const title = song.title.trim() || "Untitled";
  const lines: string[] = [];
  lines.push(title.toUpperCase());
  lines.push("=".repeat(Math.min(Math.max(title.length, 8), 60)));
  lines.push(`Exported ${dateLabel(new Date().toISOString())} from Lyric Sparks`);
  lines.push("");

  lines.push("SCRATCH");
  lines.push("-------");
  lines.push(song.scratch.trim() || "(nothing yet)");
  lines.push("");

  const pinned = song.thoughtIds.map((id) => byId.get(id)).filter((t): t is Thought => !!t);
  lines.push(`THOUGHTS (${pinned.length})`);
  lines.push("-".repeat(`THOUGHTS (${pinned.length})`.length));
  if (pinned.length === 0) lines.push("(none pinned yet)");

  pinned.forEach((t, i) => {
    lines.push("");
    const meta = [dateLabel(t.createdAt)];
    if (t.source?.trim()) meta.push(`from: ${t.source.trim()}`);
    lines.push(`${i + 1}. [${meta.join(" · ")}]`);
    const prompt = promptById(t.promptId);
    if (prompt) lines.push(`   In response to: "${prompt.text}"`);
    for (const l of (t.text.trim() || "(no text)").split("\n")) lines.push(`   ${l}`);
    const atts = t.attachmentIds
      .map((id) => attachments.find((a) => a.id === id))
      .filter((a): a is Attachment => !!a);
    atts.forEach((a, j) => lines.push(`   Attached: ${attachmentFileName(songSlug, i, j, a)}`));
  });

  lines.push("");
  return lines.join("\n");
}

/** The writing sheet plus any audio and photos on its pinned thoughts. */
export function songExportFiles(song: Song, thoughts: Thought[], attachments: Attachment[]): File[] {
  const songSlug = slugify(song.title);
  const files = [
    new File([songSheetText(song, thoughts, attachments)], `${songSlug}.txt`, { type: "text/plain" }),
  ];
  const byId = new Map(thoughts.map((t) => [t.id, t]));
  song.thoughtIds
    .map((id) => byId.get(id))
    .filter((t): t is Thought => !!t)
    .forEach((t, i) => {
      t.attachmentIds
        .map((id) => attachments.find((a) => a.id === id))
        .filter((a): a is Attachment => !!a)
        .forEach((a, j) => {
          files.push(new File([a.blob], attachmentFileName(songSlug, i, j, a), { type: a.mimeType }));
        });
    });
  return files;
}

// ---- full backup ----------------------------------------------------------

function thoughtsMarkdown(thoughts: Thought[], songs: Song[]): string {
  const sorted = [...thoughts].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const out = ["# Thoughts", ""];
  for (const t of sorted) {
    out.push(`## ${dateLabel(t.createdAt)}`);
    if (t.source?.trim()) out.push(`*From: ${t.source.trim()}*`);
    const prompt = promptById(t.promptId);
    if (prompt) out.push(`*In response to: ${prompt.text}*`);
    const inSongs = songs.filter((s) => s.thoughtIds.includes(t.id)).map((s) => s.title || "Untitled");
    if (inSongs.length) out.push(`*Pinned to: ${inSongs.join(", ")}*`);
    out.push("", t.text.trim() || "(no text)", "");
  }
  return out.join("\n");
}

type BackupData = {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  thoughts: Thought[];
  songs: Song[];
  attachments: (Omit<Attachment, "blob"> & { file: string })[];
  resurfacings: Snapshot["resurfacings"];
  meta: Snapshot["meta"];
};

/** Everything, as one zip: readable text for people plus data.json for restore. */
export async function buildBackup(s: Snapshot, now = new Date()): Promise<File> {
  const entries: Record<string, Uint8Array> = {};

  const attachments: BackupData["attachments"] = [];
  for (const a of s.attachments) {
    const file = `attachments/${a.id}.${extensionFor(a.mimeType)}`;
    entries[file] = new Uint8Array(await a.blob.arrayBuffer());
    const { blob: _blob, ...rest } = a;
    attachments.push({ ...rest, file });
  }

  const data: BackupData = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    thoughts: s.thoughts,
    songs: s.songs,
    attachments,
    resurfacings: s.resurfacings,
    meta: s.meta.filter((m) => m.key !== "lastBackupAt"),
  };

  entries["data.json"] = strToU8(JSON.stringify(data, null, 2));
  entries["thoughts.md"] = strToU8(thoughtsMarkdown(s.thoughts, s.songs));
  const usedNames = new Set<string>();
  for (const song of s.songs) {
    let name = slugify(song.title);
    for (let n = 2; usedNames.has(name); n++) name = `${slugify(song.title)}-${n}`;
    usedNames.add(name);
    entries[`songs/${name}.txt`] = strToU8(songSheetText(song, s.thoughts, s.attachments));
  }
  entries["README.txt"] = strToU8(
    [
      "Lyric Sparks backup",
      `Made ${now.toString()}`,
      "",
      "thoughts.md     every thought, oldest first",
      "songs/          one writing sheet per song",
      "attachments/    audio and photos",
      "data.json       used by Settings > Restore from a backup",
      "",
    ].join("\n"),
  );

  // Audio and images are already compressed; store them without recompressing.
  const zipInput: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
  for (const [k, v] of Object.entries(entries)) zipInput[k] = [v, { level: k.startsWith("attachments/") ? 0 : 6 }];
  const zipped = zipSync(zipInput);
  return new File([zipped], `lyric-sparks-backup-${stamp(now)}.zip`, { type: "application/zip" });
}

export class RestoreError extends Error {}

/** Read a backup zip back into a Snapshot. Throws RestoreError if it isn't one. */
export async function readBackup(file: Blob): Promise<Snapshot> {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new RestoreError("That file isn't a Lyric Sparks backup (it isn't a zip file).");
  }
  const raw = files["data.json"];
  if (!raw) throw new RestoreError("That zip doesn't contain a Lyric Sparks backup (no data.json).");

  let data: BackupData;
  try {
    data = JSON.parse(strFromU8(raw));
  } catch {
    throw new RestoreError("The backup's data.json is damaged and can't be read.");
  }
  if (data.format !== BACKUP_FORMAT) throw new RestoreError("That file isn't a Lyric Sparks backup.");
  if (data.version > BACKUP_VERSION) {
    throw new RestoreError("This backup was made by a newer version of Lyric Sparks. Update the app and try again.");
  }

  const attachments: Attachment[] = [];
  for (const a of data.attachments ?? []) {
    const bytes = files[a.file];
    if (!bytes) continue;
    const { file: _file, ...rest } = a;
    attachments.push({ ...rest, blob: new Blob([bytes], { type: a.mimeType }) });
  }

  return {
    thoughts: data.thoughts ?? [],
    songs: data.songs ?? [],
    attachments,
    resurfacings: data.resurfacings ?? [],
    meta: data.meta ?? [],
  };
}

// ---- getting files off the phone -----------------------------------------

export type ShareResult = "shared" | "downloaded" | "cancelled" | "blocked";

/**
 * Hand files to the iPhone share sheet (AirDrop, Save to Files, Mail…).
 * Falls back to ordinary downloads where file sharing isn't available.
 *
 * "blocked" means the browser refused because too long passed since the tap
 * (Safari requires the share to follow a tap closely). The caller should keep
 * the files and offer a second button that calls this again straight away.
 */
export async function shareOrDownload(files: File[], title: string): Promise<ShareResult> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files })) {
    try {
      await nav.share({ files, title });
      return "shared";
    } catch (e) {
      const name = (e as DOMException).name;
      if (name === "AbortError") return "cancelled";
      if (name === "NotAllowedError") return "blocked";
      // Anything else: fall through to downloading.
    }
  }
  for (const f of files) {
    const url = URL.createObjectURL(f);
    const a = document.createElement("a");
    a.href = url;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return "downloaded";
}
