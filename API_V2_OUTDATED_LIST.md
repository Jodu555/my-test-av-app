# Expo App vs CineFinn Server v2 — Outdated / Changed Checklist

Checked the Expo app against `CineFinn/apps/CineFinnServer` (v2.2.3), its route files, and `CineFinn/packages/Types`.
No app code was changed; this is the audit list only.

## TL;DR — what currently breaks

1. **Series key renamed**: `Serie.ID` → `Serie.UUID`. The app reads `item.ID` everywhere, which is now `undefined`.
2. **Seasons / episodes / movies completely reshaped**: seasons are objects (`Season` / `DetailedSeason`), not `Episode[][]`; episode/movie fields changed (`EP-`/`MO-` UUIDs + `*_IDX`), and language/file data moved into `watchableEntitys[]`.
3. **Video endpoint changed**: `/video?auth-token=...&series=...&season=...&episode=...&language=...` no longer exists. It must be `/video/:watchableEntityUUID?auth-token=...`. Note: `GET /video` now hits the **calendar** route and returns JSON, not a video stream.
4. **Watch history changed**: `/watch/info?series=...` no longer exists → `/watch/info/:seriesUUID`; response changed from `{ID, season, episode, movie, time, watched}` to `{UUID, account_UUID, series_UUID, watchable_UUID, watchTime}`. There is no `watched` boolean anymore.
5. **Auth info changed**: `/auth/info` now returns `settings` and `activityDetails` as **objects**, not JSON strings. `account.tsx` calls `JSON.parse()` on both and will throw. `lastIP` is gone.
6. **Language selection changed**: `Episode.langs` / `Movie.langs` no longer exist. Pick a `WatchableEntity` (`we.lang`) from `watchableEntitys` and use its `UUID` (`WE-...`) for playback.
7. **App still uses old identifiers/shapes in the store and watch screen** for seasons, episodes, languages, watch list, and artwork URLs.
8. **Removed/renamed v2 routes** (not currently all used by the app): `/recommendation` → `/recommendations`, `/room`, `/news`, `/ignorelist`, `/segments`, `/MAIN_PROXY` are gone; `/status` returns empty text; new `/health` exists.
9. **New integration model**: v2 has Socket.IO events (`watchListUpdate`, `seriesReload`, `recommendationsAdd`, `jobUpdate`, etc.) that the app does not connect to. Time updates/marking watched are not sent by the app at all.

---

## 1. Every API/network call the Expo app makes

| Where | Current call | v2 status | v2 equivalent |
|---|---|---|---|
| `hooks/useStore.ts:76` | `POST /auth/login` `{username, password}` | Path/body still valid; returns `{token}` | Keep. Add `response.ok` handling (v2 returns `{message}` errors). |
| `hooks/useStore.ts:105` | `GET /auth/info` header `auth-token` | Path valid; **response shape changed** | Use v2 `Account` object (see §3). |
| `hooks/useStore.ts:131` | `GET /index?auth-token=...` | Path/query auth still valid; **response items changed** | `FrontendSeries[]` with `UUID`, `tags`, `Season` objects. |
| `hooks/useStore.ts:146` | `GET /index/${ID}?auth-token=...` | Path matches `/index/:S-UUID`; `ID` is `undefined`; response is `DetailedSeries` | Use `/index/:S-UUID/watch` for the watch screen (lazy overview) or `/index/:S-UUID`. |
| `hooks/useStore.ts:170` | `GET /watch/info?series=${selectedSerieID}&auth-token=...` | **Route removed** | `GET /watch/info/:seriesUUID`; response `WatchHistory[]`. |
| `app/watch.tsx:49-57` | `GET /video?auth-token=...&series=...&season=...&episode=...&language=...` (also `&movie=`) | **Route removed**; `GET /video` now returns calendar JSON | `GET /video/:watchableEntityUUID?auth-token=...` (no `series/season/episode/movie/language` params). |
| `app/(tabs)/list.tsx:71`, `app/watch.tsx:67,73` | `GET /images/${item.ID}/cover.jpg?auth-token=...` | Static route still exists, but uses series `UUID` folder; `item.ID` is `undefined` | `/images/${serie.UUID}/cover.jpg` (static route does not actually require `auth-token`). |
| `app/watch.tsx:214`, `app/(tabs)/explore.tsx:20` | `https://cinema.jodu555.de/flag-langs/${lang}.svg` | Not served by the v2 server. New Nuxt client serves `/flag-langs/*` from its own `public/` folder. | Bundle flags in the app or point to the frontend/static host serving them. |
| `hooks/useStore.ts:51`, `app/watch.tsx:40` | Hardcoded `https://cinema-api.jodu555.de` | Old v1 API host. v2 dev is `http://localhost:3000`; Nuxt has a commented `https://v2.cinema-api.jodu555.de/` | Make configurable and point at the deployed v2 API. |
| `app/_layout.tsx`, `login.tsx`, `(tabs)/_layout.tsx` | Only the above calls plus local logout | No register, no server logout, no sockets | See §5/§6. |

