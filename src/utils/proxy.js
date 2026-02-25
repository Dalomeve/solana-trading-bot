export function parseProxyUrl(proxyUrl) {
  if (!proxyUrl) return null;
  try {
    const u = new URL(proxyUrl);
    const isHttps = u.protocol === "https:";
    return {
      protocol: isHttps ? "https" : "http",
      host: u.hostname,
      port: Number(u.port || (isHttps ? 443 : 80))
    };
  } catch {
    return null;
  }
}

