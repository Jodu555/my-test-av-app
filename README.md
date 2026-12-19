# CineFinn Mobile

A native Expo / React Native client for CineFinn Server v2, redesigned around the
CineFinn Nuxt client. It supports browsing series and franchises, personalized
recommendations, playlists, lazy season loading, watch history and progress,
registration, onboarding e-mail verification, and password reset. Account
also links to News, the shared Todo board, remote video control and staff tools.
See the [Expo and Nuxt parity audit](PARITY_AUDIT.md) for coverage and limits.

## Requirements

- Node.js 18+ and npm
- Expo Go or a development build for iOS / Android (web works through Expo too)
- A running [CineFinn Server v2](https://v2.cinema-api.jodu555.de) instance

## Configuration

The API base URL is read from the first available source:

1. `EXPO_PUBLIC_API_URL` environment variable (recommended)
2. `expo.extra.apiUrl` in `app.json`
3. Default: `https://v2.cinema-api.jodu555.de`

Use the origin of your v2 server, without a trailing `/api` path:

```bash
# Example for a local server reachable from a device on the same network
EXPO_PUBLIC_API_URL=http://192.168.1.10:3000 npx expo start
```

Or set it permanently in `app.json`:

```json
{
  "expo": {
    "extra": {
      "apiUrl": "https://v2.cinema-api.jodu555.de"
    }
  }
}
```

The Socket.IO settings connection uses the same API origin automatically
(`/socket.io` on the configured base URL).

## Account settings

Settings in the Account tab are editable from a native bottom sheet styled after
the Nuxt `SettingsDrawer`. It supports language selection, playback toggles, the
season-picker layout with live preview, and resetting to the CineFinn defaults.
Swipe down on the handle or header to close Settings, Sort titles or Add to
playlist. You can scroll the contents independently.

**Developer info** shows the live socket status and CineFinn client UUID above
the tabs. **Account → Developer diagnostics** also shows the current Socket.IO
connection ID, which can change on reconnect. Moderators and administrators can
long-press **Account** to toggle developer info without leaving the current page.
A regular tap still opens Account.

Changes are applied optimistically and saved through the v2 Socket.IO API
(`{ type: 'client', authToken, uniqueID }` handshake, `updateSettings`, and
`settingsUpdate` broadcasts). If the live connection is unavailable, changes stay
queued in memory for the current session and are sent when it reconnects.

Choose **Dropdown**, **Pills**, **Cards** or **Timeline** under Account → Edit
settings. The preview uses the same interactive picker as the watch screen.
Servers that support `seasonPicker` supply the saved layout. For older v2
servers that omit this field, the app remembers the selection per account on
the device.

The shared server type map also declares `resetSettings`, but the v2 server has no
handler for that event yet. Resetting therefore emits `resetSettings` for forward
compatibility and writes the default settings through `updateSettings` so the
reset actually persists. Password reset from the login screen uses the supported
v2 HTTP endpoint.

## Navigation and playback

The five tabs stay visible on signed-in pages, including series and movie
details. The bar hides during fullscreen playback and while the native
keyboard is open. On Android the video stays above the episode list as you
scroll through the details.

Tap the video to show or hide controls. Double-tap the left or right side to
seek five seconds. Drag the video or timeline to preview a scene and release
to seek. The timestamp follows the slider while thumbnails load. If a server
thumbnail is missing, holding the slider still on Android or iOS lets the
player try to extract a frame from the video.

On Android and iOS, use the device's media volume buttons. Playback starts at
full player volume without changing the device volume. The mute button and
paired remote still work. Only the web player uses the saved volume slider
setting. System media controls receive the series title, season and episode
or movie name, and available series cover art.

Fullscreen keeps the same playback controls, including speed and
picture-in-picture on supported devices. Use the top-left back arrow,
Android Back or Escape to exit. Switching fullscreen or changing languages
retains the position and play/pause state.

Native screens request portrait orientation except during fullscreen video,
which requests landscape. Rebuild older portrait-only installations to pick
up the orientation settings in `app.json`.

To pair a second device, open the controller below the player, start a
session, then enter its code in **Remote video control** on the second device.
Intro and outro skipping requires segment metadata from the server.

## Getting started

```bash
npm ci
npx expo start
```

Then open the app in Expo Go, an emulator/simulator, or the web build. Scan the
QR code with a device if using Expo Go.

## Scripts

```bash
npm run start     # Start the Expo dev server
npm run android   # Open on a connected Android device/emulator
npm run ios       # Open on an iOS simulator (macOS)
npm run web       # Open the web build
npm run lint      # Run ESLint
npx tsc --noEmit  # Type-check the app
```

## App structure

- `app/` — Expo Router routes for authentication, onboarding, library, watch,
  playlists, franchises, history, News and staff tools
- `components/` — shared UI primitives, cards, modals, player, and watch pieces
- `hooks/useStore.ts` — auth, catalog, lazy watch/seasons, history, playlists,
  franchises, recommendations, and settings state
- `hooks/useAppSocket.ts` and `lib/socketClient.ts` — shared authenticated
  Socket.IO connection, event handling and settings queue
- `hooks/useSettingsSocket.ts` — settings sync and reset controls
- `lib/api.ts` — typed v2 API client and error handling
- `lib/settings.ts` — server-aligned defaults and settings normalization
- `lib/media.ts` — media URL, language, progress, and cover helpers
- `components/SettingsSheet.tsx` — mobile settings bottom sheet and live preview
- `types/index.ts` — local types mirroring `CineFinn/packages/Types`
- `constants/theme.ts` — dark CineFinn theme tokens

API routes and server-provided content (for example franchise and carousel
text) keep their original language. The app chrome is English.
