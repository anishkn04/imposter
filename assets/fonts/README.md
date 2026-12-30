# Local fonts

- `roboto-latin-0a44e0bb6ba5.woff2`: Roboto, copyright 2011 The Roboto Project Authors. Licensed under the SIL Open Font License 1.1, see `ROBOTO-LICENSE.txt`. The Latin subset is from Google Fonts; other scripts use the system fallback.
- `material-symbols-ba7d215b4dab.woff2`: Material Symbols Outlined by Google, licensed under Apache 2.0, see `MATERIAL-SYMBOLS-LICENSE.txt`. This is a Google Fonts subset of the symbols used by the game.

The filename suffix is the first 12 characters of the file's SHA-256 digest. Change the filename and references whenever an asset changes so a host can safely use long-lived immutable caching. HTTP cache lifetime is controlled by the hosting server, not by the filename.

`font-cache-sw.js` also attempts to cache these two exact URLs during installation and serves them cache-first after taking control. When either font changes, update its URL in both `index.html` and the worker, and change the worker's `CACHE_NAME` to include the new fingerprints. The worker deletes older `imposter-fonts-` caches on activation. Browser storage may be unavailable or evicted, and the first uncontrolled page load does not depend on the worker.
