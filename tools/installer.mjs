// Builds the Windows installer. It needs Rust and the C++ tools of Visual Studio.
// The name stays the same for every version, because the site links to it.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const desktop = `${root}apps/desktop`;
const run = (cwd, ...args) => { if (spawnSync(process.execPath, args, { cwd, stdio: "inherit" }).status) process.exit(1); };

run(root, "node_modules/vite/bin/vite.js", "build", "apps/studio", "--mode", "app");
run(desktop, "node_modules/@tauri-apps/cli/tauri.js", "build");
const { version } = JSON.parse(readFileSync(`${desktop}/package.json`, "utf8"));
const out = `${desktop}/release/Eklavya-Setup.exe`;
mkdirSync(`${desktop}/release`, { recursive: true });
rmSync(out, { force: true });
copyFileSync(`${desktop}/src-tauri/target/release/bundle/nsis/Eklavya_${version}_x64-setup.exe`, out);
console.log(`${out}: ${(statSync(out).size / 1e6).toFixed(1)} MB`);
