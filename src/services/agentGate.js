import { spawn } from "child_process";
import path from "path";

function toBool(v, fallback = false) {
  if (v === undefined || v === null || v === "") return fallback;
  return String(v).toLowerCase() === "true";
}

function toNum(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export class AgentGateService {
  constructor({
    enabled = false,
    pythonBin = "python",
    agentProjectDir = path.resolve(process.cwd(), ".."),
    minConfidence = 0.6,
    timeoutMs = 70_000,
    cacheMs = 30_000,
    failOpen = false,
    logger
  }) {
    this.enabled = Boolean(enabled);
    this.pythonBin = pythonBin;
    this.agentProjectDir = agentProjectDir;
    this.minConfidence = minConfidence;
    this.timeoutMs = timeoutMs;
    this.cacheMs = cacheMs;
    this.failOpen = failOpen;
    this.logger = logger;
    this.cache = new Map();
    this.status = {
      enabled: this.enabled,
      minConfidence: this.minConfidence,
      timeoutMs: this.timeoutMs,
      cacheMs: this.cacheMs,
      failOpen: this.failOpen,
      chatRuns: 0,
      lastChatAt: null,
      lastChatError: null,
      lastRunAt: null,
      lastDecision: null,
      lastError: null,
      runs: 0,
      allows: 0,
      blocks: 0
    };
  }

  getStatus() {
    return {
      ...this.status,
      cacheSize: this.cache.size
    };
  }

  async evaluateMint(mint, context = {}) {
    if (!this.enabled) {
      return { allow: true, reason: "agent gate disabled", decision: null };
    }

    const cacheKey = String(mint || "").trim();
    if (!cacheKey) {
      return { allow: false, reason: "empty mint", decision: null };
    }
    const now = Date.now();
    const cached = this.cache.get(cacheKey);
    if (cached && now - cached.ts <= this.cacheMs) {
      return cached.result;
    }

    try {
      const out = await this._runAgent(cacheKey);
      const decision = out?.decision ?? null;
      const side = String(decision?.side ?? "").toLowerCase();
      const confidence = toNum(decision?.confidence, 0);
      let allow = false;
      let reason = "agent decision unavailable";
      if (side === "long" && confidence >= this.minConfidence) {
        allow = true;
        reason = `allowed by agent (${side}, confidence=${confidence.toFixed(3)})`;
      } else {
        allow = false;
        reason = `blocked by agent (${side || "unknown"}, confidence=${confidence.toFixed(3)})`;
      }

      const result = {
        allow,
        reason,
        decision: {
          ...decision,
          decision_engine: out?.decision_engine ?? null,
          decision_note: out?.decision_note ?? null,
          orchestrator: out?.orchestrator ?? null,
          context
        }
      };
      this.cache.set(cacheKey, { ts: now, result });
      this._updateStatusAfterRun(result, null);
      return result;
    } catch (error) {
      const message = String(error?.message ?? error);
      const allow = this.failOpen;
      const result = {
        allow,
        reason: allow ? `agent error (fail-open): ${message}` : `agent error: ${message}`,
        decision: null
      };
      this._updateStatusAfterRun(result, message);
      return result;
    }
  }

  async chat(message, token = "", options = {}) {
    const text = String(message || "").trim();
    if (!text) return { ok: false, error: "empty message", reply: "" };
    const context =
      options && typeof options === "object" && options.context && typeof options.context === "object"
        ? options.context
        : null;
    try {
      const out = await this._runAgentChat(text, token, context);
      this.status.chatRuns += 1;
      this.status.lastChatAt = new Date().toISOString();
      this.status.lastChatError = null;
      return out && typeof out === "object"
        ? out
        : { ok: true, reply: String(out || "") };
    } catch (error) {
      const msg = String(error?.message ?? error);
      this.status.chatRuns += 1;
      this.status.lastChatAt = new Date().toISOString();
      this.status.lastChatError = msg;
      return { ok: false, error: msg, reply: `Agent chat error: ${msg}` };
    }
  }

  _updateStatusAfterRun(result, errorMessage) {
    this.status.runs += 1;
    this.status.lastRunAt = new Date().toISOString();
    this.status.lastDecision = result?.decision ?? null;
    this.status.lastError = errorMessage || null;
    if (result?.allow) this.status.allows += 1;
    else this.status.blocks += 1;
  }

  _runAgent(mint) {
    const args = ["-m", "agent.main", "--token", mint, "--json"];
    return new Promise((resolve, reject) => {
      const child = spawn(this.pythonBin, args, {
        cwd: this.agentProjectDir,
        env: {
          ...process.env,
          PYTHONUTF8: "1",
          PYTHONIOENCODING: "utf-8"
        },
        stdio: ["ignore", "pipe", "pipe"]
      });

      let stdout = "";
      let stderr = "";
      const timer = setTimeout(() => {
        try {
          child.kill("SIGTERM");
        } catch {}
        reject(new Error(`agent timeout after ${this.timeoutMs}ms`));
      }, this.timeoutMs);

      child.stdout.on("data", (buf) => {
        stdout += String(buf);
      });
      child.stderr.on("data", (buf) => {
        stderr += String(buf);
      });

      child.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });

      child.on("close", (code) => {
        clearTimeout(timer);
        if (code !== 0) {
          const msg = stderr || stdout || `exit code ${code}`;
          reject(new Error(msg.trim()));
          return;
        }
        const parsed = this._extractJson(stdout);
        if (!parsed) {
          reject(new Error("agent returned no JSON payload"));
          return;
        }
        resolve(parsed);
      });
    });
  }

  _runAgentChat(message, token = "", context = null) {
    const args = ["-m", "agent.chat", "--stdin", "--json"];
    const payload = JSON.stringify({
      message: String(message || ""),
      token: String(token || "").trim(),
      context: context && typeof context === "object" ? context : undefined
    });
    return new Promise((resolve, reject) => {
      const child = spawn(this.pythonBin, args, {
        cwd: this.agentProjectDir,
        env: {
          ...process.env,
          PYTHONUTF8: "1",
          PYTHONIOENCODING: "utf-8"
        },
        stdio: ["pipe", "pipe", "pipe"]
      });

      let stdout = "";
      let stderr = "";
      const timer = setTimeout(() => {
        try {
          child.kill("SIGTERM");
        } catch {}
        reject(new Error(`agent chat timeout after ${this.timeoutMs}ms`));
      }, this.timeoutMs);

      child.stdout.on("data", (buf) => {
        stdout += String(buf);
      });
      child.stderr.on("data", (buf) => {
        stderr += String(buf);
      });

      child.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });

      try {
        child.stdin.write(payload, "utf8");
        child.stdin.end();
      } catch {
        // Keep running; process close handler will surface final error.
      }

      child.on("close", (code) => {
        clearTimeout(timer);
        if (code !== 0) {
          const msg = stderr || stdout || `exit code ${code}`;
          reject(new Error(msg.trim()));
          return;
        }
        const parsed = this._extractJson(stdout);
        if (!parsed) {
          reject(new Error("agent chat returned no JSON payload"));
          return;
        }
        resolve(parsed);
      });
    });
  }

  _extractJson(stdout) {
    const lines = String(stdout || "")
      .split(/\r?\n/)
      .map((v) => v.trim())
      .filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const line = lines[i];
      if (!(line.startsWith("{") && line.endsWith("}"))) continue;
      try {
        return JSON.parse(line);
      } catch {
        // keep scanning
      }
    }
    return null;
  }
}

export function loadAgentGateConfigFromEnv(env) {
  return {
    enabled: toBool(env.agentGateEnabled, false),
    pythonBin: env.agentPythonBin || "python",
    agentProjectDir: env.agentProjectDir || path.resolve(process.cwd(), ".."),
    minConfidence: toNum(env.agentMinConfidence, 0.6),
    timeoutMs: Math.max(10_000, toNum(env.agentTimeoutMs, 70_000)),
    cacheMs: Math.max(1_000, toNum(env.agentCacheMs, 30_000)),
    failOpen: toBool(env.agentFailOpen, false)
  };
}
