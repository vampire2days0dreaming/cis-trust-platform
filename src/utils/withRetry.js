// 只对「网络错误」做重试；不重试业务错误，也不重试 withTimeout 抛出的超时错误。
// 用法（重试在外层、超时在内层）：withRetry(() => withTimeout(query, 30000, 'label'))
const NETWORK_ERROR_RE = /failed to fetch|err_connection|networkerror|network error|fetch failed|load failed|network request failed/i;

function isNetworkError(err) {
  if (!err) return false;
  const msg = String(err?.message || err?.name || err).toLowerCase();
  return NETWORK_ERROR_RE.test(msg);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function withRetry(fn, { retries = 2, delays = [1000, 2000] } = {}) {
  return (async () => {
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await fn();
      } catch (err) {
        lastError = err;
        // 非网络错误、或已达到最大重试次数：直接抛出（不重试）
        if (!isNetworkError(err) || attempt === retries) {
          throw err;
        }
        const delay = delays[attempt] ?? delays[delays.length - 1] ?? 0;
        if (delay > 0) await sleep(delay);
      }
    }
    throw lastError;
  })();
}

export default withRetry;
