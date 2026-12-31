// 给异步请求加超时保护，避免网络不稳定时页面永久卡在「加载中/提交中」。
// 注意：它只负责在超时后 reject（让 await 结束）；底层请求若已发出不会真正取消。
export function withTimeout(promise, ms = 30000, label = '请求') {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label}超时（超过 ${Math.round(ms / 1000)} 秒）`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export default withTimeout;
