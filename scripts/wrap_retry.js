// 一次性脚本：把所有 withTimeout(...) 调用包裹为 withRetry(() => withTimeout(...))，
// 并给用到的文件补上 withRetry 的 import。幂等（已包裹则跳过）。
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src');

function walk(dir) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) out.push(...walk(p));
    else if (/\.(js|jsx)$/.test(name)) out.push(p);
  }
  return out;
}

function findMatchingParen(src, openIdx) {
  let depth = 0;
  let quote = null;
  for (let i = openIdx; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === quote && src[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function wrapRetry(src) {
  const OPEN = 'withTimeout(';
  const PREFIX = 'withRetry(() => withTimeout(';
  let out = '';
  let i = 0;
  while (true) {
    const idx = src.indexOf(OPEN, i);
    if (idx === -1) { out += src.slice(i); break; }
    out += src.slice(i, idx);
    const openParen = idx + OPEN.length - 1;
    const closeParen = findMatchingParen(src, openParen);
    if (closeParen === -1) {
      out += src.slice(idx);
      break;
    }
    out += PREFIX + src.slice(idx + OPEN.length, closeParen) + ')';
    i = closeParen + 1;
  }
  return out;
}

function addImport(src) {
  if (src.includes("from '../utils/withRetry'") || src.includes("from '../../utils/withRetry'")) return src;
  const m = src.match(/import \{ withTimeout \} from '([^']+)';/);
  if (!m) return src;
  const retryPath = m[1].replace('withTimeout', 'withRetry');
  const importLine = `import { withRetry } from '${retryPath}';`;
  return src.replace(m[0], `${m[0]}\n${importLine}`);
}

let changed = 0;
for (const file of walk(SRC)) {
  const original = fs.readFileSync(file, 'utf8');
  if (!original.includes('withTimeout(')) continue;
  if (original.includes('withRetry(() => withTimeout(')) {
    console.log('SKIP (already wrapped):', file);
    continue;
  }
  let src = wrapRetry(original);
  src = addImport(src);
  if (src !== original) {
    fs.writeFileSync(file, src, 'utf8');
    changed++;
    console.log('WRAPPED:', file);
  }
}
console.log('Changed files:', changed);
