/**
 * 用 Web Crypto 计算字符串的 SHA-256 十六进制摘要（成果凭证存证指纹）。
 * 仅在安全上下文（localhost 或 https）可用；不可用时返回空串。
 */
export async function sha256Hex(text) {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return '';
  }
  try {
    const data = new TextEncoder().encode(text);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch (err) {
    console.error('计算 SHA-256 失败:', err);
    return '';
  }
}
