import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import * as db from "./db";
import { buildBackup, readBackup, RestoreError, songSheetText } from "./exporting";

beforeEach(async () => {
  await db._resetForTests();
  await db.deleteEverything();
});

describe("thoughts and songs", () => {
  it("saves and updates a thought", async () => {
    const t = await db.createThought({ text: "first" });
    await db.updateThought(t.id, { text: "first, edited", source: "a conversation" });
    const got = await db.getThought(t.id);
    expect(got?.text).toBe("first, edited");
    expect(got?.source).toBe("a conversation");
  });

  it("pins one thought to two songs and reorders within a song", async () => {
    const a = await db.createThought({ text: "a" });
    const b = await db.createThought({ text: "b" });
    const s1 = await db.createSong("One");
    const s2 = await db.createSong("Two");
    await db.setPinned(s1.id, a.id, true);
    await db.setPinned(s1.id, b.id, true);
    await db.setPinned(s2.id, a.id, true);
    await db.setPinned(s2.id, a.id, true); // pinning twice is a no-op
    expect((await db.getSong(s1.id))?.thoughtIds).toEqual([a.id, b.id]);
    expect((await db.getSong(s2.id))?.thoughtIds).toEqual([a.id]);

    await db.moveInSong(s1.id, b.id, -1);
    expect((await db.getSong(s1.id))?.thoughtIds).toEqual([b.id, a.id]);
    await db.moveInSong(s1.id, b.id, -1); // already first: no change
    expect((await db.getSong(s1.id))?.thoughtIds).toEqual([b.id, a.id]);
  });

  it("unpins a deleted thought from every song", async () => {
    const a = await db.createThought({ text: "a" });
    const s = await db.createSong("One");
    await db.setPinned(s.id, a.id, true);
    await db.deleteThought(a.id);
    expect((await db.getSong(s.id))?.thoughtIds).toEqual([]);
  });
});

describe("song writing sheet", () => {
  it("lists scratch lines then pinned thoughts in order, with sources", () => {
    const t1 = { id: "1", createdAt: "2026-12-01T12:00:00Z", updatedAt: "", text: "the porch light\nleft on", source: "Dad", attachmentIds: [] };
    const t2 = { id: "2", createdAt: "2026-12-02T12:00:00Z", updatedAt: "", text: "second", attachmentIds: [], promptId: "p001" };
    const song = { id: "s", title: "Porch Light", createdAt: "", updatedAt: "", thoughtIds: ["2", "1"], scratch: "hold the door" };
    const text = songSheetText(song, [t1, t2]);
    expect(text).toContain("PORCH LIGHT");
    expect(text).toContain("hold the door");
    expect(text.indexOf("second")).toBeLessThan(text.indexOf("the porch light"));
    expect(text).toContain("from: Dad");
    expect(text).toContain("   left on");
    expect(text).toContain("In response to: \"What do you believe mainly because");
  });
});

describe("backup and restore", () => {
  it("round-trips thoughts, songs, attachments and history", async () => {
    const t = await db.createThought({ text: "keep me", source: "a book" });
    const s = await db.createSong("Keeper");
    await db.setPinned(s.id, t.id, true);
    await db.updateSong(s.id, { scratch: "rough line" });
    await db.putResurfacing({ date: "2026-12-30", thoughtId: t.id, dismissed: true });
    await db.setMeta("lastBackupAt", "2026-12-01T00:00:00Z");

    const before = await db.snapshot();
    // Add an attachment directly, as Phase 2 will.
    const audio = { id: "att1", thoughtId: t.id, kind: "audio" as const, blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: "audio/mp4" }), mimeType: "audio/mp4", durationSeconds: 2, createdAt: t.createdAt };
    before.attachments.push(audio);
    before.thoughts[0].attachmentIds = ["att1"];

    const file = await buildBackup(before, new Date(2026, 11, 31, 9, 5));
    expect(file.name).toBe("lyric-sparks-backup-2026-12-31-0905.zip");

    await db.deleteEverything();
    expect(await db.listThoughts()).toEqual([]);

    const restored = await readBackup(file);
    await db.replaceAll(restored);

    const thoughts = await db.listThoughts();
    expect(thoughts).toHaveLength(1);
    expect(thoughts[0].text).toBe("keep me");
    expect(thoughts[0].source).toBe("a book");
    const songs = await db.listSongs();
    expect(songs[0].thoughtIds).toEqual([t.id]);
    expect(songs[0].scratch).toBe("rough line");
    expect(await db.listResurfacings()).toEqual([{ date: "2026-12-30", thoughtId: t.id, dismissed: true }]);
    const atts = await db.listAttachments();
    expect(atts).toHaveLength(1);
    expect(new Uint8Array(await atts[0].blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));
    // The backup date belongs to the phone, not to the backup file.
    expect(await db.getMeta("lastBackupAt")).toBeUndefined();
  });

  it("refuses a file that isn't a backup", async () => {
    await expect(readBackup(new Blob(["hello"]))).rejects.toBeInstanceOf(RestoreError);
  });
});
