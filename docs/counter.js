// Social post counter core. No dependencies. Runs in a browser and in Node 18+.
// Limits are the published defaults at the time of writing. Platforms change them.

export const PLATFORMS = [
  { id: 'x', name: 'X', limit: 280, urlLength: 23, xWeights: true, note: 'A link counts as 23. An emoji, a Chinese, Japanese or Korean character, or a symbol such as an arrow counts as 2.' },
  { id: 'bluesky', name: 'Bluesky', limit: 300, note: 'Links are counted at their full length.' },
  { id: 'threads', name: 'Threads', limit: 500, note: '' },
  { id: 'mastodon', name: 'Mastodon', limit: 500, urlLength: 23, note: 'A link counts as 23. Some servers set a higher limit.' },
  { id: 'linkedin', name: 'LinkedIn', limit: 3000, foldAt: 200, note: 'The feed cuts the post after about 200 characters with "see more".' },
  { id: 'instagram', name: 'Instagram', limit: 2200, foldAt: 125, note: 'The feed cuts the caption after about 125 characters.' },
];

const URL_RE = /https?:\/\/[^\s]*[^\s.,;:!?)]/g;
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemesOf = (t) => (seg ? [...seg.segment(t)].map((g) => g.segment) : [...t]);

export function length(text) {
  return graphemesOf(text.normalize('NFC')).length;
}

// X's published rule: code points U+0000 to U+10FF, U+2000 to U+200D, U+2010 to U+201F and U+2032 to U+2037
// count as 1 and everything else as 2. One emoji counts as 2, also a flag, a keycap or a joined sequence.
const xLight = (cp) => cp <= 0x10ff || (cp >= 0x2000 && cp <= 0x200d) || (cp >= 0x2010 && cp <= 0x201f) || (cp >= 0x2032 && cp <= 0x2037);
export function xLength(text) {
  let total = 0;
  for (const g of graphemesOf(text.normalize('NFC'))) {
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(g)) total += 2;
    else for (const ch of g) total += xLight(ch.codePointAt(0)) ? 1 : 2;
  }
  return total;
}

export function countPost(text, rule) {
  const body = text.replace(/\r\n?/g, '\n').trim();
  const urls = body.match(URL_RE) || [];
  const noUrls = body.replace(URL_RE, '');
  let chars;
  if (rule && rule.xWeights) chars = xLength(noUrls) + urls.length * rule.urlLength;
  else if (rule && rule.urlLength) chars = length(noUrls) + urls.length * rule.urlLength;
  else chars = length(body);
  const words = (body.normalize('NFC').match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || []).length;
  const firstBreak = body.indexOf('\n');
  const firstLine = length(firstBreak === -1 ? body : body.slice(0, firstBreak));
  return { chars, words, firstLine, urls: urls.length };
}

// One row per platform for the same text.
export function countAll(text) {
  return PLATFORMS.map((p) => {
    const c = countPost(text, p);
    return { id: p.id, name: p.name, limit: p.limit, chars: c.chars, left: p.limit - c.chars, over: c.chars > p.limit, foldAt: p.foldAt ?? null, pastFold: p.foldAt ? c.firstLine > p.foldAt : false, firstLine: c.firstLine, words: c.words, note: p.note };
  });
}

// Splits long text into numbered posts for a thread, each within the limit. Breaks at paragraph,
// then sentence, then word boundaries. The " n/N" suffix is counted.
export function splitThread(text, rule) {
  const body = text.replace(/\r\n?/g, '\n').trim();
  if (!body) return [];
  const fits = (s, room) => countPost(s, rule).chars <= room;
  const pieces = [];
  for (const para of body.split(/\n\s*\n/)) {
    const sentences = para.replace(/\s*\n\s*/g, ' ').match(/[^.!?…]+(?:[.!?…]+["'”’)]*|$)\s*/g) || [para];
    for (const s of sentences) if (s.trim()) pieces.push({ text: s.trim(), paraStart: false });
    if (pieces.length) pieces[pieces.length - 1].paraEnd = true;
  }
  const build = (suffixLen) => {
    const room = rule.limit - suffixLen;
    const posts = []; let cur = '';
    const push = () => { if (cur.trim()) posts.push(cur.trim()); cur = ''; };
    for (const p of pieces) {
      let piece = p.text;
      const joined = cur ? cur + ' ' + piece : piece;
      if (fits(joined, room)) cur = joined;
      else {
        push();
        while (!fits(piece, room)) {
          // A sentence longer than one post: break it at word boundaries.
          const words = piece.split(' '); let part = '';
          while (words.length && fits(part ? part + ' ' + words[0] : words[0], room)) part = part ? part + ' ' + words.shift() : words.shift();
          if (!part) { // a single unbreakable word
            const g = graphemesOf(words[0]); let k = g.length;
            while (k > 1 && !fits(g.slice(0, k).join(''), room)) k--;
            part = g.slice(0, k).join(''); words[0] = g.slice(k).join(''); if (!words[0]) words.shift();
          }
          posts.push(part); piece = words.join(' ');
        }
        cur = piece;
      }
      if (p.paraEnd) push();
    }
    push();
    return posts;
  };
  let posts = build(0);
  if (posts.length === 1) return posts;
  // Reserve room for " n/N", then rebuild until the count is stable.
  for (let i = 0; i < 4; i++) {
    const suffixLen = 1 + String(posts.length).length * 2 + 1;
    const next = build(suffixLen);
    if (next.length === posts.length) { posts = next; break; }
    posts = next;
  }
  return posts.map((p, i) => `${p} ${i + 1}/${posts.length}`);
}
