const LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3
};

function shouldLog(target, current) {
  return LEVELS[target] <= LEVELS[current];
}

export function createLogger(level = "info") {
  const normalized = LEVELS[level] !== undefined ? level : "info";

  return {
    error(message, data) {
      if (shouldLog("error", normalized)) {
        console.error(`[ERROR] ${new Date().toISOString()} ${message}`, data ?? "");
      }
    },
    warn(message, data) {
      if (shouldLog("warn", normalized)) {
        console.warn(`[WARN] ${new Date().toISOString()} ${message}`, data ?? "");
      }
    },
    info(message, data) {
      if (shouldLog("info", normalized)) {
        console.log(`[INFO] ${new Date().toISOString()} ${message}`, data ?? "");
      }
    },
    debug(message, data) {
      if (shouldLog("debug", normalized)) {
        console.log(`[DEBUG] ${new Date().toISOString()} ${message}`, data ?? "");
      }
    }
  };
}
