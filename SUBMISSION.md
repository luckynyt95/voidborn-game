# BONK THE VOID — submission guide per platform

Play online: https://luckynyt95.github.io/bonk-the-void/
Repository: https://github.com/luckynyt95/bonk-the-void

Honest status: BONK THE VOID is **not submitted or approved anywhere yet**. Every
platform below has its own review; nothing here is a guarantee of acceptance,
featuring, or revenue. Requirements change — re-check each platform's
developer docs at submission time. One rule everywhere: **never publish a
build that phones home to services the platform forbids, and never fake
metrics, reviews, or approvals.**

CrazyGames package status (audited 23 Dec 2026): `bonk-the-void-crazygames.zip`
is upload-ready — game files at zip root, relative paths, well under 50 MB
and 1,500 files, SDK v3 hooks guarded (init, loading start/finished,
gameplay start/stop, rewarded ad at revive; leaderboard submit activates
only with a portal encryption key). Covers + 18s preview videos refreshed
from the current build. **Not submitted** — new-developer submissions are
paused 21 Dec 2026–10 Jan 2027 per CrazyGames email; a draft can be saved
meanwhile, submission only on the developer's go.

Assets already in this folder: `cover-1920x1080.png`, `cover-800x1200.png`,
`cover-800x800.png`, `poki-thumbnail-1024.png` (no text), `icon-192.png`,
`icon-512.png`, `icon-maskable-512.png`, `manifest.webmanifest`, `sw.js`.

---

## 1. CrazyGames

The most realistic first portal for BONK THE VOID. Two launch tiers:

- **Basic Launch** — no SDK integration required, no ads/revenue share.
  Good for a first submission and real player feedback.
- **Full Launch** — CrazyGames SDK integrated (ads, user accounts,
  leaderboards via their system), revenue share, eligible for featuring.
  Invited/upgraded based on Basic performance and quality review.

Checklist:
- [ ] Developer account at developer.crazygames.com; submit the game zip
      (`index.html` at zip root, all assets relative paths).
- [ ] Total size under the **50 MB** limit (BONK THE VOID is far under — keep it
      that way; no external asset CDNs).
- [ ] Game loads fast, starts without a login wall, works in an iframe,
      handles resize/fullscreen, keyboard + mouse + touch where sensible.
- [ ] Covers in the sizes the portal asks for (landscape 1920×1080,
      portrait 800×1200, square 800×800 are prepared). No misleading art —
      covers must reflect actual gameplay.
- [ ] **Preview video**: short gameplay capture (their form specifies
      length/format; record real gameplay, no fake cinematics).
- [ ] Description, controls, category/tags filled in honestly.
- [ ] For Full Launch: integrate the CrazyGames SDK v3 (already referenced
      in `index.html`) — gameplay start/stop events, midgame/rewarded ads
      only at natural breaks, mute handling, and use their leaderboard/user
      system instead of Firebase if they require it. Ad calls must be
      wrapped so the game still runs where the SDK is absent (itch, local).
- [ ] QA pass: their team tests the build; fix what they flag. Approval is
      theirs to give — a rejection with feedback is normal, not final.

## 2. itch.io

Fastest path to a public page; you control everything, discovery is on you.

- [ ] Zip with `index.html` at the root; upload as an HTML5 game,
      "This file will be played in the browser" ticked.
- [ ] Embed size **960×540**, fullscreen button enabled, mobile-friendly
      setting on if touch controls are solid.
- [ ] Cover image (itch shows 630×500-ish crops — `cover-800x800.png` or a
      crop of the 1920×1080 works), screenshots/GIF, honest description,
      controls listed, tags (roguelike, arena, pixel-art, survivors-like).
- [ ] Pricing: free, or pay-what-you-want. Donations need a payout setup
      (itch payout account + tax interview) — optional, do it when ready.
- [ ] The Firebase leaderboard works on itch (external requests allowed),
      but make sure the game degrades gracefully if it is blocked/offline.
- [ ] No SDK required, no exclusivity. Good place to gather feedback before
      portal submissions.

## 3. Poki

Curated and selective — most submissions are not accepted. Treat as a
stretch goal after the game proves itself elsewhere.

- [ ] Apply via Poki for Developers; they review and select games manually.
- [ ] **Poki SDK is required** for accepted games (ads, analytics,
      gameplay events). Already integrated guarded in `game.js`
      (`Poki.init/gameplayStart/gameplayStop`, `getUser()` for leaderboard
      username); `bonk-the-void-poki.zip` ships only the Poki SDK script.
      User Accounts must be enabled for the game or `getUser()` throws and
      everyone falls back to `Guest#XXXX`.
- [ ] **Web exclusivity warning**: Poki typically requires the web version
      to be exclusive to Poki. Publishing on CrazyGames/itch first may
      conflict with a Poki deal — decide the order deliberately. If Poki is
      the priority, apply before wide web release; if reach/feedback is the
      priority, accept that Poki may pass.
- [ ] Thumbnail: square, **no text** (`poki-thumbnail-1024.png` prepared) —
      Poki renders the title itself.
