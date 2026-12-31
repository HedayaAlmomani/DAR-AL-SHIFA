// Checks that every literal translation key used in the given files exists in
// both English and Arabic, and flags Arabic values that are still English.
// Usage: node scripts/check-i18n.mjs [file-or-dir ...]   (default: src)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const localesDir = join(root, 'src/i18n/locales');
const langs = ['en', 'ar'];

const locales = Object.fromEntries(
  langs.map((lang) => [
    lang,
    Object.fromEntries(
      readdirSync(join(localesDir, lang))
        .filter((f) => f.endsWith('.json'))
        .map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(join(localesDir, lang, f), 'utf8'))])
    ),
  ])
);

const lookup = (obj, key) => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
const has = (lang, key) => ['', '_one', '_other'].some((s) => lookup(locales[lang], key + s) !== undefined);

function walk(p, out = []) {
  const st = statSync(p);
  if (st.isDirectory()) for (const f of readdirSync(p)) walk(join(p, f), out);
  else if (/\.(jsx?|tsx?)$/.test(p) && !/\.test\./.test(p)) out.push(p);
  return out;
}

const targets = (process.argv.slice(2).length ? process.argv.slice(2) : ['src']).map((p) => join(root, p.replace(/^\.\//, '')));
const files = targets.flatMap((t) => walk(t));
const keyRe = /\bt\(\s*['"]([A-Za-z0-9_.-]+)['"]/g;
const labelRe = /\blabel:\s*['"]((?:common|public|auth|account|patient|billing|doctor|admin|settings)\.[A-Za-z0-9_.-]+)['"]/g;

let missing = 0;
let dynamic = 0;
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  dynamic += (src.match(/\bt\(\s*`[^`]*\$\{/g) || []).length;
  const keys = new Set([...src.matchAll(keyRe), ...src.matchAll(labelRe)].map((m) => m[1]));
  for (const key of keys) {
    for (const lang of langs) {
      if (!has(lang, key)) {
        missing++;
        console.log(`MISSING [${lang}] ${key}  (${relative(root, file)})`);
      }
    }
  }
}

// Arabic strings that are identical to English and contain Latin letters are probably untranslated.
const untranslated = [];
(function compare(en, ar, path) {
  for (const [k, v] of Object.entries(en || {})) {
    const p = path ? `${path}.${k}` : k;
    if (v && typeof v === 'object') compare(v, ar?.[k], p);
    else if (typeof v === 'string' && ar?.[k] === v && /[A-Za-z]{3,}/.test(v) && !/^(https?:|[\w.+-]+@)/.test(v)) untranslated.push(p);
    else if (ar?.[k] === undefined) untranslated.push(`${p} (missing in ar file)`);
  }
})(locales.en, locales.ar, '');

for (const p of untranslated) console.log(`CHECK [ar] ${p}`);
console.log(`\n${files.length} files, ${missing} missing keys, ${untranslated.length} Arabic values to check, ${dynamic} dynamic keys not checked.`);
process.exit(missing ? 1 : 0);
