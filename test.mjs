// Run: node test.mjs
// Checks the counter against hand-counted cases, an independent reference for X weights,
// and the invariants of the thread splitter.
import { PLATFORMS, countPost, countAll, xLength, splitThread } from './docs/counter.js';

const rule = (id) => PLATFORMS.find((p) => p.id === id);
const a = (n) => 'a'.repeat(n);
let bad = 0;
const eq = (name, got, want) => { if (got !== want) { bad++; console.log('MISMATCH', name, 'got', got, 'want', want); } };

// [platform, text, expected count]
const cases = [
  ['x', a(280), 280], ['x', a(281), 281],
  ['x', a(279) + '🇰🇷', 281], ['x', a(279) + '1️⃣', 281], ['x', a(279) + '…', 281], ['x', a(279) + '→', 281], ['x', a(279) + '€', 281],
  ['x', a(278) + '“”', 280], ['x', a(279) + '—', 280],
  ['x', '한'.repeat(140), 280], ['x', '한'.repeat(141), 282],
  ['x', a(278) + '👨‍👩‍👧', 280], ['x', a(278) + '👍🏽', 280],
  ['x', a(256) + ' https://example.org/a/very/long/path/that/goes/on', 280],
  ['x', 'https://a.co', 23], ['x', 'See https://a.co.', 28],
  ['x', 'é'.repeat(280), 280], ['x', 'é'.repeat(280), 280], ['x', 'ж'.repeat(280), 280],
  ['x', 'line one\nline two', 17], ['x', '  padded  ', 6],
  ['bluesky', 'b'.repeat(300), 300], ['bluesky', 'b'.repeat(280) + ' https://example.org/1234', 305], ['bluesky', '한'.repeat(300), 300], ['bluesky', '👨‍👩‍👧', 1],
  ['threads', 'c'.repeat(500), 500],
  ['mastodon', 'm'.repeat(476) + ' https://example.org/long/long/long/long/long', 500],
  ['linkedin', 'x'.repeat(3000), 3000], ['instagram', 'x'.repeat(2200), 2200],
];
for (const [id, text, want] of cases) eq(`${id} ${JSON.stringify(text.slice(-12))}`, countPost(text, rule(id)).chars, want);

// Independent reference for X weights on emoji-free text, written without grapheme logic.
const ref = (s) => [...s.normalize('NFC')].reduce((n, ch) => { const c = ch.codePointAt(0); return n + ((c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247)) ? 1 : 2); }, 0);
const pool = ['a', ' ', 'é', 'ж', '한', '中', 'あ', '→', '…', '€', '•', '—', '“', '’', 'ß', '1', '.', '″'];
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
let grid = 0;
for (let i = 0; i < 20000; i++) {
  let s = ''; const n = 1 + Math.floor(rnd() * 60);
  for (let k = 0; k < n; k++) s += pool[Math.floor(rnd() * pool.length)];
  grid++; if (xLength(s) !== ref(s)) { bad++; if (bad < 6) console.log('GRID MISMATCH', JSON.stringify(s)); }
}

// countAll: over/left and the fold warning.
const all = countAll(a(301));
eq('all x over', all.find((r) => r.id === 'x').over, true);
eq('all bluesky over', all.find((r) => r.id === 'bluesky').over, true);
eq('all threads left', all.find((r) => r.id === 'threads').left, 199);
eq('all linkedin fold', all.find((r) => r.id === 'linkedin').pastFold, true);
eq('fold not hit', countAll(a(200) + '\n' + a(50)).find((r) => r.id === 'linkedin').pastFold, false);

// Thread splitter: every post fits, nothing is lost, numbering is right.
const words = ['short', 'a', 'considerably', 'thread', '한국어', 'https://example.org/some/long/path', '→', 'done.', 'Why?', 'Because', 'it', 'works!', '👍🏽', 'supercalifragilisticexpialidocious'];
let splits = 0;
for (let i = 0; i < 3000; i++) {
  const paras = [];
  for (let p = 1 + Math.floor(rnd() * 4); p > 0; p--) { const w = []; for (let k = 1 + Math.floor(rnd() * 90); k > 0; k--) w.push(words[Math.floor(rnd() * words.length)]); paras.push(w.join(' ')); }
  const text = paras.join('\n\n');
  for (const id of ['x', 'bluesky', 'threads', 'mastodon']) {
    const r = rule(id); const posts = splitThread(text, r); splits++;
    const overs = posts.filter((p) => countPost(p, r).chars > r.limit);
    if (overs.length) { bad++; if (bad < 6) console.log('SPLIT OVER LIMIT', id, countPost(overs[0], r).chars); }
    const strip = (s) => s.replace(/\s+/g, '');
    const rebuilt = posts.map((p) => (posts.length > 1 ? p.replace(/ \d+\/\d+$/, '') : p)).join(' ');
    if (strip(rebuilt) !== strip(text)) { bad++; if (bad < 6) console.log('SPLIT LOST TEXT', id); }
    if (posts.length > 1 && !posts.every((p, k) => p.endsWith(` ${k + 1}/${posts.length}`))) { bad++; if (bad < 6) console.log('SPLIT NUMBERING', id); }
  }
}
eq('split empty', splitThread('   ', rule('x')).length, 0);
eq('split fits', splitThread('hello', rule('x'))[0], 'hello');
eq('split long word', splitThread(a(700), rule('x')).every((p) => countPost(p, rule('x')).chars <= 280), true);

console.log(bad ? `${bad} mismatch(es)` : `ok: ${cases.length} hand-counted cases, ${grid} grid strings, ${splits} thread splits`);
process.exit(bad ? 1 : 0);
