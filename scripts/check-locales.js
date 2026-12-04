#!/usr/bin/env node
// Checks every locales/*.json against the source locale (en.json).
//   node scripts/check-locales.js            → report
//   node scripts/check-locales.js --strict   → exit 1 if any locale is missing keys
// Missing keys fall back to English at runtime; extra keys (not in en.json) are always an error,
// and so are placeholders ({count}, {seconds}...) that differ from the English message.
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'locales');
const SOURCE = 'en';
const strict = process.argv.includes('--strict');

const flatten = (obj, prefix = '', out = {}) => {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') flatten(v, key, out);
    else out[key] = String(v);
  }
  return out;
};
const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

const read = (locale) => flatten(JSON.parse(fs.readFileSync(path.join(DIR, `${locale}.json`), 'utf8')));
const source = read(SOURCE);
const sourceKeys = Object.keys(source);
let errors = 0;
let missingTotal = 0;

for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort()) {
  const locale = file.replace(/\.json$/, '');
  if (locale === SOURCE) continue;
  let msgs;
  try { msgs = read(locale); } catch (e) { console.error(`✗ ${file}: invalid JSON (${e.message})`); errors++; continue; }

  // plural forms (one/few/many...) differ per language: compare at the parent key
  const base = (k) => k.replace(/\.(zero|one|two|few|many|other)$/, '');
  const sourceBases = new Set(sourceKeys.map(base));
  const keys = Object.keys(msgs);
  const extra = keys.filter((k) => !sourceBases.has(base(k)));
  const missing = [...sourceBases].filter((b) => !keys.some((k) => base(k) === b));
  const badVars = keys.filter((k) => {
    const ref = source[k] ?? source[`${base(k)}.other`];
    return ref !== undefined && placeholders(ref) !== placeholders(msgs[k]);
  });

  const done = sourceBases.size - missing.length;
  console.log(`${missing.length || extra.length || badVars.length ? '•' : '✓'} ${locale}: ${done}/${sourceBases.size} translated`);
  if (missing.length) console.log(`    missing (falls back to English): ${missing.join(', ')}`);
  if (extra.length) console.log(`    ✗ unknown keys: ${extra.join(', ')}`);
  if (badVars.length) console.log(`    ✗ placeholders differ from en: ${badVars.join(', ')}`);
  errors += extra.length + badVars.length;
  missingTotal += missing.length;
}

process.exit(errors || (strict && missingTotal) ? 1 : 0);
