# Changelog

## [Unreleased]

### Breaking Changes

- Merged upstream `kcosr/herdr-web` through `v0.6.0`. The bridge now requires Herdr `v0.9.0`
  or newer reporting terminal protocol `22` (was `v0.8.2`/protocol `20`); older daemons are
  rejected at startup. Upgrade Herdr before upgrading the bridge. All fork features are
  preserved: parlay composer at every viewport, compact controls, pin-cycle, mobile mode,
  light/dark themes, smallest-viewer pty sizing, original-filename uploads, build stamp,
  multibridge proxying, and tailnet tooling.

- Reconciled this fork's `main` with upstream `kcosr/herdr-web` `v0.5.0`. The bridge now requires
  Herdr `v0.8.2` or newer reporting terminal protocol `20`; the fork's previous `v0.8.0`/protocol
  `19` baseline (and its wider `16..=19` accept range) is gone, so Herdr `v0.8.0`/`v0.8.1` daemons
  are rejected at startup. Upgrade Herdr before upgrading the bridge.

### Added

- A **Ctrl+⏎** button on the mobile quick-key strip (after Esc/Tab/1/2/3) sends Ctrl+Enter to the
  active terminal as the CSI-u sequence `ESC [ 13 ; 5 u`, so phones and touch devices can trigger
  Ctrl+Enter, which legacy VT input cannot distinguish from plain Enter.