- [ ] **External requests / CSP:** Poki blocks external requests by
      default. Externally hosted leaderboards are a possible exception,
      reviewed case by case: request approval in Poki for Developers →
      game → **Settings → CSP** for the exact endpoint
      `https://firestore.googleapis.com` (Firebase leaderboard read/write),
      explain it stores username/guest-ID + score only, provide a hosted
      privacy-policy URL linked in-game, then re-upload the build. Until
      CSP approval lands, leaderboard calls fail cleanly and scores queue
      locally — the game itself plays normally. Google Analytics-style
      Google products cannot be approved; a leaderboard service is the
      exception category to ask under. No own server is required; one
      would only be needed for Poki token verification (`getToken()` +
      team API key) to get the persistent `user_id` instead of keying by
      username.
- [ ] Quality bar is high: instant load, polished onboarding, no dead ends,
      strong retention. No approval is promised at any stage.

## 4. GameDistribution

Large syndication network; your game is distributed to many partner sites.

- [ ] Developer account at gamedistribution.com; submit HTML5 build.
- [ ] **Their SDK is mandatory** — preroll and midroll ads via the GD SDK,
      with required ad-break placement rules (no ads during active gameplay
      moments they forbid; respect their frequency caps).
- [ ] QA review can take **up to ~3 weeks**; expect feedback rounds on
      performance, ad placement, and branding rules.
- [ ] Assets: covers/icons in their requested sizes, description, tags.
- [ ] External services (Firebase leaderboard) — check their current policy
      and declare it; if disallowed, ship a GD build without it.
- [ ] Revenue is ad-share based and depends on distribution/traffic;
      no minimum is guaranteed.

## 5. Google Play Store

Full steps in `android/ANDROID.md`. Summary:

- [ ] Path: **Capacitor wrapper** (recommended, offline, self-contained) or
      **PWA → TWA via Bubblewrap** (needs hosted HTTPS domain +
      assetlinks.json). A raw PWA alone cannot be listed; it must be wrapped.
- [ ] Signed AAB with your own upload keystore (you generate and back it up;
      never commit it).
- [ ] New personal accounts: **12 closed-test testers for 14 continuous
      days** before production access — start this early, it is the long pole.
- [ ] Data safety form + privacy policy URL (leaderboard name/score to
      Firebase must be declared), content rating, target API level current.
- [ ] Store assets: 512×512 icon, 1024×500 feature graphic, landscape
      screenshots.
- [ ] Account holder must be 18+ and genuinely own the account.

---

## Suggested order

1. **itch.io** — public page + feedback, zero gatekeeping.
2. **CrazyGames Basic** — real portal traffic; upgrade to Full if it performs.
3. **Play Store closed testing** — start the 14-day clock in parallel.
4. **GameDistribution** — after SDK/ad placement is proven on CrazyGames Full.
5. **Poki** — only with eyes open about exclusivity + blocked external calls;
   apply when the game is at its most polished.

---

## Leaderboard scaling (lakhs of players)

Identity is the platform account (Poki username / CrazyGames userId) or a
persistent anonymous guest ID (`Guest#XXXX`): one Firestore doc per
identity, `scores/p_<username>_<hash>` / `scores/cg_<userId>` /
`scores/g_<guestUUID>`.
Submission is **automatic at death** — there is no submit button. A write
happens only when a run beats that name's stored best; otherwise nothing
is written. Failed/offline submissions queue in localStorage and retry
automatically on launch/menu.

No operation scans the collection, so cost stays flat as entries grow
into lakhs:

- **Board display:** one query, `orderBy score desc, limit 100` — at most
  100 docs read (top 100 all-time; same for today's daily collection).
  The board is cached 60s in memory + localStorage, so menu/leaderboard
  opens inside that window cost zero reads.
- **Own rank:** Firestore count aggregation
  (`count where score > best`, `:runAggregationQuery`) — one aggregation
  query instead of downloading entries. Firestore bills count queries per
  index entries matched (1 read per 1,000), not per document returned.
- **Own row outside top 100:** one doc read (`scores/n_<NAME>`) + the
  count query above.
- **Submit:** queue dedupes to the best run per name locally. If the
  confirmed best for that name is already known on this device and the
  run doesn't beat it, there is no network call at all. Otherwise one
  doc read to check the stored best, and one PATCH only if beaten.
  Daily board mirrors this in `daily_YYYY-MM-DD`.
- **Legacy docs** (old UUID-keyed entries) are never renamed or deleted;
  they merge into the same displayed row by name. A legacy doc can make
  the count-query rank off by the number of legacy duplicates above you
  (currently negligible; clean up manually in the console if it ever
  matters).

Firestore setup notes:

- **Index:** `score` is a single field — Firestore's automatic
  single-field indexes cover both the top-100 orderBy query and the
  count aggregation. No composite index is needed. Do not add queries
  that filter/order by multiple fields without creating the composite
  index the console prompts for.
- **Rules:** public read (queries + count aggregation need it);
  create/update only when the doc ID equals the `playerId` field and the
  score is 0–10,000,000; delete denied. Full rules text is in
  `README.md` ("Leaderboard mechanism + Firestore rules"). Name-keyed
  docs mean anyone can submit under any identity — that is the accepted
  tradeoff of no-server identity (token verification would fix it); the
  score cap in rules is the only
  anti-cheat, so watch for abuse before featuring the board anywhere.
- **Quota watch:** Spark free tier read/write quotas are the real ceiling
  at lakh scale, not query shape. If daily reads approach quota, raise
  the board cache TTL first, then consider Blaze billing alerts.
