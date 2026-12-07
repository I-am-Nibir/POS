// i18n audit: every Bangla UI string shown to the user must go through __()
// (or be a variable fed to __() at render time), and every such key must
// exist in the EN map in i18n.js — otherwise English mode shows Bangla.
//
// What it checks:
//  1. __() literal keys (trimmed, mirroring __() itself) in src/**/*.jsx|js.
//  2. Bangla string literals anywhere in src (these are the variable-fed
//     keys: toggles/sizes arrays, STATUS/COL/payLabel maps, tab labels…).
//     A Bangla literal that is never passed to __() is reported the same way.
//  3. Nothing else: data (names, SKUs, phones, invoice numbers) is never
//     translated and is never a __() key, so it is not checked.
//
// Excluded by design:
//  - src/i18n.js itself (it *defines* the EN map and the TV/PH tables).
//  - src/__tests__/ (test fixtures, not UI strings).
//  - src/receipt.js from check (2) only: BN_RECEIPT_DEFAULTS holds the
//    Bangla receipt print text shown when the shop never customised the
//    English defaults; its __() keys are still checked by (1).
//
// Exit code: 0 when no UI key is missing from EN, 1 otherwise.
// Run: npm run i18n:audit
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const BN = /[\u0980-\u09FF]/;

// --- EN keys ---------------------------------------------------------------
const i18nSrc = readFileSync(join(SRC, 'i18n.js'), 'utf8');
const enMatch = /const EN=(\{[\s\S]*?\});\n/.exec(i18nSrc);
if (!enMatch) { console.error('i18n-audit: could not find the EN map in src/i18n.js'); process.exit(2); }
let EN;
try { EN = JSON.parse(enMatch[1]); }
catch (e) { console.error('i18n-audit: EN map in src/i18n.js is not valid JSON:', e.message); process.exit(2); }
const enKeys = new Set(Object.keys(EN));

// --- Tokenizer: string literals + __() call sites, comments skipped ---------
// Walks the source char by char so `//` inside a string (URLs) is not
// mistaken for a comment, and Bangla inside comments is not collected.
function scanFile(text) {
  const keys = new Set(); // __() literal keys
  const literals = new Set(); // Bangla string literals
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    // line / block comments
    if (c === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') i++; continue; }
    if (c === '/' && text[i + 1] === '*') { i += 2; while (i < n && !(text[i] === '*' && text[i + 1] === '/')) i++; i += 2; continue; }
    // string literals (', ", `) with escapes
    if (c === "'" || c === '"' || c === '`') {
      const q = c;
      const ESC = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', '`': '`', '$': '$' };
      let j = i + 1, val = '';
      while (j < n) {
        if (text[j] === '\\' && j + 1 < n) { val += ESC[text[j + 1]] ?? text[j + 1]; j += 2; continue; }
        if (text[j] === q) break;
        val += text[j]; j++;
      }
      // Template literals are composed at runtime: their Bangla lives in the
      // nested __() calls (recurse to collect those), never in the template
      // itself, so the whole template is not a UI key.
      if (q === '`') {
        const inner = scanFile(val);
        for (const k of inner.keys) keys.add(k);
        for (const k of inner.literals) literals.add(k);
        i = j + 1; continue;
      }
      // was this literal the first argument of __()? Look back for `__(`
      const before = text.slice(Math.max(0, i - 4), i);
      if (/__\(\s*$/.test(before)) keys.add(val.replace(/^\s+|\s+$/g, ''));
      if (BN.test(val)) literals.add(val.replace(/^\s+|\s+$/g, ''));
      i = j + 1; continue;
    }
    i++;
  }
  return { keys, literals };
}

function walk(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(jsx|js)$/.test(e)) out.push(p);
  }
  return out;
}

const missing = new Map(); // key -> Set(files)
const report = (key, file) => {
  if (!key || enKeys.has(key)) return;
  if (!missing.has(key)) missing.set(key, new Set());
  missing.get(key).add(file);
};

let checkedKeys = 0, checkedLiterals = 0;
for (const file of walk(SRC)) {
  const rel = file.slice(SRC.length + 1);
  if (rel === 'i18n.js' || rel.startsWith('__tests__/')) continue;
  const { keys, literals } = scanFile(readFileSync(file, 'utf8'));
  for (const k of keys) { checkedKeys++; report(k, rel); }
  // Bangla literals: receipt.js keeps its Bangla print defaults by design.
  if (rel !== 'receipt.js') for (const k of literals) { checkedLiterals++; report(k, rel); }
}

console.log(`i18n-audit: EN keys=${enKeys.size}  __() keys checked=${checkedKeys}  Bangla literals checked=${checkedLiterals}`);
if (!missing.size) { console.log('i18n-audit: OK — no UI key is missing from EN.'); process.exit(0); }
console.log(`i18n-audit: FAIL — ${missing.size} UI key(s) missing from EN:`);
for (const [k, files] of [...missing.entries()].sort()) console.log(`  - ${JSON.stringify(k)}  (in ${[...files].join(', ')})`);
process.exit(1);
