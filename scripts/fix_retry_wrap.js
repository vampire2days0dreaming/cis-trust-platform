// 修复上一脚本少加的一个右括号：给每个 withRetry(() => withTimeout(ARG 补上缺失的 ')'。
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src');
const SKIP = new Set(['withTimeout.js', 'withRetry.js']);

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

function addMissingClose(src) {
  const OPEN = 'withRetry(() => withTimeout(';
  let out = '';
  let i = 0;
  while (true) {
    const idx = src.indexOf(OPEN, i);
    if (idx === -1) { out += src.slice(i); break; }
    const openParen = idx + OPEN.length - 1;
    const closeParen = findMatchingParen(src, openParen);
    if (closeParen === -1) { out += src.slice(idx); break; }
    out += src.slice(i, closeParen + 1) + ')';
    i = closeParen + 1;
  }
  return out;
}

let fixed = 0;
for (const file of walk(SRC)) {
  if (SKIP.has(path.basename(file))) continue;
  const original = fs.readFileSync(file, 'utf8');
  if (!original.includes('withRetry(() => withTimeout(')) continue;
  const fixed2 = addMissingClose(original);
  if (fixed2 !== original) {
    fs.writeFileSync(file, fixed2, 'utf8');
    fixed++;
    console.log('FIXED:', file);
  }
}
console.log('Fixed files:', fixed);
