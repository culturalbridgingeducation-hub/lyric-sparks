import { useEffect, useRef, useState } from "react";
import { useLive } from "../hooks";
import * as db from "../lib/db";
import { buildBackup, readBackup, RestoreError, shareOrDownload } from "../lib/exporting";

export function Settings() {
  const lastBackup = useLive(() => db.getMeta<string>("lastBackupAt"));
  const counts = useLive(async () => {
    const [t, s] = await Promise.all([db.listThoughts(), db.listSongs()]);
    return { thoughts: t.filter((x) => !db.isEmptyThought(x)).length, songs: s.length };
  });
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [readyFile, setReadyFile] = useState<File | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  async function send(file: File) {
    const result = await shareOrDownload([file], "Lyric Sparks backup");
    if (result === "blocked") {
      // Building the zip took long enough that Safari no longer counts this as
      // following a tap. Keep the file and let a second tap share it at once.
      setReadyFile(file);
      setStatus("Backup ready. Tap “Send backup” to save it.");
      return;
    }
    setReadyFile(null);
    if (result === "cancelled") {
      setStatus("Backup not saved.");
      return;
    }
    await db.setMeta("lastBackupAt", new Date().toISOString());
    setStatus(result === "shared" ? "Backup sent." : "Backup downloaded.");
  }

  async function backUp() {
    setBusy(true);
    setStatus("Preparing backup…");
    try {
      const file = await buildBackup(await db.snapshot());
      await send(file);
    } catch (e) {
      setStatus(`Backup failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function restore(file: File) {
    setStatus("Reading backup…");
    try {
      const snap = await readBackup(file);
      const ok = confirm(
        `Replace everything on this phone with this backup?\n\n` +
          `The backup has ${snap.thoughts.length} thoughts and ${snap.songs.length} songs. ` +
          `Anything captured since it was made will be lost.`,
      );
      if (!ok) {
        setStatus("Restore cancelled.");
        return;
      }
      const lastBackupAt = await db.getMeta("lastBackupAt");
      await db.replaceAll(snap);
      if (lastBackupAt) await db.setMeta("lastBackupAt", lastBackupAt);
      setStatus(`Restored ${snap.thoughts.length} thoughts and ${snap.songs.length} songs.`);
    } catch (e) {
      setStatus(e instanceof RestoreError ? e.message : `Restore failed: ${(e as Error).message}`);
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function wipe() {
    if (!confirm("Delete every thought and song on this phone?")) return;
    if (!confirm("This cannot be undone. Delete everything?")) return;
    await db.deleteEverything();
    setStatus("Everything deleted.");
  }

  return (
    <main className="screen settings">
      <h1 className="screen-title">Settings</h1>

      <section className="settings-block" aria-labelledby="backup-heading">
        <h2 id="backup-heading">Backup</h2>
        <p className="small muted">
          {counts ? `${counts.thoughts} thoughts and ${counts.songs} songs on this phone. ` : ""}
          {lastBackup
            ? `Last backup ${new Date(lastBackup).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}.`
            : "Never backed up."}
        </p>
        <p className="small">
          One zip with everything: a readable file of all your thoughts, a writing sheet per song, and the data needed to
          restore. AirDrop it to your laptop or save it to Files.
        </p>
        <div className="row">
          {readyFile ? (
            <button className="btn" onClick={() => send(readyFile)}>
              Send backup
            </button>
          ) : (
            <button className="btn" onClick={backUp} disabled={busy}>
              Back up everything
            </button>
          )}
          <button className="btn-quiet" onClick={() => fileInput.current?.click()}>
            Restore from a backup
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".zip,application/zip"
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])}
          />
        </div>
        <p className="small status" aria-live="polite">
          {status}
        </p>
      </section>

      <section className="settings-block" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading">Where your words live</h2>
        <p className="small">
          Only on this phone. Nothing is sent anywhere unless you export it. If you clear Safari's website data or delete
          the app from your home screen, your thoughts go with it, so back up now and then.
        </p>
        {persisted === false && (
          <p className="small muted">
            Storage isn't marked as permanent yet. Adding Lyric Sparks to your home screen helps the phone keep it.
          </p>
        )}
      </section>

      <section className="settings-block" aria-labelledby="install-heading">
        <h2 id="install-heading">On your home screen</h2>
        <p className="small">
          In Safari, tap the Share button, then “Add to Home Screen”. Lyric Sparks then opens full-screen and works with no
          connection.
        </p>
      </section>

      <section className="settings-block danger-zone" aria-labelledby="danger-heading">
        <h2 id="danger-heading">Start over</h2>
        <button className="btn-danger" onClick={wipe}>
          Delete everything
        </button>
      </section>
    </main>
  );
}