- URLs printed in a terminal pane now also land on the `/links` page (source `terminal`, tagged
  with the pane), so a link that scrolls away is still there. The browser scans the visible rows
  plus the 200 above them, re-joins soft-wrapped URLs, and posts new ones to the new idempotent
  `POST /api/links/ingest` (a URL already listed, read or dismissed, is never re-flagged). Text
  only: a link whose visible text is a label rather than the URL (pi's markdown links, which are
  OSC 8 hyperlinks) does not appear yet; that is a named follow-up.
  ([#82](https://github.com/trillium/herdr-web/pull/82))

- `--remote-machine <label>` (repeatable) shows a herdr saved machine (`herdr machine list`) as a
  remote without a herdr-web bridge on it: its snapshot, terminal view and typed input go through
  `herdr --machine <label> ...` over SSH. Terminals are polled about once a second (herdr's
  machine API has no stream), at the pane's own size, with no scrollback; Home/End/PageUp/PageDown/
  Delete cannot be sent. `--remote-bridge` remotes are unchanged.
  ([#79](https://github.com/trillium/herdr-web/pull/79))

- Layout probe for measuring the phone's real layout: open the app with `?layout=1` (or tick
  Settings -> Bridge -> Layout probe, which is the way in for an installed home-screen app) to get a
  corner overlay with the input row's distance to the bottom of the screen, the window and
  visualViewport sizes, the safe-area inset and the controls bar padding. It outlines the input row
  and hatches any gap under it, and beams the same numbers to the bridge log (`grep layout-probe
  herdr-web.log`) so they can be read without a screenshot. See `web/README.md`. Web-only; no
  bridge rebuild needed ([#78](https://github.com/trillium/herdr-web/pull/78)).

- Every herdr tab has its own stable colour (a hash of the tab's name, or its id while unnamed,
  into a 12-hue palette) so you can tell which tab you are in at a glance: each chip in the tab
  strip carries its colour, the active chip is filled, and the tab strip, pane header, terminal
  side edges and the top of the controls are washed in it. The right-hand side of each wash and the
  right edge line use the bridge's machine colour, so the same tab on mini1 looks different from
  mini0. Light and dark themes both keep text contrast; the terminal itself is never tinted. The
  active chip also scrolls into view in the strip ([#77](https://github.com/trillium/herdr-web/pull/77)).

- Terminal input path is lossless at any length. The composer and `/send` split a long message
  into ordered pieces (each its own bracketed paste where the pane has that mode) instead of
  refusing anything over 8 MB, and the bridge queues a piece behind a full input backlog instead
  of closing the socket mid-message. Needs a rebuilt bridge binary plus `npm run build:web` ([#74](https://github.com/trillium/herdr-web/pull/74)).

- Terminal UI top bar has a 44 px link button that opens `/links` and shows the unopened count ([#71](https://github.com/trillium/herdr-web/pull/71)).
- The PWA manifest, favicon and home-screen icons are now recoloured per request `Host`, with the
  app named `herdr · <host>`, so each machine installs as a distinct app. Colours come from
  `--origin-colors PATH` / `HERDR_WEB_ORIGIN_COLORS` (JSON `{"hostname": "#rrggbb"}`) or a stable
  hostname-derived hue. Already-installed home-screen apps keep their old icon until re-added.

- Tab icon (favicon) is tinted per machine from the URL hostname: `mini0` green, `mini1` blue,
  anything else keeps the standard icon. `?tint=<css color>` overrides.
  ([#66](https://github.com/trillium/herdr-web/pull/66))

- Links & notes page at `/links`: a place for the human to open links and read short notes that
  agents hand off, with New badges, Dismiss/Restore and a `(n)` tab-title count. Agents publish
  with `herdr-web-bridge link URL|--note TEXT` (or `POST /api/links`); `herdr-links --json |
  herdr-web-bridge link --from-herdr-links` publishes what the existing pane scanner finds,
  idempotently. See `docs/links.md`. Deploy needs a rebuilt bridge binary (new routes and the
  `link` subcommand) plus `npm run build:web` and
  `rsync -a --delete web/dist/ ~/.local/share/herdr-web/dist/`.

- Send-only page at `/send`. It shows the pane Herdr currently has focused (workspace, tab,
  pane id, agent, directory) and a text box that inserts into that pane through the existing
  `/api/command` path (`pane.send_text`, or `pane.send_input` with Enter, which is on by
  default). The page does not open a terminal. Send stays disabled when no pane is focused,
  and the bridge rejects a send whose pane is no longer the focused one. Deploy needs a
  rebuilt bridge binary (the new route and commands are not in the running process) plus
  `npm run build:web` and `rsync -a --delete web/dist/ ~/.local/share/herdr-web/dist/`
  ([#62](https://github.com/trillium/herdr-web/pull/62)).

- Kick a connected device: the terminal viewers pill now has a Manage list with per-device
  "Kick" (force-disconnect; the device may reconnect) and "Kick + reset" (also clears that
  device's saved pane/navigation state so stale panes stop mangling the UI everywhere).
  Bridge: `POST /api/terminal-connections/kick {client_id, clear_state}`. Presence is the
  bridge's own terminal-connection registry rather than Parlay `/api/chat/clients`, which has
  no kick or per-terminal identity.

- Follow-on reply send option in the command composer (desktop and mobile): a new button next to
  Send submits the composer text with Pi's follow-on key (Alt-Enter) instead of a plain Enter steer;
  with an empty composer it sends Alt-Enter alone, like Send does for plain Enter
  ([#55](https://github.com/trillium/herdr-web/pull/55)).

- Phone flight recorder (task-gu0ka): the voice loop now beams all 7 signals as
  client-log beacons to `POST /api/client-log` — bundle hash + voice toggle on
  page load and toggle change (`page-load` / `voice-toggle`); SSE stream autopsy
  on every drop (`sse-drop` carries readyState, time-to-drop, error class,
  messages between drops; `sse-open` carries downtime); eval round trips with
  status, latency, and answered verb (`eval-ok` / `eval-fail`); ender-match traces
  with buffer tail, matched phrase, stripped remainder, and re-verify verdict
  (`ender-match`); submit attempts with bridge answers (`submit-ack`) plus the
  guard verdict on every drop (`submit-fired` / `submit-dropped`); fallback
  engaged/stand-down transitions with causes (`fallback-engaged` /
  `fallback-standdown`); and sampled, size-capped, scrubbed `window.onerror` +
  `unhandledrejection` capture (`console-error`). The bridge allow-lists the 6
  new kinds and now sanitizes details server-side (printable ASCII,
  byte-truncated). `scripts/voice-loop-trip.sh` covers all 14 kinds (including
  main's `ender-result`) plus shape
  rejections end to end.

- Wired the voice box to the Parlay eval loop with `parlay-input` (task-ayazf):
  every composer change POSTs `{streamId, version, text, cursor, reason:'input',
  voiceEnabled:true, platform:'herdr'}` to the Parlay server `/api/chat/eval`
  (one stable `streamId` per box, `herdr-voice-box-{paneId}`); `armTimer` /
  `cancelTimer` render the advisory "Sending in 1s…" countdown only and never
  submit locally; the async `submitNow` re-verifies the ender tail ("send it" /
  "submit" / "submit that") against the live buffer, strips it, and submits
  the remainder through the live bridge path (`POST /api/command-submit` →
  `herdr_web.command_submit_requested`). Requires `--allow-connect-origin` for the
  Parlay server on the bridge, and `PARLAY_ALLOWED_ORIGINS` on the Parlay server
  for Tailnet (`100.x`) page origins; without either the box stays a plain
  input.

- Bundled `parlay-input` into every production build by vendoring a prebuilt copy
  (parlay `packages/input` 0.2.0) at `web/vendor/parlay-input`, referenced from
  `web/package.json` as `file:./vendor/parlay-input`. Clean checkouts previously built
  without the voice line-ender (the gitignored `web/local-deps/parlay-input` symlink
  was absent, the specifier was externalized, and the voice box silently degraded to a
  plain input with zero library markers in the bundle). A post-build guard
  (`web/scripts/check-parlay-bundle.mjs`, wired into `npm run build`) now fails the
  build if the wrapper's `api/chat/events` marker is missing from `web/dist`; refresh
  steps live in `web/vendor/parlay-input/VENDOR.md`.

- Added a server-sent submit trigger: `POST /api/command-submit {pane_id, terminal_id?,
  request_id?, source?}` fans a `herdr_web.command_submit_requested` event out on the
  existing `/ws/ui-events` channel, and the owning composer submits its current draft via
  the existing submit path. The handler scope-checks pane/terminal, dedupes by
  `request_id`, enforces a 5s freshness bound, defers while IME-composing (never a
  synthetic Enter), and refuses empty drafts. No keyboard-path or Enter-default changes.

- Added per-connection device logging to the bridge file log (`herdr-web.log`): one
  coalesced line per inbound HTTP connection and websocket upgrade with timestamp, peer
  tailnet hostname or IP, request path, response status, and user-agent family. Hostname
  resolution is best-effort in the background and never blocks serving; repeated identical
  lines coalesce within a 10s window so reconnect storms can't flood the log. Privacy:
  no bodies, no query strings, no tokens, and the user-agent is truncated to a device
  class. Logging only — no auth, protocol, or UI changes.

- Added GitHub Actions CI (`.github/workflows/ci.yml`) covering both toolchains on every pull
  request and every push to `main`. Blocking: the vendored-layout check, web lint/test/build, the
  `scripts/dev.mjs` tests, `cargo fmt --check`, and release `cargo build`/`cargo test` for both
  `bridge/` and `vendor/herdr-compat/`. Advisory for now: `cargo clippy`, which starts from a
  10-warning baseline in `bridge/` and should be made blocking once that reaches zero. Playwright
  (`npm run test:vspace`) is deliberately not wired in — it needs browser downloads.

- Added a build/version stamp so a phone can report exactly which build it is running ([#41](https://github.com/trillium/herdr-web/pull/41)). The bridge
  serves `GET /api/version` with its crate version, the short git sha it was built from
  (`-dirty` suffixed for an unclean worktree, `unknown` outside a git checkout), the build time,
  and the Herdr `protocol_version`. Sha and build time are baked in by a build script, so there is
  no runtime `git` dependency and no new runtime dependencies. Settings → Bridge now shows both
  that bridge stamp and the web bundle's own sha/build time, since `web/dist` and the bridge binary
  are deployed independently.

- Added a "Jump to present" control to terminal panes. Scrolling up from the live tail reveals a
  floating pill over the pane; clicking it returns to the bottom. The return is a purely local
  viewport reset — everything the bridge has sent is already in the local terminal buffer — so it
  needs no server round trip and lands at the true bottom even while output is actively streaming.
  Presence is tracked per pane, so each split-grid pane shows its own control.

- PageUp/PageDown now scroll the terminal scrollback a full viewport per press, matching the
  2-finger trackpad rate. They pass through to the app untouched when it has mouse tracking
  enabled, when combined with ctrl/alt/meta, and during IME composition.

- Added a pane-cycle button to the mobile terminal control row. Tap advances to the next agent
  pane; long-press toggles whether it walks only pinned panes or all of them, falling back to all
  panes when nothing is pinned. The control row tints muted green while the active pane is pinned.

- Added Talk Back v1: gesture-primed `speechSynthesis` narration of the focused pane. Output is
  ANSI-stripped and settle-debounced so it speaks finished lines rather than every redraw, with a
  mute toggle in the header and device-local persisted preferences.

- Added `scripts/tailnet-bridge-check.sh`, a tailnet-wide bridge reachability and version
  compatibility matrix runnable from any host, plus `scripts/doctor.sh` for local environment
  checks.

- Added Playwright-based visual-space geometry harness (`npm run test:vspace` in `web/`) that
  asserts layout contracts for the mobile input panel at iPhone Pro Max (430×932) viewport:
  panel height ≤ 50% of viewport, terminal area ≥ 200 px under keyboard inset, textarea width
  dominates the input row, send button always inside viewport, special-keys strip absent when
  compact, and expanding textarea bounded by CSS max-height — no screenshots or vision models.

- Added a light/dark theme toggle (Sun/Moon button in the switcher header, next to
  Settings/Refresh). Light mode uses the Catppuccin Latte palette; the choice persists with the
  other display preferences and is applied on load. The app UI switches immediately; a terminal
  pane keeps the palette it was created with and adopts the new theme the next time it is created
  (new tab, reconnect, or reload), because the terminal's colors are fixed when it starts. Live
  terminal color-sync is tracked as a follow-up.

- Added real-time agent search/filter to the sidebar agents view: a compact text input appears
  above the agent list when any agents are present. Typing filters by agent title, meta (agent
  name + directory), workspace label, and tab label. Pressing Escape clears the filter; switching
  away from the agents view also clears it. Shows a "No matches" state with a clear button when
  the filter yields zero results.

- Added trailing voice-submit phrase detection (`bravely`, `gravely`, `briefly`, `lap`) to the
  mobile command input, so a spoken magic word sends the buffered dictation after a 1s
  confirmation delay. [PR #39](https://github.com/kcosr/herdr-web/pull/39)
- Added a mobile single-pane mode for split-pane tabs: touch devices now show only the selected
  pane by default, with a toggle to see the full split grid.
  [PR #39](https://github.com/kcosr/herdr-web/pull/39)
- Added a compact-controls toggle for the mobile special-keys row, defaulting to collapsed on
  mobile to save vertical space. [PR #39](https://github.com/kcosr/herdr-web/pull/39)
- Added a `POST`/`GET /api/mobile-mode` bridge endpoint and a mobile command-row toggle button
  that flip a `mobile-mode` presence flag in herdr-web's own data dir
  (`~/.local/share/herdr-web/mobile-mode` by default). herdr-web has no knowledge of what, if
  anything, reads the flag; a companion statusline script can check it directly to blank its
  output and save vertical space on mobile. [PR #39](https://github.com/kcosr/herdr-web/pull/39)
- Added a `--remote-bridge <url>` bridge CLI flag (repeatable) to register other herdr-web bridge
  instances (e.g. reached over Tailscale) as remote bridges. `/api/snapshot` now includes a
  `bridges` array describing each configured remote bridge (id, label, url), and a standalone
  `GET /api/bridges` endpoint returning the same list (`id`, `url`) without the session-snapshot
  round trip. The bridge proxies REST requests to an explicit allow-list of endpoints
  (`/api/remote/{bridge_id}/...`, GET and POST) and terminal WebSocket connections
  (`/ws/remote/{bridge_id}/terminal`) to the corresponding remote bridge. Paths outside the
  allow-list are rejected locally with 403; command-execution and upload endpoints are never
  forwarded. [PR #11](https://github.com/trillium/herdr-web/pull/11)
- The mobile command input is now backed by a locally running parlay server for phrase-triggered
  voice submit, replacing the previous native text input.
- Added tailnet origin auto-coverage: the bridge seeds its request policy with the tailnet short
  name it already resolves for `/api/capabilities`, so Host/Origin headers carrying that name
  pass without manual `--allow-host`/`--allow-origin` flags (same any-port semantics as an
  explicit `--allow-host` entry, covering `tailscale serve` proxies). Matching is exact-name
  only — never suffix or sub-domain — so it cannot weaken DNS-rebinding protection. A Tailscale
  start after the bridge still needs a restart.
- Added `GET /api/health` reporting bridge version/build stamp plus downstream (Herdr daemon)
  last-seen in one place: `ok`, `bridge_version`, `git_sha`, `build_time`, `protocol_version`,
  `web_compat`, and a `daemon` block with `reachable`, `version`, `protocol`, `last_seen_ms`,
  `last_check_ms`, and `last_error`. Last-seen is recorded at startup and refreshed by a
  background probe every 30s; failures flip reachability but keep the last good stamp.
  `scripts/doctor.sh` now checks it, and the endpoint is local-only like `/api/version` (not
  on the remote-bridge proxy allow-list).
- Added `scripts/voice-loop-trip.sh`, a synthetic herdr-web hop trip check: gates on
  `/api/health`, picks a live pane from `/api/snapshot`, POSTs a `voice-loop-trip`
  `command-submit` event, and asserts the echoed `request_id`, printing per-leg timings.
  It proves box-event in, submit-command out (fanned to `/ws/ui-events` subscribers) as one
  runnable check.
- Restored the user-facing voice-submit switch (Settings → Terminal → Voice submit (#52),
  default ON, persisted with the other display prefs): it gates both the `parlay-input`
  mount and the eval `voiceEnabled` flag, so Off renders a plain input and sends no eval
  voice traffic. The toggle gives the off switch back plus a visible state; current
  always-on behavior is preserved by the default.
- Added the client log pipeline (#52): the page beams input-loop events (eval POST status,
  SSE connected/dropped, fallback engaged, submit fired/dropped with guard reason) to
  a new `POST /api/client-log` bridge endpoint that appends them to the bridge file log.
  Small and sampled (eval-ok is sampled, repeats coalesce), kinds are an allow-list,
  and details carry statuses/guard reasons only — never box text — so the phone stops
  being a black box without widening what the log holds.
- Added the client-side submit fallback (task-qj0k1 backstop, #52): when the server eval
  path/SSE drops, the box still submits on the ender phrase locally. It fires ONLY
  while the stream is flagged down (tracked from the outside, since the wrapper
  reports no connection state) and stands down the moment the stream recovers, the
  countdown resolves, or the tail leaves the live buffer — and the tail re-verify
  against the live buffer means it can never double-submit with the server path.
- Hardened the herdr-web half of the voice loop (#53): beacon detail, tolerant tails, and a
  fallback proof. The client log gains an `ender-result` kind (advisory arm/cancel,
  server tail re-verify outcomes, fallback no-tail/stand-down), `sse-drop` carries the
  EventSource readyState at error time, stale `submit-dropped` verdicts carry the
  signal age (clock skew reads apart from a slow broadcast), and every other guard
  verdict is logged wherever a submit is dropped. The local tail matcher tolerates
  dictation spacing/case/punctuation ("send  it", "send, it", "Send-It") while
  still refusing word-internal matches ("resubmit"). Proof: both fallback transitions
  (eval-kill engages, eval-recovery stands down) plus the beacon vocabulary in Vitest,
  and a new `scripts/voice-submit-e2e.sh` that boots an isolated bridge and checks the
  beacon pipeline, submit validation/pane gating, and the `/ws/ui-events` handshake
  (companion to the live-target `scripts/voice-loop-trip.sh`). The voice toggle
  parser is pinned for every stored state (on/off/missing/corrupt). Redeploy picks
  the new bundle up through the documented `--delete` sync.

### Changed

- On phones the composer's "next agent" button now sits on the left of the input, away from Send, to prevent accidental taps. New Settings option "Next agent button" (Opposite Send, default / Beside Send) restores the old placement.

- Phone: the controls bar sits 12 px above the bottom edge on an iPhone with a home indicator
  (was 24 px), so the input row hugs the home indicator and the terminal gets the recovered
  height. The safe-area inset is counted once, in the bar's own padding
  ([#78](https://github.com/trillium/herdr-web/pull/78)).
- Phone: the "N devices viewing" pill no longer sits over the first terminal lines. It shows for
  4 seconds when the viewer count changes, then shrinks to a small count chip in the corner that
  reopens it ([#78](https://github.com/trillium/herdr-web/pull/78)).

- Phone portrait gives the terminal more of the screen: with keys shown at 440x956 it goes from
  587 px (61% of the height, 38 rows) to 717 px (75%, 47 rows). The tab strip and pane header are
  shorter and scale with the screen height. The controls bar is one main row (keys toggle, input,
  next pane, send); Esc/Tab/1-3, upload, and the Stage, Follow-on and statusline buttons sit in one
  scrolling tray above it while keys are shown (the keyboard button on the main row toggles it).
  The gap under the bar and the terminal's own padding are smaller. Desktop and landscape layouts
  are unchanged ([#76](https://github.com/trillium/herdr-web/pull/76)).
- A saved Settings > Display spacing > Bottom padding is reset to 0 once on phone-width screens.
  The controls bar clears the home indicator itself since #73, so the old manual padding was only
  a dead strip under the input. Set it again afterwards if wanted; it is not reset a second time ([#76](https://github.com/trillium/herdr-web/pull/76)).

- The voice-ender word (`bravely`, `gravely`, `briefly`, `lap`) submits again: the whole dictated
  text, minus the ender, goes to the pane and Enter is pressed, and the box refocuses so dictation
  can continue. It briefly staged without Enter ([#63](https://github.com/trillium/herdr-web/pull/63)).
  The Parlay eval engine must run with the personal `commands.json` for those phrases to fire ([#74](https://github.com/trillium/herdr-web/pull/74)).

- `/send` accepts up to 8 MiB (was 64 KiB), delivered in 128 KiB pieces so Herdr's ~1 MiB API
  request limit is never hit. Over the limit the bridge answers `400` with the size and the limit;
  the `/send` page and the composer say so before sending and keep the draft. Documented the measured
  limits in `docs/message-size-limits.md` ([#69](https://github.com/trillium/herdr-web/pull/69)).

- Merged upstream `kcosr/herdr-web` through `v0.6.2` (mobile terminal key rework with hold-repeat
  keys and a shortcut composer, reverse-proxy path prefixes for bridge URLs, WebSocket idle
  heartbeats, event-stream recovery, vendored Herdr compat refreshed to `v0.9.3`). The runtime
  minimum stays Herdr `v0.9.0` / terminal protocol `22`. Fork behavior is kept where it differs:
  C-c and C-d stay out of the quick-key strip, the key strip still hides behind the compact-controls
  toggle, and the fork's stage, follow-on, pin-cycle and mobile-mode buttons are unchanged
  ([#67](https://github.com/trillium/herdr-web/pull/67)).

- The voice line-ender now always refocuses the cleared command box on mobile, regardless of
  Settings -> Mobile -> "Focus command input after Send" (that setting still governs the manual
  Send/Stage buttons). The box is still cleared and remounted, so the stale-prefix guard is
  unchanged. Adds a `focus-after-stage` flight-recorder beacon (`active=<0|1> vvh=<px>`) so a phone
  test shows whether focus held; the beacon needs a rebuilt bridge binary (new allow-listed log
  kind) as well as `npm run build:web`
  ([#65](https://github.com/trillium/herdr-web/pull/65)).

- The voice-ender word (`bravely`, plus `gravely`/`briefly`/`lap`) now stages the dictated text
  into the pane instead of submitting it. The composer writes the text with no trailing Enter, keeps
  its existing guards (wrong-pane/duplicate/stale/not-ready/composing/empty) and its refocus-after-send
  behavior, and the user presses Enter or Send themselves. `POST /api/command-submit` gains an
  allow-listed `mode` of `submit` or `stage` (absent means `submit`, so a web/bridge version skew in
  either direction keeps the old behavior); a request with any other value is rejected. No change to
  the Send button, the Enter shortcuts, or the `/send` page
  ([#63](https://github.com/trillium/herdr-web/pull/63)).

- Voice line-ender countdown no longer shows a "Sending in Ns…" text hint (which shifted the layout); the input box background tints for the countdown instead.

### Fixed

- Opening a terminal on a remote host no longer answers the page's "who is watching" and
  "statusline hidden?" requests with `403 path not permitted by proxy allow-list`. The remote
  proxy now forwards `GET /terminal-connections/{terminal_id}`, `POST /terminal-connections/kick`
  and `GET`/`POST /mobile-mode` to a `--remote-bridge`, so the "N devices viewing" pill (with its
  Kick) and the phone's hide-statusline button work there, and the hub stops logging a warning
  every two seconds per open remote terminal. A `--remote-machine` remote has no bridge of its
  own, so the hub answers for it: viewers are the hub's own clients of that terminal, and the
  hide-statusline button is hidden because there is no flag to flip. Command execution, the full
  connection list and the priority/nickname mutations stay blocked. Needs a rebuilt bridge binary
  on the hub plus `npm run build:web`.
  [PR #84](https://github.com/trillium/herdr-web/pull/84).
- Tapping or clicking a URL that an agent (pi) printed as an OSC 8 hyperlink did nothing in the
  browser: ghostty-web 0.4.0 cannot resolve the link target, and the cell lookup stopped there
  instead of falling back to the visible text. It now falls back, so URL-shaped links open again.
  ([#82](https://github.com/trillium/herdr-web/pull/82))

- Tapping a pane in the list could open a different pane (for example tapping Porter and landing
  on Zephyr). Shared navigation publishes each tap to the bridge and follows the bridge's selected
  pane back, but a remote bridge cannot accept that publish (the proxy allow-list returns 403), so
  every tap on a remote host snapped to that host's herdr-focused pane; on a local bridge a slow
  or failed publish did the same. Remote hosts now navigate independently, a local tap holds until
  the bridge confirms it or another client moves the selection, and the page URL follows the
  selected pane instead of freezing at the first one, so a reload no longer restores a stale pane
  ([#75](https://github.com/trillium/herdr-web/pull/75)).
- Long messages sent from the phone could arrive with their start missing. The bridge's 1 MiB
  replay window evicts the `CSI ? 2004 h` an agent TUI sends once at startup, so a client joining
  later believed the pane did not accept bracketed paste and sent long text raw, which Claude
  Code cuts down to its tail. The bridge now tracks bracketed-paste mode across the whole output
  stream and replays it in front of the window. Needs a rebuilt bridge binary ([#74](https://github.com/trillium/herdr-web/pull/74)).
- A send while the terminal socket was not open reported success, cleared the draft and lost the
  text. The composer now keeps the draft and says "Not connected; nothing was sent", and a socket
  that drops part-way through a split message says so instead of leaving the rest queued for a
  later keypress ([#74](https://github.com/trillium/herdr-web/pull/74)).

- Phone terminal now fills the screen: the grid is fitted to the full pane width (the unused
  scrollbar-gutter reserve is dropped on phone-size and touch viewports), side gutters are trimmed,
  the controls bar runs to the bottom edge and clears the home indicator itself, and the "Jump to
  present" pill collapses to a corner icon so it no longer covers the last lines. Re-fits on
  rotation and soft-keyboard show/hide. Desktop layout is unchanged.

- Uploading a file into a pane of a remote bridge (`/api/remote/{bridge_id}/uploads`) no longer
  fails with 403 "path not permitted by proxy allow-list". The proxy now forwards `uploads`
  unchanged, so the remote bridge applies its own origin, size, and filename rules; `command`,
  `command-submit`, and `launcher-presets/launch` stay blocked. Refused proxy paths are now logged
  at warn level with the bridge id and path. Needs a rebuilt bridge binary on the proxying bridge.

- Long composer and `/send` messages no longer reach an agent TUI as only their tail. Multi-line or
  1 KiB+ text is now sent as a bracketed paste (composer: when the pane enabled bracketed paste;
  `/send`: when Herdr reports an agent in the pane), one paste per 128 KiB piece, in order. See
  `docs/message-size-limits.md` ([#69](https://github.com/trillium/herdr-web/pull/69)).

- Mobile: terminal text no longer renders under the iOS status bar / Dynamic Island; the app shell now
  honors `env(safe-area-inset-top)` (the manual top inset acts as a minimum).

- Restored mobile sizing for the input composer: a small-viewport breakpoint gives the
  composer bar a taller input row, roomier keys, and a wider send target on phone
  viewports (desktop keeps the 34px grid), and the touch glyphs grow to a comfortable
  thumb size while staying inside the button grid.

- Fixed `scripts/tailnet-bridge-check.sh` reporting every host `UNREACHABLE`. Its host parser
  required a dotted DNS name, so it skipped all real `tailscale status` rows (short hostnames)
  and latched onto the Funnel footer URL including its `https://` scheme, producing a URL curl
  can never resolve. It now reads the short hostname column and skips footer lines.
- Cleaned stale hashed bundles out of the live bridge static dir (#52) and documented the
  redeploy cleanup: content-hashed `web/dist` assets accumulate in
  `~/.local/share/herdr-web/dist` when deploys copy without deleting, so the redeploy
  procedure (web README) now syncs with deletion and prunes hashed assets no live file
  references (transitively from `index.html`).

### Removed

- Removed the C-c and C-d buttons from the terminal quick-key strip (Tab stays)
  ([#55](https://github.com/trillium/herdr-web/pull/55)).

## [0.6.2] - 2026-10-07

### Added

- Allow configured bridge URLs to include a reverse-proxy path prefix for same-origin multi-bridge
  deployments. [PR #94](https://github.com/kcosr/herdr-web/pull/94), contributed by
  [Will Hampson (@Whamp)](https://github.com/Whamp).

### Changed

- Refresh vendored Herdr compatibility to v0.9.3, retaining terminal protocol 22 and the
  v0.9.0 runtime minimum. [PR #95](https://github.com/kcosr/herdr-web/pull/95).
- Automatically increment Android `versionCode` and stamp `versionName` in the tagged release
  commit, keeping repeated builds of that release on the same Android version.
  [PR #91](https://github.com/kcosr/herdr-web/pull/91).
- Document APK package, signature, alignment, and update-signer checks, and clarify debug signing.
  [PR #91](https://github.com/kcosr/herdr-web/pull/91) by
  [Will Hampson (@Whamp)](https://github.com/Whamp).

### Fixed

- Recover structural and activity event streams after lost events or disconnects, refresh
  snapshots on resubscription, and release disconnected browser readers.
  [PR #95](https://github.com/kcosr/herdr-web/pull/95).
- Send protocol-level pings on idle browser WebSockets and close connections that do not return peer
  traffic within 15 seconds, removing dead transports without claiming to detect frozen JavaScript.
  [PR #93](https://github.com/kcosr/herdr-web/pull/93), contributed by
  [Will Hampson (@Whamp)](https://github.com/Whamp).

## [0.6.1] - 2026-09-12

### Added

- Add a non-repeating Enter key at the end of the expanded mobile arrow row, also selectable
  for shortcuts such as Alt+Enter. [PR #89](https://github.com/kcosr/herdr-web/pull/89).

- Add mobile terminal keys with hold-repeat and a shortcut builder for Ctrl, Shift, and Alt
  combinations with special or printable keys. [PR #89](https://github.com/kcosr/herdr-web/pull/89),
  building on [PR #63](https://github.com/kcosr/herdr-web/pull/63) by
  [Will Hampson (@Whamp)](https://github.com/Whamp).

### Changed

- Keep Esc, Tab, C-c, C-d, and 1/2/3 in the mobile quick-key row. The neutral keyboard icon
  expands Backspace, arrows, and navigation keys, with a keyboard-plus shortcut toggle inside.
  [PR #89](https://github.com/kcosr/herdr-web/pull/89).
- Share the same keys between direct input and shortcut building. Show the selected chord with
  Send and Cancel actions; tapping the selected key again clears it while retaining modifiers.
  Sending, cancelling, or collapsing the keyboard exits shortcut mode without changing the
  command draft.
  [PR #89](https://github.com/kcosr/herdr-web/pull/89).

### Fixed

- Preserve terminal or command-field focus when tapping mobile quick keys, shortcut keys,
  or modifier toggles so the soft keyboard can stay open.
  [PR #89](https://github.com/kcosr/herdr-web/pull/89).

- Keep held mobile terminal keys repeating through UI updates, and send conventional
  modified Backspace, Tab, and Escape input without requiring an extended keyboard protocol.
  [PR #89](https://github.com/kcosr/herdr-web/pull/89).

- Start mobile terminal refit retries after the current terminal renderer mounts, so a slow tab
  switch cannot leave the terminal at its initial keyboard-sized height.
  [PR #90](https://github.com/kcosr/herdr-web/pull/90).

## [0.6.0] - 2026-09-07

### Breaking Changes

- Require Herdr v0.9.0 or newer with terminal protocol 22.
  [PR #88](https://github.com/kcosr/herdr-web/pull/88).

### Changed

- Refresh the minimal Herdr compatibility code for v0.9.0 while retaining the existing
  per-terminal ANSI rendering, browser input, and shared-view behavior.
  [PR #88](https://github.com/kcosr/herdr-web/pull/88).

### Fixed

- Use the browser's active space as the source for new-space launch directories,
  respecting Herdr's `terminal.new_cwd` policy instead of another client's focus.
  [PR #88](https://github.com/kcosr/herdr-web/pull/88).
- Require explicit confirmation before closing a primary workspace and its related workspaces.
  [PR #88](https://github.com/kcosr/herdr-web/pull/88).
- Subscribe to live agent activity before establishing the initial status snapshot.
  [PR #88](https://github.com/kcosr/herdr-web/pull/88).

## [0.5.2] - 2026-09-07

### Added

- Add an optional mobile “Focus command input after Send” setting, off by default,
  to refocus the cleared command field for continued typing.
  [PR #85](https://github.com/kcosr/herdr-web/pull/85).

- Added an opt-in desktop command composer under Settings → Terminal for editing multiline input
  before sending it, without changing desktop terminal selection, scrolling, or cursor
  behavior. [PR #82](https://github.com/kcosr/herdr-web/pull/82), contributed by
  [Andreas Ahrens (@AndreasAhrens)](https://github.com/AndreasAhrens).

### Fixed

- Redraw idle Windows terminal selections and scrolling with cursor blinking disabled,
  and apply cursor-blink changes immediately to mounted terminals.
  [PR #87](https://github.com/kcosr/herdr-web/pull/87).

- Add a Terminal setting for cursor blinking and default it off on Windows. When it is
  off, render only for terminal updates and interactions instead of repainting the
  high-DPI canvas continuously, avoiding severe lag in large Windows browser windows.
  [PR #86](https://github.com/kcosr/herdr-web/pull/86).

- Discard late keyboard composition updates for 250 ms after command Send or Stage so
  submitted dictation cannot immediately repopulate the replacement input. Preserve existing
  field replacement and focus behavior; ordinary non-composing typing and paste remain accepted.
  New composition started within this brief window can also be discarded.
  [PR #85](https://github.com/kcosr/herdr-web/pull/85).

- Update locked development dependencies to established security-patched releases for the
  Capacitor, lint, test, and frontend build tools, preserving cross-platform optional packages.
  [PR #85](https://github.com/kcosr/herdr-web/pull/85).

- Focus the enabled desktop command composer on terminal attach and navigation focus requests,
  after closing Settings, and after Send, including Ctrl+Enter and Cmd+Enter. Direct terminal
  clicks retain focus through reconnects and immediately after a default focus request. Desktop
  Stage focuses the terminal to edit or run the staged input; mobile keyboard behavior
  remains unchanged. [PR #82](https://github.com/kcosr/herdr-web/pull/82).

- Keep unsent desktop and mobile command drafts per bridge and pane while navigating, until
  sent, staged, or the pane is confirmed closed. Drafts remain in memory for the current browser
  tab only. [PR #82](https://github.com/kcosr/herdr-web/pull/82).

- Fixed desktop terminal copy shortcuts so copying selected text no longer also sends Ctrl+C to
  the PTY; Ctrl+C without a selection and Ctrl+C on macOS retain their normal interrupt behavior.
  [PR #84](https://github.com/kcosr/herdr-web/pull/84), contributed by
  [Andreas Ahrens (@AndreasAhrens)](https://github.com/AndreasAhrens).

## [0.5.1] - 2026-09-04

### Added

- Added a bundled JetBrainsMono Nerd Font Mono fallback for special terminal and LLM output glyphs
  on devices without an accessible Nerd Font.
  [PR #74](https://github.com/kcosr/herdr-web/pull/74), contributed by
  [Craig P. Motlin (@motlin)](https://github.com/motlin).

### Changed

- Replaced the terminal "⚠ Multiple Connections" conflict card with a passive "N devices viewing"
  indicator. Nothing in the websocket path ever enforced the priority lockout that card implied —
  every attached client has always received output — so the warning and its ↑/↓ priority controls
  described a conflict that did not exist. The nickname and priority REST endpoints are unchanged.

- Uploads now keep the original filename instead of failing on a name collision. Uploading
  `image.png` a second time saves it as `image-1.png` (then `image-2.png`, ...) alongside the first
  file rather than returning `409 file exists`; `?overwrite=true` remains the only way to replace
  an existing upload. Supplied filenames are still reduced to a basename, so path separators and
  `..` segments cannot escape the upload directory.

- Agent rows in the sidebar now use the workspace or tab label as their title instead of the
  agent binary name, which was identical across every row. The promoted label is dropped from
  the row subtitle so it is not shown twice. Rows without a workspace or tab label keep their
  previous title.

- Terminal mount no longer emits redundant resize sends. Mount, the `ResizeObserver`'s initial
  callback, the font-preload completion, and `document.fonts.ready` all fire within a few ms of
  each other on a fresh pane and each sent its own resize — one full reflow/redraw round trip
  apiece. They now coalesce to the last one in a 120 ms window, which is barely noticeable on a
  local bridge but visibly faster over a remote-proxied (double-hop) connection.

- Made the parlay-backed command composer the single terminal input experience at every viewport
  width and pointer type. Previously the composer (key strip, expanding/voice input, stage/send
  buttons) rendered only on touch devices (`(hover: none) and (pointer: coarse)`); wide desktop
  viewports had no composer and typed directly into the terminal. Desktop now gets the same input
  bar, layout, styling, and key handling — parlay owns input everywhere. Renamed `ParlayMobileInput`
  → `ParlayInput` to reflect that it is no longer mobile-specific. Terminal focus-on-attach
  (`autoFocus`) and wheel scroll speed remain tuned per pointer device.
  [PR #22](https://github.com/trillium/herdr-web/pull/22)
- The "Same origin" backend entry now leads with the machine's own Tailscale tailnet name
  (e.g. `macbook.tailnet.ts.net:8787`) instead of the generic "Same origin" label, so an agent
  reachable at `http://localhost:PORT` advertises a name another device on the tailnet can
  actually connect to. The served origin stays visible as the entry's subtitle. The bridge
  resolves its tailnet name server-side via `tailscale status --json` (`Self.DNSName`) and
  reports it in `GET /api/capabilities` as `tailnet_name`, resolving it at most once and caching
  the result. When Tailscale is absent, stopped, or the machine is not on a tailnet, the field is
  omitted and the UI falls back to the previous "Same origin" behavior.
  [PR #23](https://github.com/trillium/herdr-web/pull/23)
- Made `@parlay/client` a permanently optional, local-only, never-published dependency so fresh
  worktrees and CI build cleanly when the local `web/local-deps/parlay-client` symlink is absent.
  It is no longer referenced in `web/package.json`/`web/package-lock.json` (so `npm ci` never
  resolves it from a registry); the Vite resolver picks up the symlink for `vite dev`, tests, and
  production builds when present, builds without the symlink externalize it, and `ParlayInput`'s
  guarded dynamic import falls back to a plain text input at runtime when the module is absent.
  Removed the dead `vite.config.ts`
  stub module and the duplicate `web/src/@parlay-client.d.ts` type shim (the canonical ambient
  declaration is `web/types/parlay-client.d.ts`).
  [PR #18](https://github.com/trillium/herdr-web/pull/18)
- Refreshed the vendored `herdr-compat` crate to the herdr `v0.8.0` baseline (wire protocol `19`,
  up from `v0.7.2`/protocol `16`): copied the exact-compared API schema surface and the
  `protocol::wire` body, added minimal `input`/`raw_input`/`popup_size` supporting shims for the
  new upstream types they reference, and migrated the bridge's launcher agent-split to herdr
  `v0.8.0`'s redesigned `agent.start` (which now starts a managed agent in an existing pane instead
  of creating and placing the pane itself).
- Compress terminal output with gzip when the client and bridge both support it.
  [PR #59](https://github.com/kcosr/herdr-web/pull/59)
- Stop blinking the terminal cursor on touch devices so idle terminals do not keep redrawing.
  Desktop cursors still blink.
  [PR #60](https://github.com/kcosr/herdr-web/pull/60)

### Fixed

- Fixed `npm run test` failing outright on a clean checkout without the optional
  `web/local-deps/parlay-client` symlink. `vite build` externalizes `@parlay/client` when the
  symlink is absent, but Vitest had no equivalent, so five test files failed to *transform* with
  "Failed to resolve import" — a build-time resolution error that the guarded
  `try { await import(...) }` in `ParlayInput.tsx` cannot catch. Vitest now resolves the missing
  package to a virtual module that throws on evaluation, so the dynamic import rejects exactly as
  an externalized specifier does in production and the parlay tests self-skip as they were written
  to. Scoped to Vitest; `vite build` output is unchanged.

- Fixed a second client on the same terminal rendering a blank screen. The bridge multiplexes one
  daemon attach out to every websocket client, but the daemon only repaints on a *fresh* attach and
  a broadcast receiver only sees frames sent after it subscribes — so a client joining a live
  terminal saw nothing until the pty next wrote, i.e. forever on an idle shell. Each shared session
  now keeps a bounded window (1 MiB) of the most recent output and hands it to a joining client as
  its first frame, taken under the same lock as the subscription so there is no gap and no
  duplicate repaint.

- Fixed one client's window size clobbering everyone else's. Every connecting client used to push
  its own `cols`/`rows` straight through to the shared pty, so a phone joining shrank the desktop
  and a desktop joining made the phone unreadable. The pty is now sized to the smallest connected
  client on each axis, recomputed on connect, disconnect and resize, and sent only when the
  coalesced size actually changes. A client reporting a zero width or height — mobile Safari before
  layout settles, or a backgrounded PWA — is ignored rather than counted, so it cannot pull the
  shared pty to nothing. The last client leaving no longer resizes.

- Fixed Safari and iOS rendering a blank page. The optional parlay voice sidecar listens on a
  separate origin (port 4242), which this page's `connect-src 'self' data:` CSP blocks. Chrome
  reports that block as an async `error` event, but WebKit throws `SecurityError` out of the
  `EventSource` constructor; the throw escaped the React effect and took the entire tree down with
  it, so the terminal never rendered. The stream is now opened defensively and a construction
  failure degrades to the plain input the component already falls back to. Parlay voice-submit
  itself still cannot reach a cross-origin sidecar under this CSP; only the blank page is fixed.

- Fixed the web client sending a zero terminal size. A pane measured mid-layout — iOS Safari during
  a dynamic-viewport transition, or a PWA restoring from the background — reports 0 columns or rows,
  and that measurement was forwarded as a real resize. It is now treated as no measurement at all:
  nothing is sent and the pane is re-measured on the next frame until it settles.

- Fixed `--allow-host` rejecting an explicitly allow-listed hostname whenever the `Host` header's
  port differed from `--port` (or was absent). This broke reverse-proxy setups such as
  `tailscale serve --https=8443 http://127.0.0.1:8787`, where static assets loaded but every
  `/api/*` call returned 403. An explicit `--allow-host` match is the operator's opt-in and now
  wins regardless of the `Host` port; the port check remains in force as DNS-rebinding protection
  for every host that is not allow-listed, including the unspecified-bind bare-IP and `bind_host`
  fallbacks.

- Fixed a typing hitch on desktop while an agent was actively producing output. Snapshot updates
  (the 10s poll, agent-status activity bursts, and shared selection events) reconciled the whole
  app tree synchronously and blocked terminal keystroke handling on the main thread. Those updates
  are now applied as low-priority React transitions, so keystrokes stay responsive and panel
  updates remain interruptible.

- Fixed parlay voice-submit never working in built apps. Production builds externalized
  `@parlay/client` unconditionally, emitting a stub the browser could never load, so every
  deployed build silently fell back to the plain input and trailing phrases such as "bravely" did
  not send. Builds made on a machine with the local `web/local-deps/parlay-client` symlink now
  bundle the real client, and the entry is resolved from that package's own `exports`/`main`
  instead of a hardcoded `dist/index.js`. Builds without the symlink are unchanged: the specifier
  is still externalized and the input degrades to a plain text field. Note that this makes
  `web/dist` (and therefore release tarballs) depend on whether the build host had the symlink.

- Fixed the mobile "next agent" / "previous agent" command doing nothing: the parlay command
  context's `tabs.next`/`tabs.prev` hooks were no-op stubs, so typing or speaking "next agent"
  (or "next tab" / "previous agent") in the mobile command input never switched panes. They now
  route through the same tested `nextVisibleAgentPaneEntry` + `focusPane` navigation used by the
  desktop ArrowUp/ArrowDown shortcut, matching its wrap-at-ends behavior.
  [PR #19](https://github.com/trillium/herdr-web/pull/19)
- Fixed the terminal view being torn down by an uncaught `TypeError: crypto.randomUUID is not a
  function` whenever the mobile command input mounted on a page served over plain HTTP to a
  non-localhost origin (LAN IP, `.local` name, Tailscale address) — i.e. every real phone/tablet
  session. `crypto.randomUUID` is secure-context only and `http://localhost` counts as secure, so
  local dev never hit it. Session id generation now goes through a shared `randomId()` helper that
  falls back to `crypto.getRandomValues` (not secure-context gated, so the ids stay
  collision-resistant and unguessable across tabs) and then to a clock/`Math.random` last resort.
  `bridge.tsx`'s backend id generation was already guarded and now shares the same helper.
  [PR #17](https://github.com/trillium/herdr-web/pull/17)
- Fixed `npm run check` failing in `web/` with 7 ESLint errors in `ParlayMobileInput.tsx`
  (four `react-hooks/rules-of-hooks` from hooks called below the no-parlay early return, three
  `no-explicit-any`). Hooks are now unconditional and the parlay client is properly typed; the
  no-parlay path still renders a plain input, now with test coverage.
  [PR #17](https://github.com/trillium/herdr-web/pull/17)
- Fixed herdr-web rejecting the herdr `v0.8.0` daemon at startup with "protocol 19 is newer than
  this herdr-web bridge supports": the vendored protocol constant is now `19`, so the bridge's
  terminal-attach accept range (`16..=PROTOCOL_VERSION`) admits protocol `19` daemons while still
  rejecting protocol `15` and older.
- Fixed herdr-web compatibility with herdr 0.8.0+: the bridge automatically allows
  `http://localhost` origins to work around herdr 0.8.0's CORS origin check that only
  permits localhost/127.0.0.1. Users serving herdr-web from a non-localhost address
  (machine hostname, Tailscale name, remote IP) should pass
  `--allow-origin http://HOSTNAME:PORT` when launching the bridge, or configure herdr
  itself with an `--allow-origin` flag for the serving hostname.
- Join canvas-wrapped HTTP(S) URLs when copying from a mobile terminal.
  [PR #61](https://github.com/kcosr/herdr-web/pull/61)

- Upload conflicts are now atomically de-duplicated by default: re-uploading `image.png` lands as
  `image-1.png` instead of prompting to replace the original, including when uploads race. Turn off
  automatic conflict renaming under Settings → Terminal → Uploads to keep the Replace or Cancel
  prompt. Existing files are replaced only after explicit confirmation.
  [PR #77](https://github.com/kcosr/herdr-web/pull/77), contributed by
  [Trillium Smith (@trillium)](https://github.com/trillium).

### Removed

## [0.5.0] - 2026-08-21

### Breaking Changes

- The bridge now requires Herdr `v0.8.2` or newer reporting terminal protocol `20`. Herdr
  `v0.8.0` and `v0.8.1` daemons (protocol `19`) are rejected at startup.
  [PR #69](https://github.com/kcosr/herdr-web/pull/69)

### Changed

- Refreshed the vendored Herdr compatibility sources to the `v0.8.2`/protocol `20` baseline.
  The new protocol `20` server message variants (`TerminalBell`, `GraphicsFile`,
  `GraphicsTransmissionRetired`) decode but are ignored by the bridge, adding no new behavior.
  [PR #69](https://github.com/kcosr/herdr-web/pull/69)
- Compress terminal output with gzip when the client and bridge both support it.
  [PR #59](https://github.com/kcosr/herdr-web/pull/59), contributed by
  [Will Hampson (@Whamp)](https://github.com/Whamp).
- Changed the Attention agent sort to break ties within an attention band by the most recent agent
  status change, matching Herdr's Priority agent panel, and kept the existing bridge, Space, and tab
  order as the fallback for agents with no recorded transition.
  [PR #68](https://github.com/kcosr/herdr-web/pull/68), contributed by
  [Craig P. Motlin (@motlin)](https://github.com/motlin).
- Stop blinking the terminal cursor on touch devices so idle terminals do not keep redrawing.
  Desktop cursors still blink.
  [PR #60](https://github.com/kcosr/herdr-web/pull/60), contributed by
  [Will Hampson (@Whamp)](https://github.com/Whamp).

### Fixed

- Join canvas-wrapped HTTP(S) URLs when copying from a mobile terminal.
  [PR #61](https://github.com/kcosr/herdr-web/pull/61), contributed by
  [Will Hampson (@Whamp)](https://github.com/Whamp).

## [0.4.3] - 2026-08-17

### Added

- Added an optional screen-reader text mirror for visible terminal contents, with bounded updates
  and concealed-cell filtering. [PR #64](https://github.com/kcosr/herdr-web/pull/64), based on the
  concept proposed by
  [shuv (@shuv1337)](https://github.com/shuv1337) in
  [PR #37](https://github.com/kcosr/herdr-web/pull/37).

### Fixed

- Improved keyboard focus behavior for dialogs and action menus: modal focus stays contained,
  menus support arrow, Home, and End navigation, Tab exits menus normally, and dismissing an
  overlay restores its opener. [PR #62](https://github.com/kcosr/herdr-web/pull/62), based on work
  proposed by [shuv (@shuv1337)](https://github.com/shuv1337) in
  [PR #37](https://github.com/kcosr/herdr-web/pull/37).

## [0.4.2] - 2026-08-15

### Added

- Added `npm run dev` to supervise the bridge and Vite HMR server together, wait for bridge
  readiness, proxy API and WebSocket traffic, and stop both processes cleanly.
  [PR #57](https://github.com/kcosr/herdr-web/pull/57), based on work proposed by
  [Hopkins (@LosEcher)](https://github.com/LosEcher) in
  [PR #51](https://github.com/kcosr/herdr-web/pull/51).
- Declared the existing Herdr logo as the browser favicon.
  [PR #56](https://github.com/kcosr/herdr-web/pull/56), contributed by
  [Craig P. Motlin (@motlin)](https://github.com/motlin).

### Changed

- Static bridge responses now explicitly revalidate HTML and public files while caching successful
  content-hashed Vite assets as immutable. Error responses are never marked immutable.
  [PR #57](https://github.com/kcosr/herdr-web/pull/57), based on work proposed by
  [Hopkins (@LosEcher)](https://github.com/LosEcher) in
  [PR #51](https://github.com/kcosr/herdr-web/pull/51).

### Fixed

- Fixed CJK and other IME terminal input so preedit stays local, committed text is sent exactly
  once, canceled composition is discarded, and the candidate window and visible preedit stay near
  the terminal cursor. [PR #58](https://github.com/kcosr/herdr-web/pull/58), based on work proposed
  by [Hopkins (@LosEcher)](https://github.com/LosEcher) in
  [PR #51](https://github.com/kcosr/herdr-web/pull/51).
- Fixed icons rendering slightly off-center in square icon buttons (sidebar section header
  actions and the tab bar's new-tab button) by resetting the user-agent button padding, and
  removed the per-icon transform that compensated for it.
  [PR #55](https://github.com/kcosr/herdr-web/pull/55), contributed by
  [Philippe SEGATORI (@tigitz)](https://github.com/tigitz).

## [0.4.1] - 2026-08-05

### Breaking Changes

- Herdr `v0.8.0` or newer with terminal protocol exactly `19` is now required. The bridge rejects
  the previous protocol `17` baseline and other unreviewed protocols instead of attempting a
  backward-compatible wire fallback. [PR #48](https://github.com/kcosr/herdr-web/pull/48)

### Added

- Added a contextual Move Space mode to the Spaces menu. The selected space card becomes draggable,
  retains a cancel control and arrow/Home/End keyboard support, mutes unrelated sidebar actions
  until the move is completed or canceled, and moves worktree groups atomically within their host's
  canonical workspace order. [PR #48](https://github.com/kcosr/herdr-web/pull/48)
- Added persistent expand/collapse controls to grouped Agents, Tabs, and Spaces headers, including
  independent, visually nested host and workspace controls for Host + workspace grouping and a
  bulk expand/collapse control for the current Agents or Tabs list.
  [PR #47](https://github.com/kcosr/herdr-web/pull/47)
- Added a default-off Display setting that combines same-named workspaces across hosts when using
  Workspace grouping, while retaining host context on each agent or pane row.
  [PR #47](https://github.com/kcosr/herdr-web/pull/47)

### Changed

- Refreshed the minimal vendored Herdr compatibility sources to the `v0.8.0`/protocol `19`
  baseline, including the current API schemas, terminal wire definitions, and input model shims.
  [PR #48](https://github.com/kcosr/herdr-web/pull/48)
- Follow Herdr's canonical workspace order when atomic worktree groups are reordered.
  [PR #48](https://github.com/kcosr/herdr-web/pull/48)
- Simplified Workspace grouping in the Agents and Tabs sidebars to show workspace-only group
  headers and move host context into each detail row. Host + workspace grouping keeps its nested
  host and workspace headers. [PR #47](https://github.com/kcosr/herdr-web/pull/47)

### Fixed

- Fixed built-in agent launches against Herdr `v0.8.0` by waiting for a newly created pane's shell
  to become available before starting the managed agent.
  [PR #48](https://github.com/kcosr/herdr-web/pull/48)

## [0.4.0] - 2026-07-30

### Breaking Changes

- Herdr `v0.7.5` or newer with terminal protocol exactly `17` is now required. The bridge rejects
  older protocol `16` daemons and unreviewed newer protocols rather than attempting a
  backward-compatible wire fallback. [PR #45](https://github.com/kcosr/herdr-web/pull/45)
- Removed the obsolete `custom_status` field from bridge snapshots and activity events; agent
  presentation now uses Herdr's `state_labels`, title, display-agent, and status fields.
  [PR #45](https://github.com/kcosr/herdr-web/pull/45)
- Changed the default ungrouped Tabs and Spaces sidebar presentation to compact rows with inline
  host, Space, and tab context instead of contextual headers. Agent panes in Tabs also use the
  Agents row presentation and agent-aware ordering by default. Choose a grouping mode to restore
  contextual headers, or disable Agent features in Tabs to restore generic pane rows and the
  original tab order. [PR #41](https://github.com/kcosr/herdr-web/pull/41)

### Added

- Added a default-on client-local Sync navigation setting. Browser tabs and windows with sync off
  can view different panes through the same bridge without publishing or following shared pane
  selection or changing Herdr's focused tab through ordinary navigation.
  [PR #42](https://github.com/kcosr/herdr-web/pull/42)
- Added default-on Agent features in Tabs, including consistent Agents row metadata and pin
  placement, agent-aware sorting, and pinned-only and active-only filters. Non-agent tabs remain
  visible at the bottom of agent-aware sorts; disabling the setting restores generic pane rows.
  [PR #41](https://github.com/kcosr/herdr-web/pull/41)
- Added multi-host Spaces controls: Spaces can be shown as a flat list with host context or grouped
  under host headers, and the default-on Multi-host Space selection setting can be disabled to limit
  Space-scoped Agents, Tabs, and Notes to one globally selected Space. All scope remains unchanged.
  [PR #41](https://github.com/kcosr/herdr-web/pull/41)

### Changed

- Refreshed the minimal vendored Herdr compatibility sources to the `v0.7.5`/protocol `17` baseline,
  including the current API schemas and terminal wire definitions.
  [PR #45](https://github.com/kcosr/herdr-web/pull/45)
- Updated launching for Herdr `v0.7.5`: built-in agents use the managed `agent.start` flow after the
  destination pane is created. The bridge waits for interactive readiness and rolls back its new
  tab or pane after rejection, early process exit, or timeout. Custom launcher presets continue to
  execute their exact configured `argv`. [PR #45](https://github.com/kcosr/herdr-web/pull/45)
- Store the Sync navigation setting browser-wide while keeping sync-off pane selections only in
  memory. The app no longer creates per-tab navigation storage records.
  [PR #43](https://github.com/kcosr/herdr-web/pull/43)
- Simplified agent-row metadata by removing generic status text already communicated by the status
  indicator and badge, while retaining bridge-defined state labels.
  [PR #41](https://github.com/kcosr/herdr-web/pull/41)

### Fixed

- Cleared and remounted the mobile terminal command field after Send or Stage so stale native input
  cannot prefix the next command. [PR #44](https://github.com/kcosr/herdr-web/pull/44), with an
  earlier implementation contributed by
  [Alexander Makarov (@AlexanderMakarov)](https://github.com/AlexanderMakarov) in
  [PR #38](https://github.com/kcosr/herdr-web/pull/38).
- Fixed client-local navigation synchronization across reloads, reconnects, lagging snapshots, and
  rapid multi-client selection races. Sync-off split navigation now stays local, and independent
  clients no longer rewrite shared navigation persistence. After a bridge restart, the focused
  Herdr pane now seeds shared navigation so synced clients immediately converge.
  [PR #43](https://github.com/kcosr/herdr-web/pull/43)

## [0.3.3] - 2026-07-19

### Added

- Added Grok and OpenCode agent icons in the Agents sidebar and create-menu launch choices.
  [PR #36](https://github.com/kcosr/herdr-web/pull/36)
- Added built-in launcher presets for Grok and OpenCode (`builtin:grok`, `builtin:opencode`).
  [PR #36](https://github.com/kcosr/herdr-web/pull/36)
- Added optional `builtins` allowlist/order in `launcher-presets.json` so the create menu can show a
  subset of built-ins without PATH probing. Omitting `builtins` keeps the full default set; `[]`
  hides all built-ins (custom presets still appear). Short names (`shell`) and full ids
  (`builtin:shell`) are accepted; unknown entries warn and are ignored.
  [PR #36](https://github.com/kcosr/herdr-web/pull/36)

### Fixed

- Kept the first selected character anchored during mobile endpoint dragging, aligned the loupe caret
  with the selected row, and centered a hollow drag handle over the anchored character.
  [PR #35](https://github.com/kcosr/herdr-web/pull/35)

## [0.3.2] - 2026-07-07

### Breaking Changes

- Users must upgrade Herdr to `v0.7.2` or newer before upgrading herdr-web. The bridge now requires
  a Herdr daemon with protocol `16` because browser snapshots use Herdr's native
  `session.snapshot` API.
  [PR #32](https://github.com/kcosr/herdr-web/pull/32)

### Added

- Added an Agents-view active-status filter that shows only agents currently
  marked working, blocked, or done, with grouped views hiding empty groups after
  filtering. [PR #31](https://github.com/kcosr/herdr-web/pull/31)

### Changed

- Refreshed the vendored Herdr compatibility baseline to `v0.7.2`, including protocol `16`, native
  session snapshots, layout/scroll event schema drift, and terminal observe/control wire messages.
  [PR #32](https://github.com/kcosr/herdr-web/pull/32)
- Changed `/api/snapshot` to use one native Herdr `session.snapshot` request instead of separate
  workspace, tab, pane, and per-tab layout requests.
  [PR #32](https://github.com/kcosr/herdr-web/pull/32)

## [0.3.1] - 2026-07-03

### Added

- Added bridge-owned configurable launcher presets for the create menu, including argv-based custom
  agent commands, optional Herdr agent hints, and horizontally scrollable launch choices.
  [PR #30](https://github.com/kcosr/herdr-web/pull/30)
- Documented macOS x86_64 desktop tarball support alongside Linux x86_64 and macOS ARM64 release
  artifacts.
  [PR #30](https://github.com/kcosr/herdr-web/pull/30)
- Refreshed the vendored Herdr compatibility baseline to `v0.7.1` for launcher preset agent hints.
  [PR #30](https://github.com/kcosr/herdr-web/pull/30)

### Fixed

- Fixed mobile sidebar space selection so tapping a space updates the scoped Tabs list instead of
  snapping back to tabs from the previously selected pane.
  [PR #29](https://github.com/kcosr/herdr-web/pull/29)
- Fixed a bridge reattach race where a client reconnecting right after the last viewer left a
  terminal could be rejected by the daemon with `already has an attached client` and shown a
  permanent `Attached elsewhere` error; the bridge now shuts detached attach connections down and
  reattaches only after the pending detach has been delivered.
  [PR #26](https://github.com/kcosr/herdr-web/pull/26)
- Stopped detached terminal attach connections from leaking a blocked reader thread and an open
  socket on both the bridge and daemon sides after every pane switch.
  [PR #26](https://github.com/kcosr/herdr-web/pull/26)
- Serialized concurrent first attaches per terminal in the bridge and made the web client briefly
  retry `already has an attached client` rejections, so multiple viewers reconnecting at once
  (for example after a bridge restart) no longer strand a terminal on a permanent
  `Attached elsewhere` error. The bridge also now logs daemon-initiated attach connection closes,
  which were previously recorded nowhere.
  [PR #26](https://github.com/kcosr/herdr-web/pull/26)

## [0.3.0] - 2026-07-02

### Added

- Added an `Add note` action to pane and agent sidebar context menus, opening a quick-create
  dialog with a focused title and optional body that attaches the new note to the target pane.
  [PR #24](https://github.com/kcosr/herdr-web/pull/24)
- Added Mobile settings for an expanding terminal command input and Enter-as-newline
  editing, allowing long prompts to wrap and remain viewable while preserving send-on-Enter
  by default. [PR #21](https://github.com/kcosr/herdr-web/pull/21)
- Added bridge-tracked agent status transition activity with an Agents view sort option for
  `Last status change`, using semantic status changes rather than terminal output activity.
  [PR #23](https://github.com/kcosr/herdr-web/pull/23)
- Added server-side agent pins with pinned-first agent ordering, a pinned-only sidebar toggle, and
  a selected-pane header toggle plus a small pinned indicator on pinned agent rows.
  [PR #22](https://github.com/kcosr/herdr-web/pull/22)
- Added bridge-owned pane notes with a sidebar Notes view, desktop/mobile notes editor, pane
  attachment recovery states, and per-bridge note synchronization. Notes are exposed through the
  same bridge request policy as terminal controls, so allowed bridge clients can read and mutate
  saved note content. [PR #20](https://github.com/kcosr/herdr-web/pull/20)
- Added a Notes feature toggle plus persisted desktop notes panel sizing, notes list collapse
  state, notes panel open state, pane note tabs, and a dedicated Other notes list.
  [PR #20](https://github.com/kcosr/herdr-web/pull/20)
- Added a Markdown preview mode for notes that remembers Edit/Preview preference locally and keeps
  the Markdown renderer lazy-loaded until preview is used. [PR #20](https://github.com/kcosr/herdr-web/pull/20)

### Changed

- Unified the `session_key` reported by `/api/agent-activity` with the notes and agent-pins
  endpoints (`session:default` and FNV-1a socket hashes instead of a divergent local format).
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Extended the pinned-only sidebar toggle to the Tabs view so pinned panes can be found outside the
  Agents view. [PR #23](https://github.com/kcosr/herdr-web/pull/23)
- Notes created from the notes panel now open in Edit mode with the title selected, so the default
  title can be replaced immediately. [PR #24](https://github.com/kcosr/herdr-web/pull/24)

### Fixed

- Made the bridge close and cleanly reattach terminal sockets that fall behind fast output instead
  of silently dropping frames and corrupting the rendered stream.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Moved the bridge's remaining blocking daemon round-trips (snapshot, selection, agent activity,
  rename-label lookups) off async worker threads, so a stalled daemon no longer freezes unrelated
  requests and terminal websockets.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Bounded the bridge's per-terminal input queue so a client sending faster than the pty drains no
  longer grows bridge memory without limit.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Fixed terminal session races where a client connecting while the previous one disconnected could
  be handed an already-detached session, and where the daemon handshake blocked all other terminal
  clients.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Stopped the bridge from silently tightening permissions on a pre-existing operator-supplied
  `--upload-dir`; only directories the bridge creates itself are set to 0700.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Applied the standard 120-byte label validation to `pane.rename` requests, matching every other
  rename/create command.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Stopped a cancelled terminal mount from leaking an orphaned renderer and duplicated canvas when
  the pane changes while the terminal module is still loading.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Made single-cell touch selections highlight correctly instead of silently storing a wrong
  scrollback row.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Preserved combining characters and multi-codepoint emoji when copying terminal text via touch
  selection.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Kept the selected note open while no pane is selected, so notes no longer deselect mid-edit when
  a bridge disconnects, has zero panes, or a notes refresh lands.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Made Escape in settings number fields discard the typed value instead of committing it, and stop
  it from closing the whole settings dialog; out-of-range numbers now snap back to the clamped
  value in the field.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Reordered Android hardware-back handling so open menus and dialogs close before the notes panel
  underneath them.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Made Escape cancel the rename dialog from any focused control, not just the text input.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Extended long-press text-selection prevention to the stage header pane title.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Restored the intended drop shadow and muted URL color on the terminal selection sheet, which
  referenced undefined CSS variables.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Validated agent-pins responses at the fetch boundary so a malformed bridge response degrades
  gracefully instead of crashing the sidebar render.
  [PR #25](https://github.com/kcosr/herdr-web/pull/25)
- Prevented sidebar row labels and terminal tab labels from being text-selected during long-press
  context-menu gestures. [PR #24](https://github.com/kcosr/herdr-web/pull/24)
- Fixed notes editor selection and autosave edge cases so switching to panes without notes clears
  the editor, deleting the selected note no longer shows a deleted note, and stale local save
  refreshes do not appear as external note changes. Also fixed mobile delete-dialog back handling
  and unresolved note recovery actions in the notes panel. [PR #20](https://github.com/kcosr/herdr-web/pull/20)
- On mobile, kept the note editor's terminal action available for the current pane and made it
  close the full-screen notes surface. [PR #20](https://github.com/kcosr/herdr-web/pull/20)
- Changed mobile notes back navigation so back closes the notes surface from the editor, while a
  separate header button shows the notes list. [PR #20](https://github.com/kcosr/herdr-web/pull/20)
- Kept the new-tab button pinned at the right edge of the top tab bar while the tab list scrolls.
  [PR #20](https://github.com/kcosr/herdr-web/pull/20)
- Improved terminal reconnect/resume handling so Android foregrounding and quick terminal switches
  keep the renderer stable, avoid stale tab flashes, and suppress transient connecting overlays.
  [PR #19](https://github.com/kcosr/herdr-web/pull/19)

## [0.2.1] - 2026-06-20

### Added

- Added a Terminal font size setting. [PR #16](https://github.com/kcosr/herdr-web/pull/16)
- Added desktop click-to-open support for detected HTTP(S) terminal URLs.
  [PR #16](https://github.com/kcosr/herdr-web/pull/16)

### Changed

- Added a Mobile setting for long-press behavior, with Off, Copy, and Loupe modes; Loupe uses a
  two-stage endpoint flow, selected URLs keep the action sheet, and tapped HTTP(S) URLs open
  directly; original mobile selection work contributed by Will Hampson.
  [PR #16](https://github.com/kcosr/herdr-web/pull/16)

### Fixed

- Fixed Android/tablet bridge color picker dismissal so saving a backend after choosing a color
  keeps the Settings dialog open. [PR #16](https://github.com/kcosr/herdr-web/pull/16)
- Fixed sidebar keyboard shortcuts so agent and tab navigation follows the visible host/sidebar
  order across selected-host and all-host views. [PR #18](https://github.com/kcosr/herdr-web/pull/18)

## [0.2.0] - 2026-06-19

### Added

- Added multi-bridge connections, allowing multiple saved bridges to stay enabled at once with
  server chips and an all-agents sidebar overview. [PR #17](https://github.com/kcosr/herdr-web/pull/17)
- Added a bridge `--allow-connect-origin` option so bridge-served web pages can opt into connecting
  to other trusted bridge origins without relaxing the default Content Security Policy.
  [PR #17](https://github.com/kcosr/herdr-web/pull/17)
- Added a Host + workspace grouping option for agent lists.
  [PR #17](https://github.com/kcosr/herdr-web/pull/17)
- Added configurable bridge colors with a mobile-friendly color picker.
  [PR #17](https://github.com/kcosr/herdr-web/pull/17)

### Changed

- Moved sidebar agent/tab sorting and grouping controls into a vertical options menu, and removed
  redundant host prefixes from grouped tab labels. [PR #17](https://github.com/kcosr/herdr-web/pull/17)

## [0.1.2] - 2026-06-18

### Added

- Added a bridge-owned agent activity stream so pane status, title, display agent, and custom
  status updates reach connected browsers without waiting for a full snapshot refresh; concepts
  derived from the @roy-levi-amazon fork. [PR #11](https://github.com/kcosr/herdr-web/pull/11)
- Added Display settings for top/bottom app padding and mobile terminal controls size.
  [PR #13](https://github.com/kcosr/herdr-web/pull/13)
- Added configurable terminal input transport, with binary payload concepts derived from the
  @roy-levi-amazon fork. [PR #12](https://github.com/kcosr/herdr-web/pull/12)
- Added opt-in terminal input batching controls with a fixed 32-byte flush threshold for slow
  connections. [PR #12](https://github.com/kcosr/herdr-web/pull/12)
- Added a Shift-Tab key to the expanded mobile terminal key panel. [PR #11](https://github.com/kcosr/herdr-web/pull/11)

### Changed

- Coalesced fast terminal output bursts in the bridge before forwarding them to browser clients,
  with a per-client Terminal output batching setting for tuning frame churn during rapid TUI
  redraws; concepts derived from the @roy-levi-amazon fork.
  [PR #14](https://github.com/kcosr/herdr-web/pull/14)
- Reworked Settings into Bridge, Terminal, and Mobile areas, with horizontal area tabs on narrow
  screens. [PR #12](https://github.com/kcosr/herdr-web/pull/12)
- Improved browser startup by lazy-loading the terminal renderer with retry after load failures,
  adding installable mobile web app metadata and raster icons, and compressing static
  bridge-served web assets; concepts derived from the @roy-levi-amazon fork.
  [PR #10](https://github.com/kcosr/herdr-web/pull/10)

## [0.1.1] - 2026-06-17

### Breaking Changes

### Added

- Added a native Android setting, on by default, to blur text inputs and refit the terminal after
  the keyboard closes.
- Added an opt-in mobile terminal long-press selection setting with drag-to-copy selection, selected
  URL actions, and touch hit-testing for Ghostty-detected links.

### Changed

- Changed bridge URL validation so users can save HTTP bridge URLs at any valid host or IP address.

### Fixed

- Forced and reapplied Android dark system bar styling with light status/navigation bar icons.
- Removed duplicate bottom safe-area padding inside the mobile terminal controls.

### Removed

## [0.1.0] - 2026-06-16

### Added

- Initial release.