---

## 2. Breaking data model changes (`types/index.ts` vs `@cinefinn/types`)

### Series

| Old app (`types/index.ts`) | v2 (`@cinefinn/types/models/media`) |
|---|---|
| `ID: string` | `UUID: string` (still `S-...` shape) |
| `categorie: string` | `tags: string[]` |
| `seasons: [[Episode]]` (array of season-arrays) | `/index`: `Season[]`; `/index/:UUID/watch`: `seasons: Season[]` + `detailedSeasons: DetailedSeason[]`; `/index/:UUID`: `DetailedSeason[]` |
| `movies: [Movie]` | `Movie[]` / `DetailedMovie[]` |
| `infos: { infos, startDate, endDate, description }` | `SeriesInfos` — all fields optional, plus `image`, `imageURL`, `title`, `disabled` |
| (old v1 response had `references`) | `refs: SeriesRefs` (`aniworld`, `zoro`, `sto`, …) |
| — | `created_at`, `updated_at` added |

Because `infos` fields are optional, `item.infos.description.toString()` in `list.tsx:80` and `item.infos.startDate/endDate` can crash/display `undefined`. `item.infos.description` in `MoreLessComponent` can be `undefined`.

### Seasons / episodes / movies

- Old `Episode` fields: `filePath`, `primaryName`, `secondaryName`, `season`, `episode`, `langs[]`, `subID` — **all gone**.
- Old `Movie` fields: `filePath`, `primaryName`, `secondaryName`, `langs[]`, `subID` — **mostly gone**.
- New types:
  - `Season`: `{ UUID, serie_UUID, season_IDX, episodes: number }` (in `/index` and the `/watch` overview's `seasons`).
  - `DetailedSeason`: `{ ...Season, episodes: DetailedEpisode[] }` (only in `detailedSeasons`, `/index/:UUID`, or `/index/:UUID/seasons/:seasonUUID`).
  - `Episode`: `{ UUID, serie_UUID, season_UUID, season_IDX, episode_IDX }`.
  - `DetailedEpisode`: `Episode & { watchableEntitys: WatchableEntity[] }`.
  - `Movie`: `{ UUID, primaryName, serie_UUID, movie_IDX }`.
  - `DetailedMovie`: `Movie & { watchableEntitys: WatchableEntity[] }`.
- `DetailedSeriesOverview` (returned by `/index/:UUID/watch`) contains:
  - `seasons`: metadata for **all** seasons (`episodes` is a count).
  - `detailedSeasons`: by default only the **first 2 seasons** eagerly. To load another season, either call `/index/:UUID/watch?season=SE-...` / `?episode=EP-...`, or `/index/:UUID/seasons/:seasonUUID`.
- `filePath` is explicitly deleted from `watchableEntitys` in `/index` responses. Don't expect it on the client.
- Season/episode numbers are `season_IDX` / `episode_IDX`; do **not** rely on array position (`array[season - 1]`) because seasons/episodes may be sparse (e.g. season 0/specials, missing seasons).

### Watchable entities & languages

```ts
interface WatchableEntity {
  UUID: string;            // WE-...
  serie_UUID: string;      // S-...
  watchable_UUID: string;  // EP-... or MO-...
  lang: Langs;             // the language of THIS file
  subID: string;           // subsystem, e.g. "main"
  runtime: number;         // -1 if unknown
}
```

- `Langs` union is now: `GerDub | GerSub | EngDub | EngSub | JapDub | EngSubK | GerSubK | GerSubC | EngSubC`.
  The app's `Lang` type is missing `JapDub`, `GerSubC`, `EngSubC`.
- Old playback built a URL from `series + season + episode + language + movie`. Now:
  1. Pick the `DetailedEpisode` or `DetailedMovie`.
  2. Pick the `WatchableEntity` matching the selected language (`we.lang`).
  3. Stream `GET /video/${we.UUID}?auth-token=...`.
- Language flags should come from `entity.watchableEntitys.map(we => we.lang)`, not `entity.langs`.

### Watch history

Old app `WatchItem`:
```ts
{ ID, season, episode, movie, time, watched }
```

v2 `WatchHistory`:
```ts
{ UUID, account_UUID, series_UUID, watchable_UUID, watchTime }
```

- `watchable_UUID` is `EP-...` (episode UUID) or `MO-...` (movie UUID), not series ID.
- No `watched`, `season`, `episode`, `movie`, or `time`.
- Watched state is derived from `watchTime` vs runtime (v2 uses `watchTime / avg_runtime > 0.9`; server `seriesProgress` does this for you).
- New endpoints:
  - `GET /watch/seriesProgress/:seriesUUID` → `SeasonProgress[]` (`{ season_UUID, season_IDX, watchedEpisodes, totalEpisodes, percent }`).
  - `GET /watch/history` → `WatchHistory` enriched with `runtime`, `season_IDX`, `episode_IDX`, `movie_IDX`.
  - `POST /watch/markSeason/:seasonUUID/:bool` — marks every episode in a season.
  - `POST /watch/markMovie/:movieUUID/:bool`.
  - `GET|POST /watch/updateTime/:watchableUUID/:time` (old `POST /watch/updateTime {WEID, time}` body is gone).

### Auth / account

Old `AuthInfoResponse` in `types/index.ts`:
```ts
{ UUID, activityDetails: string, email, role, settings: string, username }
```

v2 `/auth/info` returns:
```ts
{
  UUID, username, email, role,
  settings: SettingsObject,             // object, not JSON string
  activityDetails: { lastHandshake, lastLogin }, // object, no lastIP
  emailVerifyCode,
  status: 'active' | 'trial' | 'suspended' | 'deleted'
}
```

Impact:
- `app/(tabs)/account.tsx:32` `JSON.parse(authInfo.activityDetails)` → throws / returns wrong value (object gets coerced to `"[object Object]"`).
- `app/(tabs)/account.tsx:42` and `:47` `JSON.parse(authInfo.settings)` → throws.
- `account.tsx:80` renders `activityDetails.lastIP` → gone.
- `preferredLanguage` setting is now `type: 'select'` with `options`; `account.tsx` only renders checkbox/hardcoded input and does not save changes.
- `authInfo` is initialised as `{}`, so `account.tsx` also needs guards (`authInfo.UUID.split` / JSON.parse before data arrives).

### ID formats

v2 IDs are prefixed values preserved in the DB:
- Series `S-...`, season `SE-...`, episode `EP-...`, movie `MO-...`, watchable entity `WE-...`, watch history `WH-...`, playlist `PL-...`.

For series imported from v1, `series.UUID` contains the old `serie.ID` value (e.g. `S-b868dbeb`), so the **value** can be reused — but the JSON property is `UUID`, not `ID`.

---

## 3. File-by-file outdated list

### `types/index.ts`
- Entire file describes v1: `Serie.ID`, `categorie`, `seasons: [[Episode]]`, old `Episode`/`Movie` fields, `Lang` missing new values, `AuthInfoResponse.activityDetails`/`settings` as strings.
- Needs to be replaced with / derived from `@cinefinn/types` v2 models (or local copies of `FrontendSeries`, `DetailedSeriesOverview`, `DetailedSeason`, `DetailedEpisode`, `DetailedMovie`, `WatchableEntity`, `WatchHistory`, `SeasonProgress`, `Account`, `Langs`).

### `hooks/useStore.ts`
- `:51` — `BASE_URL` hardcoded to old v1 host `https://cinema-api.jodu555.de`.
- `:73-95` — `login` does not check `response.ok`; on 401/400 v2 returns `{message}` (no `token`). `authToken` becomes `undefined`; `AsyncStorage.setItem('authToken', undefined)` may reject; `loggedIn` checks `authToken !== ''` so `undefined` still counts as logged in. Also does not refresh `authInfo` after login.
- `:96-120` — `authenticate` calls `/auth/info` even with no token; on invalid/expired token v2 returns 401 JSON and the app **keeps the stale token** rather than forcing re-login. It stores the error object into `authInfo`.
- `:121-124` — `logout` only clears local state; v2 has `GET /auth/logout` (auth required) to invalidate the token server-side. Should call it.
- `:125-127` — `getSelectedSerie` compares `serie.ID`; must be `serie.UUID`.
- `:128-140` — `fetchSeriesList` endpoint still valid, but response is `FrontendSeries[]`; also does not check `response.ok` (error JSON object gets put into `series`).
- `:141-166` — `fetchSeriesInfo`:
  - takes `ID` from `item.ID` (undefined),
  - calls `/index/${ID}` (UUID required; watch screen should use `/index/${UUID}/watch`),
  - merges `{ ...serie, ...json }` keyed on `serie.ID` (undefined) — should key on `serie.UUID`.
- `:167-180` — `fetchWatchList`:
  - calls removed `GET /watch/info?series=...`; should be `GET /watch/info/${seriesUUID}`,
  - `watchList` type is old `WatchItem`; v2 returns `WatchHistory[]`.
- `:41-48` — `WatchItem` interface is v1; replace with `WatchHistory`.
- `:199-205` — `getEntityObject`:
  - `movies[currentMovie - 1]` only works if movie_IDX is contiguous 1-based; should match `movie_IDX`.
  - `seasons[currentSeason - 1][currenteEpisode - 1]` is completely broken: `seasons[n]` is a `Season`/`DetailedSeason` object, not an array of episodes. Should look in `detailedSeasons` → `episodes` and match `episode_IDX`.
- `:207-219` — `checkAndUpdateLang` reads `entity?.langs`, which no longer exists. Must inspect `entity.watchableEntitys.map(we => we.lang)`; if language missing, fall back to first watchable entity's lang.
- Store's `currentLanguage` type lacks new `Lang` values; `selectedSerieID` values should be treated as UUIDs.
- No Socket.IO connection for `watchListUpdate` / `seriesReload` / `recommendationsAdd` / `updateTime` socket event (optional but v2 architecture).

### `app/(tabs)/list.tsx`
- `:27,29` — `selectedSerie.ID` → `UUID`.
- `:46` — searches `item.title` (fine).
- `:65` — `keyExtractor={({ ID }) => ID}` → `UUID` (otherwise every key is `undefined`).
- `:71` — cover URL uses `item.ID` → `item.UUID`.
- `:75` — `item.title` fine.
- `:77` — `item.infos.startDate` / `endDate` are optional; render fallback when missing.
- `:80-81` — `item.infos.description.toString()` crashes if description is missing; use `item.infos.description ?? ''`.
- `:83` — selects series by `item.ID`; update `selectSerie` to UUID.
- `:22` — search is initialised to hardcoded `'Irregular'` (dev leftover; not API-related).
- After `fetchSeriesInfo`, it pushes `/watch`; v2 watch screen should use `fetchSeriesInfo` → `/index/${uuid}/watch` (overview), not `/index/${uuid}` (heavy detailed payload).

### `app/watch.tsx`
- `:40,42` — hardcoded old API URL and old frontend URL.
- `:48-70` — `buildVideoSource` constructs the removed `/video?auth-token&series&movie|season&episode&language` URL. v2:
  - resolve selected entity (episode/movie) → selected `WatchableEntity` (by lang) → `uri = ${BASE_API_URL}/video/${watchableEntity.UUID}?auth-token=${authToken}`,
  - no `language`/`series`/`season`/`episode`/`movie` query params,
  - `metadata.artwork` should use selected series `UUID`.
- `:72-87` — player source/replace uses the broken builder; will request calendar JSON or error.
- `:124-126` — `isEpisodeWatched` expects old `watchList` fields `ID`, `season`, `episode`, `watched`. With v2 `WatchHistory[]` it always returns `undefined`; use `watchable_UUID` + `watchTime` threshold or `/watch/seriesProgress`.
- `:130-141` — `onJumpToLatestWatchPosition` reads `latestWatchPosition.time`; v2 field is `watchTime`, and entries are keyed by `watchable_UUID` (episode UUID), not series ID + watched flag. Must find the current episode/movie UUID's history entry.
- `:155-166` — movies rendering: `movies` still an array, but movie objects now `{ UUID, primaryName, serie_UUID, movie_IDX }`; `currentMovie` should represent/derive from `movie_IDX` or movie UUID, not array position assumptions.
- `:174-180` — `seasons.map(season => season[0].season)` crashes: `season` is a `Season` object (`season_IDX`), not `[Episode]`. Also `getSelectedSerie()` from `/index/:UUID/watch` has `seasons` metadata + `detailedSeasons`; render `season_IDX`.
- `:186-199` — `seasons[currentSeason - 1].map(episode => ...)` crashes: `season.episodes` is a number in the overview, not an episode array. Must use `detailedSeasons` (and lazy-load via `/index/:UUID/seasons/:seasonUUID` if season isn't loaded). Use `episode_IDX` for labels.
- `:205-220` — `getEntityObject()?.langs.map(...)` is gone. Iterate `entity.watchableEntitys`, display `we.lang`, call `onLanguageChange` with a language (or better with `watchableEntity` UUID/WE), and highlight the selected WE's lang.
- `:222-226` — jump button condition depends on old watch list shape.
- No calls to `POST /watch/updateTime/:watchableUUID/:time` on `timeUpdate`; v2 will not persist progress. The new client debounces this call (or emits `updateTime` over Socket.IO).
- No mark-watched/mark-unwatched actions wired; v2 uses `POST /watch/markSeason/:seasonUUID/:bool` and `POST /watch/markMovie/:movieUUID/:bool`.
- `:108-122` debug `dump()` exposes state; harmless but leftover.

### `app/(tabs)/account.tsx`
- `:31-33` — `JSON.parse(authInfo.activityDetails)` → v2 gives an object; throws.
- `:41-43` / `:47` — `JSON.parse(authInfo.settings)` → v2 gives an object; throws.
- `:80` — `activityDetails.lastIP` no longer exists in v2 (only `lastHandshake`, `lastLogin`).
- `:18-29` — role mapping (`1 User`, `2 Mod`, `3 Admin`) still matches v2 `Role`.
- `:71` — `authInfo.UUID.split('-')[0]` will crash while `authInfo` is `{}` (e.g. before `authenticate` resolves or after failed auth); guard.
- `:53-61` — local switch state is never sent to server; v2 has socket `updateSettings` / `resetSettings` events (no REST settings route in v2).
- `:91-119` — settings: `preferredLanguage` now has `type: 'select'` and `options`; hardcoded input never saves. Other new settings (`seasonPicker` type hide, `autoSkip`, etc.) are not handled as controls (volume/seasonPicker are type 'hide').
- No account email verification / onboarding (`/auth/onboarding/stepOne|stepTwo`) or password reset UI.

### `app/(tabs)/explore.tsx`
- `:20` — `https://cinema.jodu555.de/flag-langs/gerdub.svg` is the old web host path. v2 server doesn't serve `/flag-langs`; bundle locally or use a frontend static host. Also file is lowercase `gerdub` vs `GerDub` used elsewhere — flag filenames should be checked against `lang.toLowerCase()`.

### `app/(tabs)/index.tsx`
- Still the default Expo starter "Welcome / Step 1" screen (unrelated to v2 but not a working home screen).

### `app/login.tsx`
- `:18-22` — `onLogin` calls `login` and navigates regardless of whether it succeeded; combine with store error handling fix.
- `:58-64` — "Sign Up" is a no-op; `_layout.tsx:47` header "Register" button navigates to `/watch` (wrong). v2 registration requires `POST /auth/register` with `{username, password, token}` and `GET /auth/registerEnabled`; no registration screen exists.

### `app/_layout.tsx`
- `:22-24` — calls `authenticate()` once; if `/auth/info` 401s, store keeps stale token (see `useStore`) so the app stays in the "logged in" stack.
- `:30` — `loggedIn = authToken !== ''` treats `undefined` (failed login) as logged in.
- `:47` — Register button pushes `/watch` instead of a register route.
- No `GET /health` version check / socket connection setup.

### `app/(tabs)/_layout.tsx`
- `:18-21` — logout uses local-only `logout`; should call v2 `GET /auth/logout` first (with `auth-token`).

### `components/VideoControls.tsx`
- Not API related; currently commented out in `watch.tsx` (native controls are used). No v2 changes needed.

---

## 4. v2 route delta (old README → actual v2 server)

### Removed / renamed

| Old | v2 |
|---|---|
| `GET /watch/info?series=...` | `GET /watch/info/:seriesUUID` |
| `GET /watch/mark/:seriesID/season/:seasonID/:bool` | `POST /watch/markSeason/:seasonUUID/:bool` and `POST /watch/markMovie/:movieUUID/:bool` |
| `POST /watch/updateTime` `{WEID, time}` | `GET\|POST /watch/updateTime/:watchableUUID/:time` |
| `GET /video?series&season&episode&movie&language` | `GET /video/:watchableEntityUUID` (note: `GET /video` is now the calendar route) |
| `GET /recommendation` | `GET /recommendations` (returns carousels, not a flat list) |
| `GET /ignorelist`, `PUT /ignorelist/item`, `DELETE /ignorelist/item/:ID` | `GET /admin/ignoranceItems`, `POST /admin/ignoranceItems`, `DELETE /admin/ignoranceItems/:SerieUUID` |
| `GET/POST /admin/subsystems/movingItem` | `GET/POST/PATCH /admin/subsystems/movingItems` (plus `GET /admin/subsystems/movingItems`, `DELETE /admin/subsystems/movingItems/additionals`) |
| `GET /managment/job/img/generate` | `GET /managment/job/generatePreviewImages` |
| `/imageRewriteSSL` | `/image/rewrite?url=...` (and new `/image/transform`) |
| `/news` | not present in v2 |
| `/room`, `/room/:id`, `/room/:id/headsup` | not present in v2 |
| `/segments`, `/MAIN_PROXY` | not present in v2 |
| `GET /status` (old JSON) | still returns 200 but empty text; use `GET /health` for JSON `{status, version, motd}` |

### Changed contracts on routes the app might use later

- `GET /index` → `FrontendSeries[]` (`UUID`, `tags`, `refs`, `Season[]` metadata, `Movie[]`).
- `GET /index/all` → `DetailedSeries[]` (all seasons/episodes + `watchableEntitys`, `filePath` stripped).
- `GET /index/:S-UUID` → `DetailedSeries` (all seasons detailed).
- **New** `GET /index/:S-UUID/watch?season=SE-...&episode=EP-...` → `DetailedSeriesOverview` (lazy; first 2 `detailedSeasons`).
- **New** `GET /index/:S-UUID/seasons/:seasonUUID` → `DetailedSeason`.
- **New** `GET /index/:S-UUID/related?count=N` → array of related series UUID strings.
- **New** `GET /index/:S-UUID/checkForUpdates` → update candidates array.
- `POST /index/:S-UUID/cover` now exists; body `{ imageUrl }`; writes `/images/:S-UUID/cover.jpg` and sets `infos.image = true`.
- **New** `PATCH /index/:S-UUID` (Mod): `{ title?, tags?, infos?, refs? }`; `POST /index` (Admin): `{ title, infos?, refs?, tags? }`.
- `POST /previewImages/createPresignedURL` body now `{ type: 'movie'|'episode', seriesUUID, watchableUUID, watchableEntityUUID }` → `{ key }`.
- `POST /previewImages/upload?key=...` multipart `file`; `POST /previewImages/deletePresignedURL` body `{ key }` → `{ status: true }`.
- `GET /todo/permittedAccounts` is now implemented (Mod+); `POST /todo` exists; `GET /todo` same.
- `GET /admin/accounts`, `GET /admin/subsystems`, `GET /admin/overview` still exist (Mod+); new `/admin/emails`, `/admin/cache`, `/admin/config`, `/admin/tooling`, `/admin/ignoranceItems`.
- `GET /managment/jobs/info` (Mod+); new `DELETE /managment/jobs/delete/:UUID`; jobs create/return `{ error, message, jobUUID }`.
- Proxies `/anidb/*` (auth) and `/bullboard/*` (Mod+) still exist; no `/segments`.

### New v2 features not used by the Expo app at all

- `GET /health`
- `GET /auth/registerEnabled`; `POST /auth/register` with registration token; `GET /auth/logout`
- `GET/POST /auth/onboarding/stepOne|stepTwo`; `POST/PUT/PATCH /auth/forgotPassword`
- `GET /watch/seriesProgress/:seriesUUID`; `GET /watch/history`
- `GET /playlists`, `POST /playlists`, `PUT/DELETE /playlists/:UUID`, `PUT/DELETE /playlists/:UUID/:itemUUID`
- `GET /franchise`, `GET /franchise/:slug`, `GET /franchise/query/:movieID`, plus admin mutations
- `GET /video` calendar (entries: `type, ts, date, title, slug, href, season, episode, filmID, serieID`)
- `GET /recommendations` (carousel payloads with `items[]`; series items `{UUID, episodeCount}`, entity items `{watchTime, entity: {...additional:{imageFile, season, episode}}}`)
- `GET /image/rewrite`, `GET /image/transform`
- Socket.IO at `/socket.io` with `watchListUpdate`, `seriesReload`, `recommendationsAdd`, `settingsUpdate`, `jobUpdate`, `todoListUpdate`, admin events, `updateTime`, `updateSettings`, `resetSettings`, RMVC events.

---

## 5. Suggested fix order

### P0 — app cannot work without these
1. Replace `types/index.ts` with v2 shapes (or import from `@cinefinn/types`).
2. Rename all series `ID` usage → `UUID` (`list.tsx`, `useStore.ts`, cover URLs, `getSelectedSerie`).
3. Rework seasons/episodes/movies in `useStore` + `watch.tsx`:
   - use `/index/:UUID/watch` (`seasons` + `detailedSeasons`),
   - index by `season_IDX`/`episode_IDX` and UUID, not array positions,
   - lazy-load seasons via `/index/:UUID/seasons/:seasonUUID` if needed.
4. Replace `langs` selection with `watchableEntitys` (`we.lang`, `we.UUID`).
5. Fix streaming: `/video/${watchableEntity.UUID}?auth-token=...`, remove `series/season/episode/movie/language` params.
6. Fix watch history: `/watch/info/${seriesUUID}`, new `WatchHistory` fields; update `isEpisodeWatched` and jump-to-position logic.

### P1 — screens crash or show wrong data
7. Fix `account.tsx` JSON parsing of `settings`/`activityDetails`, remove `lastIP`, handle missing/loading `authInfo`.
8. Harden `login`/`authenticate` against v2 error JSON and 401 (clear invalid token, don't treat `undefined` as logged in); call `GET /auth/logout`.
9. Fix `list.tsx` optional `infos.description/startDate/endDate`.
10. Update image URLs to series UUID; bundle/point flags correctly.

### P2 — missing v2 behavior / features
11. Send watch progress (`POST /watch/updateTime/:watchableUUID/:time`) and add mark watched/unwatched (`markSeason` / `markMovie`).
12. Add Socket.IO (at minimum `watchListUpdate`, `seriesReload`, `updateTime` / `updateSettings`).
13. Add new screens/flows as desired: recommendations, playlists, franchise, calendar, account onboarding/verification, registration, admin management.
14. Replace hardcoded API URLs with env/config (v2 host/path).

---

## 6. Migration status in this app

The Expo app has since been migrated to these v2 contracts. In particular:

- Account settings are no longer read-only. `components/SettingsSheet.tsx` and
  `hooks/useSettingsSocket.ts` manage them over authenticated Socket.IO, with
  optimistic updates, reconnect/queued sync, `settingsUpdate` handling, and reset.
- Because the v2 server has no `resetSettings` handler despite declaring the event
  type, reset sends `resetSettings` and persists the defaults through
  `updateSettings` using the defaults mirrored in `lib/settings.ts`.
- Mobile watch playback honors `preferredLanguage`, `autoSkip`, and
  `showLatestWatchButton`; the season-picker setting is editable with a live
  preview just like the Nuxt settings drawer.
- Playlists, franchises, recommendations, lazy watch overview/season loading,
  watch history/progress, onboarding verification, registration, and password reset
  are implemented in the migrated screens/store.

