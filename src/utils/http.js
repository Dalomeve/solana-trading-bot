import axios from "axios";
import { parseProxyUrl } from "./proxy.js";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function httpGetWithRetry(
  url,
  { timeoutMs = 12_000, retries = 2, logger, headers, proxyUrl } = {}
) {
  const proxy = parseProxyUrl(proxyUrl);
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await axios.get(url, { timeout: timeoutMs, headers, proxy: proxy ?? undefined });
      return response.data;
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        logger?.warn(`request failed, retrying (${attempt + 1}/${retries})`, {
          url,
          message: error.message
        });
        await sleep((attempt + 1) * 500);
      }
    }
  }
  throw lastError;
}
