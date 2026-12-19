# CineFinn Expo and Nuxt parity audit

**18 December 2026** · Expo working tree based on `2a3b379`. Reference: CineFinn
`origin/broad-important-fixes-v2` (`9a23cca7`), including its Nuxt client,
server routes, socket handlers and shared types. The earlier v2 baseline was
`d672399f`. `API_V2_OUTDATED_LIST.md` describes the earlier migration.

## Findings in priority order

| Priority | Finding | User impact and verification needed |
| --- | --- | --- |
| High | Verify the Android fullscreen fix on a phone. | The previous build showed only the title on a black screen. Enter fullscreen while loading, playing and paused. Check for visible frames, tap to reveal the timeline, then exit with the top-left arrow and confirm portrait and position are restored. Also check touch seeking, language changes, background audio, screen sleep, picture-in-picture and interruption recovery on iOS and Android. |
| High | Live integration remains unverified. | The browser exercise used a local REST and Socket.IO server. Check persistence after reconnect, progress on two devices, real video range requests, email verification, and permissions with separate user, moderator and administrator accounts. Exercise destructive actions only on disposable staging data. |
| Medium | v2 supplies no intro/outro timing data in the inspected watch response. | The player supports markers and manual or automatic skipping if `watchableEntitys[].segments` is supplied. Following Nuxt's `ExtendedVideo.vue`, it interprets `startms` and `endms` as seconds. Confirm the transport and units if the server adds this feature. |
| Medium | Release language is absent from the calendar response. | Filters use AniWorld and STO, along with playlist and watched status. A language filter needs per-release language data. |
| Medium | Offline settings have limited persistence. | The active session queues changes until reconnect. Closing the app offline can lose unsent changes. The picker separately persists per account on the device; explicit server values take precedence. Older servers that discard `seasonPicker` cannot persist that preference across devices. |
| Low | News is bundled. | The 17 reference posts are included. Future posts require a content update to `lib/newsData.ts`. |
| Low | Developer and admin views differ from the browser client. | The app reports playback state and buffered position. Browser-specific dropped/corrupt frame counters are unavailable through the shared native player API. Email HTML is shown as source, sensitive config fields and authentication cache keys are hidden, and supported scalar config values can be edited. |

## Feature review

| Area | Expo implementation |
| --- | --- |
| Account and navigation | Protected authentication, onboarding and app routes; password reset, registration checks, sign-out, global search, server notices and role-filtered navigation. The shared tab bar stays on signed-in detail pages. |
| Settings and seasons | Dropdown, Pills, Cards and Timeline share one picker with the interactive settings preview. Includes active-season reveal, loading, missing seasons, progress, lazy loading, reset and live Socket.IO updates. |
| Watch and playback | Episode/movie deep links, resume, language chips, title preference, system media details and cover art, device volume on mobile, saved volume on web, scrub previews, previous/next, automatic advancement, retry, series editing and watch diagnostics. Inline and fullscreen share the player, controls, gestures and picture-in-picture action. |
| Discovery and library | Streamed recommendations, carousel timing and wrap settings, persisted Browse and List filters, playlist management, franchise section links, and grouped Series and Entities history. Server-provided carousel and franchise text keeps its original language. |
| News and collaboration | Featured post, categories and article reader. Shared Todo board with moderator editing, reorder controls, rescraping and conflict detection. Admins can create a disabled series from a todo; the todo stays on the board. |
| Remote and staff | Remote session creation, pairing, playback/volume controls and state replies. Moderator AniDB queue actions and administrator calendar with grid and list views. |
| Admin and jobs | Overview, accounts, email inspection, job registry and history, preview queue, franchise editor, config, cache entries, subsystem transfers, ignore list and filename parser. Mutations follow the server's role requirements. |

### Compatibility details

- Season completion follows the server's greater-than-90% rule, or 500 seconds
  when runtime is unknown. Grouped history follows Nuxt's 80% rule. The two
  screens can legitimately show different counts.
- Registration accepts the server's 5–15 character token range. The reference
  Nuxt form requires 10–15. The app gates todo-to-series creation at Admin
  because the server's `POST /index` and cover upload require that role.
- The main authenticated socket is shared across screens. Remote control uses
  a separate `rmvcEmitter` connection while pairing or controlling a player.
  Developer info shows the main socket's status and client UUID (`uniqueID`)
  above the tabs. Account diagnostics also show the per-connection Socket.IO ID.

## Verification

- TypeScript (`npx tsc --noEmit --pretty false`) and Expo lint passed.
- Expo exported Android and iOS Hermes bundles and 28 static web routes.
- Chromium touch tests covered long-pressing Account as a moderator and
  administrator, the regular user restriction, uninterrupted playback, and
  settings sync after reconnecting to a local Socket.IO server. The client
  UUID stayed constant while the connection ID changed.
- Chromium showed a white check for the selected, completed timeline season
  and green progress across all four picker layouts. Swiping the Settings,
  Sort titles and Add to playlist headers dismissed the sheets. Short or
  cancelled pulls returned to the starting position, and scrolling Settings
  left its header in place. Check native gesture handling on a phone.
- With Android's video module mocked, the watch screen kept one video view
  across rotation, kept controls visible while waiting for the first frame,
  and handled both exit methods. React Native's Yoga layout engine placed the
  controls inside the simulated screen bounds. Device rendering remains unverified.
- With Android and iOS APIs mocked, checks covered episode and movie metadata,
  cover URLs, language switches, retry, full initial player volume despite a
  muted web preference, and the fallback for missing preview images. Verify
  the media panel, hardware volume buttons and frame extraction on a phone.
- Chromium showed JPEG thumbnails above the timeline during inline and
  fullscreen scrubbing. A touch drag with a delayed response kept the timestamp
  moving and loaded the latest requested preview. A missing image left the
  timestamp visible.
- Chromium passed a run with 167 requests against a local API and Socket.IO
  fixture with a 45-second test video. Checks covered sign-in, sign-out and Back, protected links,
  onboarding skip, search, picker settings and remote updates, Browse/List,
  News and history navigation, franchise navigation, resume, language changes,
  two-page remote pairing and pause, and skipping a supplied test intro.
  The player advanced automatically across an episode and a lazy-loaded
  season boundary. The picker reflected live progress despite an older season
  summary and an unrelated series update.
- Navigation checks included leaving playback via the tab bar and returning
  from detail screens to the originating tab. Fullscreen checks covered the
  same video element across transitions, play/pause, touch double-taps,
  timeline and surface scrubbing, speed, mute, auto-hide, end of playback,
  replay and Escape. Screenshot checks confirmed a moving color test pattern
  was visible inline and fullscreen. Chromium entered and exited picture-in-picture. Separate
  tests simulated unavailable fullscreen and picture-in-picture APIs.
- The same run opened the Admin sections and exercised role restrictions,
  todo creation/editing and conversion, cache creation and inspection, and
  bulk and multi-series transfer request bodies. These checks cover selected
  actions; they do not establish live service behavior or every error path.
