import type { Wire, Route } from "@eklavya/engine";

/** What the shell of the Windows app offers. It is a small Rust program: it holds the key and makes the connections to Sarvam. */
type Channel = { onmessage: (m: unknown) => void };
type Tauri = {
  core: { invoke<T>(name: string, args?: Record<string, unknown> | ArrayBuffer, o?: { headers: Record<string, string> }): Promise<T>; Channel: new () => Channel };
  window: { getCurrentWindow(): { minimize(): Promise<void>; toggleMaximize(): Promise<void>; close(): Promise<void>; isMaximized(): Promise<boolean> } };
  event: { listen(name: string, f: () => void): Promise<() => void> };
};
declare global { interface Window { __TAURI__?: Tauri } }

type News = ArrayBuffer | { status?: number; type?: string; after?: string; end?: true; error?: string | null; open?: true; text?: string; closed?: true };
let last = 0;

function make({ core, event, window: win }: Tauri) {
  /** A `fetch` whose answer comes through the shell, piece by piece. */
  const call = async (path: string, init: RequestInit = {}): Promise<Response> => {
    const { signal, body, method = "GET" } = init;
    signal?.throwIfAborted();
    if (body instanceof FormData) {
      const form = new Response(body);
      const { status, text } = await core.invoke<{ status: number; text: string }>("upload", await form.arrayBuffer(), { headers: { "x-path": path, "x-kind": form.headers.get("content-type") ?? "" } });
      signal?.throwIfAborted();
      return new Response(text, { status });
    }
    const id = ++last;
    const pipe = new core.Channel();
    return new Promise((resolve, reject) => {
      let out: ReadableStreamDefaultController<Uint8Array> | null = null;
      const over = (error?: unknown) => {
        signal?.removeEventListener("abort", stop);
        if (error) { try { out?.error(error); } catch { /* It was closed already. */ } reject(error); }
        else { try { out?.close(); } catch { /* Nobody read it to its end. */ } }
        out = null;
      };
      const stop = () => { void core.invoke("stop", { id }); over(signal!.reason); };
      signal?.addEventListener("abort", stop);
      pipe.onmessage = (m) => {
        const news = m as News;
        if (news instanceof ArrayBuffer) return void out?.enqueue(new Uint8Array(news));
        if (news.end) return over(news.error ? new TypeError(news.error) : undefined);
        const stream = new ReadableStream<Uint8Array>({ start: (c) => { out = c; }, cancel: () => { out = null; void core.invoke("stop", { id }); } });
        resolve(new Response(stream, { status: news.status!, headers: { "content-type": news.type ?? "", "retry-after": news.after ?? "" } }));
      };
      core.invoke("call", { id, method, path, kind: body ? "application/json" : null, body: body ?? null, pipe }).catch((e) => over(new TypeError(String(e))));
    });
  };

  const socket = (path: string): Wire => {
    const id = ++last;
    const pipe = new core.Channel();
    let waiting: string[] = [];
    let busy = false;
    // While one batch is on its way the next is collected: that keeps the order, and saves calls.
    const send = async () => {
      if (busy) return;
      busy = true;
      while (waiting.length && line.readyState === 1) {
        const texts = waiting;
        waiting = [];
        await core.invoke("say", { id, texts }).catch(() => {});
      }
      busy = false;
    };
    const line: Wire = {
      readyState: 0, onopen: null, onmessage: null, onclose: null,
      send: (text) => { waiting.push(text); void send(); },
      close: () => {
        if (line.readyState > 1) return;
        // What was said before goes out first.
        const end = () => { line.readyState = 2; void core.invoke("hang_up", { id }); };
        const wait = () => (busy || waiting.length) && line.readyState === 1 ? setTimeout(wait, 5) : end();
        wait();
      },
    };
    pipe.onmessage = (m) => {
      const news = m as Exclude<News, ArrayBuffer>;
      if (news.open) { line.readyState = 1; line.onopen?.(); }
      else if (news.closed) { line.readyState = 3; line.onclose?.({ status: news.status ?? 0 }); }
      else if (news.text !== undefined) line.onmessage?.({ data: news.text });
    };
    core.invoke("socket", { id, path, pipe }).catch(() => { line.readyState = 3; line.onclose?.({ status: 0 }); });
    return line;
  };

  const route: Route = { http: "", ws: "", fetch: call, socket };
  return {
    route,
    window: win.getCurrentWindow(),
    hasKey: () => core.invoke<boolean>("has_key"),
    journal: (lines: string[]) => core.invoke<void>("journal", { lines }),
    forgetJournal: () => core.invoke<void>("forget_journal"),
    setKey: (key: string) => core.invoke<boolean>("set_key", { key }),
    /** The folder for downloads. */
    folder: () => core.invoke<string>("folder"),
    /** Windows asks for another one. Null when none was chosen. */
    chooseFolder: () => core.invoke<string | null>("choose_folder"),
    resetFolder: () => core.invoke<void>("reset_folder"),
    /** Shows a file that was saved, or the folder. */
    showFile: (path: string) => core.invoke<void>("show_file", { path }),
    /** Writes a file into that folder, in pieces, and answers with its path. */
    keep: async (dir: string, name: string, blob: Blob) => {
      const STEP = 4_000_000;
      const id = String(++last);
      let path = "";
      for (let at = 0; !path; at += STEP) {
        path = await core.invoke<string>("keep", await blob.slice(at, at + STEP).arrayBuffer(), { headers: { "x-id": id, "x-dir": encodeURIComponent(dir), "x-name": encodeURIComponent(name), "x-first": at ? "0" : "1", "x-last": at + STEP >= blob.size ? "1" : "0" } });
      }
      return path;
    },
    /** Calls back when the talk key was pressed anywhere in Windows. */
    onTalk: (f: () => void) => { const off = event.listen("talk", f); return () => void off.then((stop) => stop()); },
  };
}

export const desktop = window.__TAURI__ ? make(window.__TAURI__) : null;
