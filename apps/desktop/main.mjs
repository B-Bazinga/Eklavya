import { BrowserWindow, app, globalShortcut, ipcMain, net, protocol, safeStorage, session, shell } from "electron";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, normalize, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HOME = "app://eklavya";
const SARVAM = ["https://api.sarvam.ai/*", "wss://api.sarvam.ai/*"];
const here = fileURLToPath(new URL(".", import.meta.url));
const pages = app.isPackaged ? join(process.resourcesPath, "studio") : join(here, "../studio/dist");
const POLICY = [
  "default-src 'self'", "script-src 'self' blob:", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:", "media-src 'self' blob:",
  "connect-src 'self' data: https://api.sarvam.ai wss://api.sarvam.ai https://mcp.exa.ai https://*.wikipedia.org https://commons.wikimedia.org https://upload.wikimedia.org", "base-uri 'self'", "form-action 'self'",
].join("; ");

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

// ---- the key ---------------------------------------------------------------
// Windows encrypts it for this user. The page can set it, but never read it.

const keyFile = () => join(app.getPath("userData"), "sarvam-key");
let key = "";

function loadKey() {
  try { if (existsSync(keyFile())) key = safeStorage.decryptString(readFileSync(keyFile())); } catch { key = ""; }
}
function saveKey(next) {
  if (!next) {
    rmSync(keyFile(), { force: true });
    key = "";
    return false;
  }
  if (!safeStorage.isEncryptionAvailable()) return false;
  writeFileSync(keyFile(), safeStorage.encryptString(next));
  key = next;
  return true;
}
const fromPage = (event) => event.senderFrame?.url.startsWith(`${HOME}/`);
ipcMain.handle("key:has", (event) => fromPage(event) && !!key);
ipcMain.handle("key:set", (event, next) => fromPage(event) && typeof next === "string" && next.length < 500 && saveKey(next.trim()));

// ---- the window ------------------------------------------------------------

let win = null;

function open() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 380, minHeight: 520, show: false, autoHideMenuBar: true, backgroundColor: "#fcfdfd", title: "Eklavya",
    icon: join(here, "build/icon.png"),
    webPreferences: { preload: join(here, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false },
  });
  if (!process.argv.includes("--hidden")) win.once("ready-to-show", () => win?.show());
  win.on("closed", () => { win = null; });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => { if (!url.startsWith(`${HOME}/`)) event.preventDefault(); });
  void win.loadURL(`${HOME}/learn.html`);
}

app.on("second-instance", () => {
  if (win?.isMinimized()) win.restore();
  win?.focus();
});
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => globalShortcut.unregisterAll());

/** The talk key works while another program is in front. If something else has it already, only the space key is left. */
function talkKey() {
  globalShortcut.register("Control+Shift+E", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    win.webContents.send("talk");
  });
}

void app.whenReady().then(() => {
  loadKey();
  protocol.handle("app", async (request) => {
    const file = normalize(join(pages, decodeURIComponent(new URL(request.url).pathname)));
    if (!file.startsWith(normalize(pages) + sep) || !existsSync(file)) return new Response("Not found", { status: 404 });
    const res = await net.fetch(pathToFileURL(file).href);
    const headers = new Headers(res.headers);
    headers.set("content-security-policy", POLICY);
    return new Response(res.body, { status: res.status, headers });
  });

  const { webRequest } = session.defaultSession;
  webRequest.onBeforeSendHeaders({ urls: SARVAM }, ({ requestHeaders, method }, done) => {
    if (key && method !== "OPTIONS") requestHeaders["api-subscription-key"] = key;
    done({ requestHeaders });
  });
  // Document AI does not answer pages, only programs. This is a program.
  webRequest.onHeadersReceived({ urls: ["https://api.sarvam.ai/*"] }, ({ responseHeaders = {}, method, statusLine }, done) => {
    const kept = Object.fromEntries(Object.entries(responseHeaders).filter(([name]) => !/^access-control-allow-/i.test(name)));
    done({
      responseHeaders: { ...kept, "access-control-allow-origin": [HOME], "access-control-allow-headers": ["*"], "access-control-allow-methods": ["GET, POST, OPTIONS"] },
      statusLine: method === "OPTIONS" ? "HTTP/1.1 204 No Content" : statusLine,
    });
  });
  const ours = (url) => url?.startsWith(`${HOME}/`) || url === HOME;
  session.defaultSession.setPermissionRequestHandler((_, permission, done, details) => done(permission === "media" && ours(details.requestingUrl) && !details.mediaTypes?.includes("video")));
  session.defaultSession.setPermissionCheckHandler((_, permission, origin) => permission === "media" && ours(origin));
  open();
  talkKey();
});
