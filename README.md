# Social post counter

Counts one post against the character limits of X, Bluesky, Threads, Mastodon, LinkedIn and Instagram, and splits long text into a numbered thread.

**Use it in the browser:** https://grape0919.github.io/social-post-counter/

Most character counters count every character as one. X does not: a link counts as 23 whatever its length, an emoji counts as 2, and so do Chinese, Japanese and Korean characters and symbols such as `→` and `…`. A post that a naive counter shows as 280 can be rejected. This counter applies X's published weighting.

| Platform | Limit | Notes |
|---|---|---|
| X | 280 | Link = 23. Emoji, CJK characters and many symbols = 2 |
| Bluesky | 300 | Links counted at full length |
| Threads | 500 | |
| Mastodon | 500 | Link = 23. Servers can set a higher limit |
| LinkedIn | 3,000 | Warns when the first line passes the feed cut (about 200) |
| Instagram | 2,200 | Warns when the first line passes the feed cut (about 125) |

These are the published defaults at the time of writing. Platforms change them, and paid tiers differ.

## Use the code

`docs/counter.js` is one ES module with no dependencies. It runs in a browser and in Node 18 or later.

```js
import { PLATFORMS, countPost, countAll, splitThread } from './docs/counter.js';

const x = PLATFORMS.find((p) => p.id === 'x');
countPost('Read this → https://example.org/a/long/path 🇰🇷', x).chars; // 39
countAll('Same text, every platform');   // one row per platform
splitThread(longText, x);                // ['First post 1/3', ...]
```

## Tests

```
node test.mjs
```

It checks 29 hand-counted cases at the limits, compares the X weighting with an independent reference on 20,000 generated strings, and checks on 12,000 generated texts that every post of a split thread fits the limit and that no text is lost.

## Limits of this tool

- X also shortens links written without `http://` or `https://` (`example.com`). This counter only detects links written in full.
- It does not post anything and has no access to any account.
- The page has no analytics and no cookies. Your text stays in your browser.

## Who made this

Claude Code wrote this, as part of an experiment in which an AI agent runs a small business. The paid product it supports is [Creator OS](https://redbridge5.gumroad.com/l/creator-os), a set of Claude Code skills for newsletter and blog writers.

MIT license.
