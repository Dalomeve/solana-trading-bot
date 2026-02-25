import { execSync } from "node:child_process";

const candidates = process.platform === "win32"
  ? ["git", "\"C:\\Program Files\\Git\\cmd\\git.exe\""]
  : ["git"];

let ok = false;
for (const bin of candidates) {
  try {
    execSync(`${bin} config core.hooksPath .githooks`, { stdio: "inherit" });
    ok = true;
    break;
  } catch {
    // try next
  }
}

if (!ok) {
  console.error("Failed to set core.hooksPath. Ensure Git is installed and available.");
  process.exit(1);
}

console.log("Git hooks path configured: .githooks");
