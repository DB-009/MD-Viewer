import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";

const cargoBin = path.join(os.homedir(), ".cargo", "bin");
const pathKey = process.env.Path !== undefined ? "Path" : "PATH";
process.env[pathKey] = `${cargoBin}${path.delimiter}${process.env[pathKey] ?? ""}`;

const child = spawn("npx", ["tauri", "dev"], {
  stdio: "inherit",
  shell: true,
  env: process.env,
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
