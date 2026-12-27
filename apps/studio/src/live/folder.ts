import { desktop } from "./desktop";
import { nameOf } from "./about";

/** Where downloads go. In the Windows app this is a real folder. In a browser it is the one the student chose, or else its own downloads. */
type Picked = FileSystemDirectoryHandle & { queryPermission(o: { mode: "readwrite" }): Promise<PermissionState>; requestPermission(o: { mode: "readwrite" }): Promise<PermissionState> };
type Picker = (o: { id: string; mode: "readwrite"; startIn: string }) => Promise<Picked>;
const picker = (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker?.bind(window);

export type Saved = { name: string; /** The folder, as far as it is known. */ where: string; show?: () => void; at: number };

/** Its own small database: a folder cannot be written into a backup. */
const box = <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  const o = indexedDB.open("eklavya-folder", 1);
  o.onupgradeneeded = () => o.result.createObjectStore("folder");
  o.onerror = () => reject(o.error);
  o.onsuccess = () => {
    const r = f(o.result.transaction("folder", mode).objectStore("folder"));
    r.onsuccess = () => { resolve(r.result); o.result.close(); };
    r.onerror = () => { reject(r.error); o.result.close(); };
  };
});

const listeners = new Set<() => void>();
let last: Saved | null = null;
let chosen: Picked | null | undefined;
const mine = async () => (chosen === undefined ? (chosen = (await box<Picked | undefined>("readonly", (s) => s.get("chosen")).catch(() => undefined)) ?? null) : chosen);

function byBrowser(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

async function free(dir: FileSystemDirectoryHandle, name: string) {
  const [, stem = name, end = ""] = /^(.*?)(\.[^.]+)?$/.exec(name) ?? [];
  for (let n = 1; ; n++) {
    const now = n === 1 ? name : `${stem} (${n})${end}`;
    if (!(await dir.getFileHandle(now).then(() => true, () => false))) return now;
  }
}

export const folder = {
  canChoose: !!desktop || !!picker,
  subscribe: (f: () => void) => { listeners.add(f); return () => void listeners.delete(f); },
  /** What was saved last. */
  last: () => last,
  forget() { last = null; listeners.forEach((f) => f()); },
  /** Its name, for the settings. */
  async where(): Promise<string> { return desktop ? desktop.folder() : (await mine())?.name ?? ""; },
  /** Asks for another one. Answers with false when nothing was chosen. */
  async choose(): Promise<boolean> {
    if (desktop) return !!(await desktop.chooseFolder());
    const dir = await picker?.({ id: "eklavya", mode: "readwrite", startIn: "documents" }).catch(() => null);
    if (!dir) return false;
    chosen = dir;
    await box("readwrite", (s) => s.put(dir, "chosen"));
    return true;
  },
  async reset() {
    if (desktop) return desktop.resetFolder();
    chosen = null;
    await box("readwrite", (s) => s.delete("chosen"));
  },
  open: desktop ? () => void desktop!.showFile("") : undefined,
  /** Saves a file into the folder of its session. */
  async save(name: string, blob: Blob, inside = ""): Promise<void> {
    const clean = nameOf(name, 170);
    if (desktop) {
      const path = await desktop.keep(inside, clean, blob);
      last = { name: path.split(/[\\/]/).at(-1)!, where: path.split(/[\\/]/).slice(0, -1).join("\\"), show: () => void desktop!.showFile(path), at: Date.now() };
    } else {
      let dir: FileSystemDirectoryHandle | null = await mine();
      if (dir && (await (dir as Picked).queryPermission({ mode: "readwrite" })) !== "granted" && (await (dir as Picked).requestPermission({ mode: "readwrite" }).catch(() => "denied")) !== "granted") dir = null;
      if (!dir) { byBrowser(clean, blob); last = { name: clean, where: "", at: Date.now() }; }
      else {
        const names = [dir.name];
        for (const part of inside.split("/").filter(Boolean)) { dir = await dir.getDirectoryHandle(nameOf(part), { create: true }); names.push(dir.name); }
        const own = await free(dir, clean);
        const out = await (await dir.getFileHandle(own, { create: true })).createWritable();
        await out.write(blob);
        await out.close();
        last = { name: own, where: names.join(" / "), at: Date.now() };
      }
    }
    listeners.forEach((f) => f());
  },
};
