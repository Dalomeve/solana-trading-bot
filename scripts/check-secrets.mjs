import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();

const blockedPaths = [
  ".env",
  "config/rules.json"
];

const hardPatterns = [
  { name: "GitHub PAT", regex: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g },
  { name: "OpenAI key", regex: /\bsk-[A-Za-z0-9]{20,}\b/g },
  { name: "AWS access key", regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: "Private key block", regex: /-----BEGIN (?:RSA|EC|OPENSSH|DSA|PRIVATE) KEY-----/g }
];

const envSecretLine = /^([A-Z][A-Z0-9_]*(?:SECRET|TOKEN|API_KEY|PRIVATE_KEY|ACCESS_KEY)[A-Z0-9_]*)\s*=\s*(.+)$/;
const placeholderValue = /^(""|''|\s*|REPLACE(?:_WITH)?|<[^>]+>|YOUR_[A-Z0-9_]+|CHANGEME|EXAMPLE|DUMMY|TEST)$/i;

function getTrackedFiles() {
  const out = runGit("ls-files");
  return out.split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
}

function runGit(args) {
  const candidates = process.platform === "win32"
    ? ["git", "\"C:\\Program Files\\Git\\cmd\\git.exe\""]
    : ["git"];

  for (const bin of candidates) {
    try {
      return execSync(`${bin} ${args}`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      // Try next candidate
    }
  }
  throw new Error("Git executable not found. Install Git or add it to PATH.");
}

function isProbablyText(contentBuffer) {
  const sample = contentBuffer.subarray(0, Math.min(contentBuffer.length, 2000));
  return !sample.includes(0);
}

function normalizeValue(raw) {
  return raw.trim().replace(/^['\"]|['\"]$/g, "");
}

const findings = [];
const trackedFiles = getTrackedFiles();

for (const blocked of blockedPaths) {
  if (trackedFiles.includes(blocked)) {
    findings.push({ file: blocked, issue: `Blocked file is tracked: ${blocked}` });
  }
}

for (const relFile of trackedFiles) {
  if (relFile.startsWith("node_modules/") || relFile.startsWith(".git/")) continue;

  const absFile = path.join(repoRoot, relFile);
  let buf;
  try {
    buf = fs.readFileSync(absFile);
  } catch {
    continue;
  }

  if (!isProbablyText(buf)) continue;

  const content = buf.toString("utf8");

  for (const p of hardPatterns) {
    if (p.regex.test(content)) {
      findings.push({ file: relFile, issue: `Matched ${p.name}` });
    }
    p.regex.lastIndex = 0;
  }

  if (path.basename(relFile).startsWith(".env")) {
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const m = line.match(envSecretLine);
      if (!m) continue;
      const key = m[1];
      const value = normalizeValue(m[2]);

      if (placeholderValue.test(value)) continue;
      if (/^https?:\/\//i.test(value)) continue;
      if (value.length < 8) continue;

      findings.push({ file: relFile, issue: `Non-placeholder secret-like value for ${key} at line ${i + 1}` });
    }
  }
}

if (findings.length > 0) {
  console.error("Secret scan failed. Potential sensitive values detected:\n");
  for (const f of findings) {
    console.error(`- ${f.file}: ${f.issue}`);
  }
  process.exit(1);
}

console.log("Secret scan passed. No obvious sensitive values found in tracked files.");
