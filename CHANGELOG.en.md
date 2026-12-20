[中文](CHANGELOG.md) | **English**

# Changelog

Entries are grouped according to [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and version headings link to their GitHub releases. Display versions (`version_name`) and GitHub Release titles use three-part SemVer (`X.Y.Z`). The browser-store `manifest.version` and Git tags follow a monotonically increasing `0.Y0.Z` scheme (`0.60.x` → `0.70.x`) solely for Chrome/Edge extension store upgrade ordering. Every formal release must document all user-facing changes since the previous release in both `CHANGELOG.md` and `CHANGELOG.en.md`. `npm run check:release` and the build automatically validate the release entries' format.

## [v0.7.60](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.60) · 2026-12-20

### Added

- Listening mode now pairs songs with 18 record sleeve designs. Each song keeps its design throughout a listening session. Select a record to jump to a chapter or part. Software renderers use lightweight, selectable covers. Switching straight to lyrics or video also skips loading the 3D model.
- Find live streams from followed creators on the home page and adjust text size separately. Hover previews are off by default. (#335)
- Review Super Chats received during the current live session. These messages are stored locally. (#322)
- Open followed anime and shows directly from the Favorites menu. (#342)
- An optional progress card shows your playback position in a video or collection. Drag, minimize or dock it in the right column. It starts off and does not track time spent studying. (#345, #346)
- Playback options include ambient light, hiding end-screen recommendations and comment background opacity. Select a search suggestion with the arrow keys and press Tab to continue editing. (#341)

### Changed

- Festival pages use the MARGIN header and player enhancements while keeping native artwork, event cards and comments. (#347)
- Feed and profile cards show available playback progress. Refined theme transitions, feed width, comment scrolling and video title selection. (#338)
- Ad skipping uses explicitly labeled Bilibili chapters and reports loading failures. No video identifiers go to third-party services. (#331)
- Home cards show shorter dates and reveal the timestamp on hover. The weather card shows the data time and flags stale readings.
- Keyboard selection highlights native search suggestions. Author links on series cards now open the series page. (#328, #330)

### Fixed

- Fixed unexpected stops between episodes and feed pagination stopping at empty results. HD comment layout changes now try to preserve focus and drafts. (#325)
- Fixed unresponsive Backspace and Delete in Firefox private messages when the browser fails to apply a deletion. (#344)
- Fixed clipped chat input and missing Super Chat history in live events, plus image links in reposts. (#336, #337, #339)

### Permissions

- No additional browser permissions.

## [v0.7.59](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.59) · 2026-12-17

### Added

- In the home page, top bar and search results, use the arrow keys to select a suggestion and press Tab to keep editing at the end of the completed text. This does not submit a search or save it to history. Tab keeps its usual behavior without a keyboard selection. (#341)

## [v0.7.58](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.58) · 2026-12-16

### Added

- Video covers in feeds and profile pages show available playback progress, with a full bar for completed videos. No extra history requests are made. (#338)

### Fixed

- Reserve space for the chat input when SC replay is present in a live room outside fullscreen. (#336)
- Open image groups from repost text and fall back to the original post when image URLs are missing. (#337)
- Restore SC replay in embedded chat on event live streams. Reconnect to the current session after a reload or room change, keeping the chat input visible. (#339)

## [v0.7.57](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.57) · 2026-12-15

### Added

- Video covers in feeds and profile pages show available playback progress, with a full bar for completed videos. No extra history requests are made. (#338)

### Fixed

- Reserve space for the chat input when SC replay is present in a live room outside fullscreen. (#336)
- Open image groups from repost text and fall back to the original post when image URLs are missing. (#337)

## [v0.7.56](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.56) · 2026-12-13

### Added

- Listening Mode brings the record gallery and player together. Select a 3D record to jump to a chapter or video part. Chapter markers also appear on the video and lyrics timelines.
- Rename or reorder personal favorites folders by dragging or using the keyboard. Move, copy or remove loaded videos in batches. (#324)
- Replay up to 200 recent Super Chats from the current live session, filter messages shown for five seconds or less, and remove messages when the site reports a deletion. (#322)

### Changed

- The header and Listening Mode share an eclipse toggle with reversible motion, keyboard controls and reduced motion support. Improved loading and cleanup for records, background tabs and live wallpapers.
- With recent searches enabled, home and search results share eight local entries. Deletions sync across tabs. This stays off by default and leaves existing site history untouched. (#334)
- Update checks reuse recent results, combine simultaneous requests and respect rate limits. Release page checks and Gitee downloads remain available. (#323)
- Restored folder covers, frosted pockets and fan previews. Improved account switching, chat layout and Super Chat retention across live sessions.
- Chromium 111 or later is required. Thanks to @nicejerry666, @a776058959, @Tangye0912 and @I-am-shecatep for search, autoplay, dynamic links and module documentation.

### Fixed

- Fixed the empty strip beside the modal player and kept creator details and episode selection above comments. Restored song details in the HD split view. (#333)
- Added an alternate HDR upload path for AMD RDNA2 to address green bands and displaced colors. (#332)
- Restored keyboard highlighting, Escape dismissal and rounded search previews while preserving IME input. (#327, #330)
- Preserved native playback preferences after autoplay and corrected series author links. (#325, #328)

## [v0.7.44](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.44) · 2026-12-08

### Added

- Right-click a conversation to remove it from the inbox after confirmation while retaining its history. Reply to a specific comment from the HD video sidebar.
- Queue videos across tabs from the header or with Alt+Q. Duplicate BV IDs are ignored. Repeat the list, shuffle without repeats, or loop one track. Switching keeps the listening panel open and uses the same native player for video, captions and danmaku.

### Changed

- Integrated preview updates to listening card layouts, independent wallpaper audio and scene rendering.
- Updated glass effects and motion in search, the command palette, sticky navigation and activity history. Improved scrolling, filtering and request performance.

## [v0.7.12](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.12) · 2026-12-07

### Added

- Enable Courses in the toolbar settings to open the course center from the book icon. Course listings and lesson pages use MARGIN styling, and the lesson player supports widescreen, theater mode and fullscreen.

### Fixed

- HD split view now lays out both columns earlier on regular videos and Watch Later. Leaving fullscreen preserves the comment thread and its scroll position. Comment timestamps, actions and input hints fit better in a narrow sidebar.
- Clicking a post’s text or empty space keeps you in the feed. Use the details link on a post or its quoted original to open it. Repost, comment and like controls have larger click targets.
- The player’s lights-out mode now dims the surrounding page while keeping the video at its original brightness and the player controls accessible.

## [v0.7.11](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.11) · 2026-12-06

### Added

- Remove a conversation from the header of a private chat in Messages. Confirmation removes it from the session list and preserves the chat history.
- In Edge and Chrome, import the Steam Workshop Audio Visualizer and compatible presets such as 电摇. Scan a directory containing the original project and preset to play the author's artwork offline and drive its spectrum from a shared audio source.

### Fixed

- Fixed the HD split-view header bouncing at the bottom of the video pane and the player's rounded backing slipping during scrolling. Windowed playback reduces toolbar compositing and repeated document scans.
- Watch pages and in-site video dialogs can skip explicitly labeled Bilibili ad chapters with undo. The previous community service has closed. Unmarked sections play normally.
- Repair legacy wallpaper entries that had only a poster or a single video layer from their Steam directory. Repair preserves the active wallpaper and rotation choices. Fixed playback retries, rapid switching and interrupted audio sessions.
- Fixed chat text overlapping the expanded viewer rankings in live rooms.

## [v0.7.10](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.10) · 2026-12-06

### Added

- Open release history from the extension popup, settings overview or update notice to read announcements offline. Search by version or date, then select a release with the arrow keys and Enter.
- The wallpaper library can share tab or system audio with audio-responsive scenes. Keep the library page open while sharing.

### Changed

- Home search and the search results page use smoked glass panels and sliding highlights for suggestions, history and trending searches. The home category bar animates into a glass capsule when pinned.
- Listening mode carries the selected glass material and theme through the lyrics panel, playback controls and lyrics source menu. All five spectrum styles hold still when playback pauses.
- Author cards and action bars on post detail pages, plus activity, profile, chat and player panels in live rooms, now reflect the selected glass material.

### Fixed

- Steam Workshop compositions keep their original scene package, including audio-driven scaling and pointer tracking. Scanning the entire `431960` folder resolves installed parent scenes for presets and applies the preset author’s settings. Compatible Edge and Chrome builds render live scenes. Firefox displays a static cover.
- Scene covers stay still. The library explains when a scene cannot run, retries video read or decode errors and suspends the scene startup timeout in background tabs. Scan again and apply to refresh an existing import.
- Fixed a brief black screen when returning from video comments to the top, as well as poll card borders, clipped vote checkmarks and the underline beneath comment counts on post detail pages.

## [v0.7.9](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.9) · 2026-12-05

### Added

- Added Steam Scene live wallpaper rendering for Wallpaper Engine scenes in supported browsers. Windows users can opt in to a script that updates unpacked installations.

### Changed

- Refined the liquid-glass finish with edge refraction and rim highlights on header buttons. Restored the watch-page command palette’s frosted finish and corrected the hanging ID card’s rounded corners and transparent background.

### Fixed

- Reply notifications now show grouped comment counts and omit duplicate notifications at page boundaries. Fixed emoji previews in replies.
- Restored native video aspect-ratio settings. Fixed overlapping player controls, small titles and unclickable Comments and Related tabs in the HD split layout.
- Fixed weather card dismissal with network access disabled, background scrolling in the image viewer and a blank player when returning to the top of the watch page.
- Preserved prefixed view counts when ranking videos in the dynamic feed.

### Security

- Updated the DOMPurify HTML sanitizer to 3.5.1.

## [v0.7.8](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.8) · 2026-12-02 · Watch HD Split Layout, Space Fan Medal, Compact Window Header Auto-Hide, Gesturefy/Vimium Compatibility & Unified Card Controls

### Added

- Added an optional Watch-page **HD split layout** (Settings → Watch Page, off by default): full-height two-column independent scrolling with a sticky Comments / Related segmented bar on the right, configurable sidebar width (`360 / 400 / 440px`) and default tab, and automatic anchor restoration when switching to wide, web fullscreen, fullscreen, compact, music mode, or viewports below `1024px`.
- Added **fan medal** badges to the Space profile header, rendering the active medal name, level, and gradient palette with a direct link to the creator's space.
- Added a top-level **Search Header "Command" Button** toggle right under Settings → Search & Header (synced with Header Entries) plus a right-click **Hide "Command" Button** menu directly on the button.

### Changed

- Moved the homepage video card **"Followed" (`已关注`)** badge to the leading edge of the author row and restyled it as a bold, accent-tinted pill for instant scanability.
- Unified cover overlay button positions across all card surfaces (**in-page play bottom-left, watch-later top-right, duration bottom-right**): updated Dynamic Feed, Space Dynamics, Header Dynamic detail popover, History timeline & dense grid, Space list view (also adding Watch Later), and exact-search cards while intentionally keeping native Bilibili search cards' play button at top-left to clear native bottom-left play counts.

### Fixed

- Fixed **Gesturefy** mouse gestures and **Vimium** keyboard navigation on takeover pages: replaced full-`body` hiding with extension-exempt child hiding, lowered takeover `z-index` below extension overlays, added a bidirectional scroll bridge for Vimium scrolling, suppressed MARGIN context menus after right-button drags (`> 8px`), and respected `defaultPrevented` on `/` and playback speed shortcuts.
- Fixed the watch-page header obscuring video playback in compact / QQ Browser pop-out windows and Document PiP: compact viewports now automatically hide the fixed header and collapse top padding, reveal a compact single-row bar on top-edge hover, and restore automatically on desktop resize.

## [v0.7.7](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.7) · 2026-12-01 · In-Feed Polls, Reply Emotes & Likes, Command Button Toggle & Code Cleanup

### Added

- Poll cards in the activity feed can now be voted on directly (#286, #289): cards display the poll title, all options, and participant count, handling single/multi-choice, voted, and ended states like Bilibili while refreshing per-account state; native poll cards inside opus detail pages also follow the MARGIN theme.
- Replies to Me in Message Center now renders Bilibili emotes, and inline replies support the emote picker and comment likes (#281).
- Added an independent toggle under Settings → Search & Header to hide the search header command button (#282).

### Changed

- Consolidated shared internal modules and documentation: shared route predicates, DOM helpers, and storage keys (#284, #287), unified `csrf()`, `https()`, and `postForm()` exports in `api/http.ts` (#290), clarified redesign page scopes and serialized footprint exports (#283, #288), and added repository contribution and security guidelines.

### Fixed

- Preserved caret continuity and immediate typing when transitioning focus from the homepage search input to the command palette (#282).
- Fixed the 1px gap below the web fullscreen progress bar (#285).
- Fixed Firefox top-level content-script route detection, reduced-motion notifications independent of animation frames, and optional `refresh` handling in `createMessageComposer`.

## [v0.7.6](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.6) · 2026-11-29 · In-Page Video Modal, Settings Diff/Reset, Message Recall & 64-Bit ID Fixes

### Added

- Added in-page Liquid-Glass modal video playback (#252, #264): trigger playback directly from video card hover buttons or the card context menu while preserving comments and multi-part controls, complete with minimize-to-dock pause/restore, canonical open-in-new-tab preserving `p`/`t`, full iframe/listener teardown on close, and a strictly isolated minimal subframe bridge limited to `https://www.bilibili.com/video/*`.
- Added Settings page productivity upgrades (#239): a "Modified Only" filter toggle with modified count badge (composable with keyword search and keyboard-accessible drawer auto-expansion), per-row "Modified" badge with single-item Reset (clickable even on dependency-disabled child rows), and per-section "Reset Page" action.

### Fixed

- Fixed private message recall and sidebar previews end-to-end (#280): introduced lossless raw-text JSON decoding for 64-bit integer IDs (`msg_key`, `msg_seqno`, `sendMessage` receipts) to prevent `code: 10005`, deduplicated paired `msg_status === 1` and `msg_type === 5` recall records, tolerated bounded client-server clock skew, added hover/focus-within reveal and bubble right-click recall, and ensured recalled messages (including cross-device recalls) immediately display recalled previews without `[Auto-Reply]` prefixes in the sidebar.
- Resolved repository-wide precision, lifecycle, race, and accessibility bugs: preserved exact raw numeric tokens in `public/cdn.js`, serialized `saveSettings` writes with subfield merging for `filters`/`bg`, fixed Gate/Flux/message/weather/QR-poll listener and timer leaks, added cumulative scroll and `:focus-within` for watch header auto-hide, unified `bwp-video`/HDR recovery, and improved contrast on `#fb7299` pills (`#17181a` text).
- Completed missing Settings UI sync bindings (`autoplayExt`, `minViews`, `minDuration`, `bg.intensity`), unified `.sd` drawer `aria-expanded`/`inert` state, and fixed `tests/watchlater-surface.mjs` (`.fav-tabs-row` selector) plus `tests/settings-dependencies.mjs` write synchronization.

### Security

- Kept `content.js` top-frame only across all hosts, blocked subframe callers (`frameId > 0`) on privileged background endpoints, validated `postMessage` origin/source/nonce strictly, sanitized image and navigation URLs at use sites, and scoped release workflow credentials strictly to tag-only publishing steps.

## [v0.7.5](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.5) · 2026-11-29 · Page-top header, inline replies, and portrait player fixes

### Added

- Added “Keep header at the top of the page” (`headerStatic`, off by default) under Settings → Search & Header. The header sits at the top of watch, home, and takeover pages and scrolls away with the content. Enabling it automatically disables watch-page header auto-hide on scroll.
- Added an inline Reply box to Replies to Me and @ Mentions in Message Center. Use `Ctrl/Cmd+Enter` to send. Drafts survive submission errors and background refreshes, and View Original Comment jumps directly to the comment (#277).

### Fixed

- Fixed portrait video overflow (#279, #278). Removed `height: 100%` from `.bpx-player-video-area` and kept `min-width: 0` and `min-height: 0` across normal, wide, square, and RTX modes. This keeps Flexbox’s default `min-height: auto` under `overflow: clip` from expanding the video area and shifting the danmaku input over the Like, Coin, and Favorite controls or creator cards. Cleared backgrounds and shadows from the `#bilibili-player-placeholder` subtree to remove the gray box below the input, tightened wrapped video metadata pills to a `14px` radius, and kept `.ms-act.ghost` actions transparent by excluding them from the primary fill.
- Matched the expanded floating Quick Menu’s surface and text to the active light or dark theme on watch pages (#278).
- Improved message-list `#reply` links with support for `t.bilibili.com`, `item_id` for comment likes only, `seek_rpid` / `rpid`, stale fragment removal, and an `av` URL fallback. Watch pages preserve `#reply<rpid>` jumps through `autoWeb`, `alignWide`, and lazy `#commentapp` loading (#277).
- Updated the clipping assertions in `tests/watch-startup.mjs` to check `overflow: clip` and `mask: none`.

## [v0.7.4](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.4) · 2026-11-28 · Multi-source random throwback feed and native Space header fix

### Added

- Expanded the homepage Classics tab into a multi-source random throwback feed（「老片回顾」）, mixing high-view older uploads from followed creators with your liked, coined, and randomly sampled favorited videos (deduplicated with concise source badges), so favorite past videos remain discoverable even if you later unfollowed the creator.
- Added synchronized source toggles (`关注` / `点赞` / `投币` / `收藏`) directly in the Classics toolbar and under Settings → Homepage → Throwback Sources (all enabled by default, keeping at least one active).

### Fixed

- Fixed top layout overlap on native Space Followers / Following pages (`/relation/fans`, `/relation/follow`): removed `#app`'s negative top margin so the Space banner starts cleanly below the 72px header, docked the sticky Space navbar at `72px` (and sticky sidebars at `136px`), and added a click-through frosted backdrop behind the fixed header.
- Fixed footprint worker timeout handling in non-DOM environments so unanswered worker timeouts are not misclassified as an invalidated extension context.

## [v0.7.3](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.3) · 2026-11-28 · RTX playback compatibility, SDR-to-HDR, favorites search and UI fixes

### Added

- Added an RTX Video Enhancement compatibility toggle under Playback settings to remove player video-area corner clipping and masks so `<video>` stays eligible for Windows DirectComposition hardware overlays (NVIDIA RTX VSR / RTX Video HDR).
- Added opt-in SDR-to-HDR enhancement (off by default) with a player toolbar HDR button, `Alt+H` shortcut, command palette / floating menu actions, and Soft / Standard / Vivid presets backed by WebGPU Extended HDR (`rgba16float`) with a calibrated fallback filter.
- Added a Hide Hot Search toggle under Search & Header settings to disable trending placeholders and lists across the header, hero search, command palette, and activity feed sidebar.
- Added periodic new-post polling on the activity feed with a floating “New items · click to refresh” pill, plus a manual Refresh button and persisted Auto-refresh switch (only auto-reloading near the top when no modal is open).
- Added adjustable Dynamic post font size (`14 / 16 / 18 / 20 px`, #272) under Appearance settings for the activity feed and Space dynamic tab.
- Added Anime (追番) and Drama/Docs (追剧) tabs next to My Favorites and Subscriptions in the favorites drawer with 3:4 poster cards, episode status, watch progress and All / Want / Watching / Watched filters. Clicking Anime/Drama on your own profile opens the drawer directly on the Anime tab.
- Added keyword search to the favorites drawer and Space favorites page, including a Current / All folders scope toggle, root-level all-favorites search on your own profile, and local filtering for subscribed seasons.
- Added an optional watch-page setting to auto-hide the fixed top navigation bar while scrolling down (off by default), revealing it again on scroll up or pointer hover near the top edge.

### Changed

- Replaced the native `<select>` in Favorites Move/Copy actions with a custom floating glass combobox listbox featuring proximity hover highlight, checkmark state, folder counts, viewport auto-flip, and full keyboard navigation.
- Surfaced the Space collection order toggle (`默认排序 / 倒序排序`) directly beside the collection heading for immediate discoverability.
- Added a subtle inline one-click opt-in prompt for local search history in the hero search and command palette while preserving privacy-first default-off behavior.
- Ported PR #262 for automatic two-row recommendation batch sizing, refresh deduplication across recommended/popular feeds, empty-page skipping in following feeds, and abort-safe classics queues.
- Unified the header settings button and sticky feed bar buttons (Previous batch / Ranking) with matching liquid-glass styling and aligned the header capsule endcap padding concentrically.
- Improved 4-column favorites folder card text scaling and overflow menu sizing, prevented label squash while open, and matched the New Folder tile height to folder cards.
- Added quick links to native non-video favorites (Posts / Topics / Courses) and passed non-video `ftype` favorite links through to native Bilibili pages.

### Fixed

- Removed unconditional `mask-image` and `isolation: isolate` on `.bpx-player-video-area` and paused the watch-page WebGL shader loop during active video playback to reduce Apple Silicon GPU load (#245) and prevent blank video layers (#171).
- Eliminated 1–2px left/right pillarbox lines on 16:9 videos caused by subpixel player rounding while leaving 4:3, 21:9, vertical, and fullscreen video untouched.
- Kept the web-fullscreen mini progress bar pinned cleanly to the visible viewport bottom without scrolling (#152).
- Ported PR #271 (#265), PR #270, PR #269, PR #268, PR #267, and PR #266 covering UP hover card spacing/contrast, single-creator activity tab filtering, passive message refresh scroll preservation, whisper placeholder hydration, glass folder transition syntax, and history delete pagination.
- Fixed the stretched button layout in the footprint error state, added bounded cold-worker retry and null-record handling, and offered a direct Reload action when the extension context has just updated.
- Fixed rotating hot-search placeholder overlap in the new header search bar (#171), added narrow/375px single-column responsive layout on `t.bilibili.com`, and added cold-start module/settings retry for taskbar-pinned and PWA launches.
- Fixed muted autoplay on strict Chromium builds such as Helium when opening videos from the homepage, activity feed, or exact search cards by keeping `rel="noopener"` (without `noreferrer`) on same-site `*.bilibili.com` links so cross-tab user activation is preserved, while external links keep `rel="noopener noreferrer"`.
- Fixed blank post bodies for charging-exclusive dynamics (`MAJOR_TYPE_BLOCKED` / `is_only_fans`) across the activity feed, profile dynamics, and header hover previews by rendering an explicit charging-only notice card.
- Fixed overlap between the centered hero search bar and the topbar search bar when scrolling down the homepage by handing off cleanly with a fade transition at the header edge (#274).
- Fixed the Homepage Weather toggle being disabled when External Auxiliary Services is off so users can hide the weather placeholder card at any time while network weather lookups remain privacy-gated (#275).

## [v0.7](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.70.0) · 2026-11-25 · Search navigation and player compatibility

### Added

- Search results show a back-to-top button in the lower right after scrolling one screen.

### Changed

- Searching settings for “搜索历史” now finds the existing local search history switch.

### Fixed

- Keep the search scroll ruler in sync as results grow so clicks and drags reach the indicated position.
- The empty space on either side of the video and search page header no longer intercepts clicks. The bar itself is transparent, so only the search box, quick entries and other controls receive clicks, and titles or comments scrolled underneath can be clicked directly.
- Improve text contrast on unvoted head-to-head polls in dark video comments while preserving the native result colors.
- Keep the Bili-Mux download button visible with triple-action effects, including its icon and label in version 1.2.6.
- Pictures in dynamic-post comments now open in the in-page viewer and close on the backdrop or with Esc, matching the post's own pictures; previously they opened the raw image in a new tab.
- Jumping to the comments on a video page (the Comments command or the `#comment` anchor) now lands below the fixed 72px header; previously the comments heading and input box ended up underneath it.

## [v0.6.109](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.109) · 2026-11-24 · Watch Later resume, feed navigation and settings

### Added

- Reopening a multipart video or series from Watch Later can resume a verified episode from the 30 most recent Bilibili video history entries. Explicit links and manual selections take priority.
- Choose which feed opens on the homepage. The new Posts filter in the activity feed includes text, image posts and articles.

### Fixed

- Homepage cards group negative feedback actions in the More menu and preserve the scroll position when filtering.
- Mesh and Aurora backgrounds prefer high precision and bound noise inputs on devices limited to medium precision.
- Switching creators from the left follow list on the activity feed now returns to the top and highlights the selection in the top avatar strip, matching the sidebar layout; previously the page kept its scroll position.

### Changed

- Settings that depend on another switch are greyed out and cannot be changed while that switch is off: weather, community advertisement skipping and update reminders while external services are disabled; the opening animation and the draggable account card while reduced motion is on; the draggable account card while UI effects are off. The state is applied as soon as settings open.
- Animated wallpaper on video pages renders at up to 30 fps, or 24 fps in listening mode.

## [v0.6.103](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.103) · 2026-11-23 · Video credits, profile reporting and Watch Later

### Fixed

- Collaborator credits wrap to the available sidebar width. The standard player keeps its expand and collapse controls and shows everyone when those controls are absent. Widescreen shows the full team.
- The More menu on another user's profile now opens that user's original Bilibili profile so you can report the account there.

### Changed

- The Watch Later title and count appear directly over the wallpaper. Filters and actions form separate groups that wrap on narrow windows.

## [v0.6.100](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.100) · 2026-11-23 · Watch Later undo and raised footprint tiles

### Added

- Click the checkmark on a video cover to undo adding it to Watch Later. If removal fails, the checkmark stays available for retry.
- The footprint heatmap marks days with at least three hours of activity with raised glass tiles in the year, month, and compact week views.

## [v0.6.97](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.97) · 2026-11-23 · Space post actions and update reminders

### Added

- Since the previous public release (0.6.88), unpacked installs can enable scheduled update reminders under Privacy & Data. Reminders default to off and use the new alarms permission. Turning them off clears the schedule, reminder and badge.
- Optional per-context autoplay and emoji, mentions and image paste in dynamic comments are included. Web fullscreen realigns the progress bar when the title changes height.
- Open the native editor or confirm deletion from your own space feed when the post allows the action (#240).

### Changed

- Settings group headings have larger, heavier text and higher contrast (#239).

### Fixed

- Keep the home exit control opaque on hover and keyboard focus, and keep the settings button square in narrow headers (#237).

## [v0.6.92](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.92) · 2026-11-22 · Update reminders

Display version 0.6.92, browser update version 0.60.92.

### Added

- Settings → Privacy & data → Update reminders: pick how often to check (off / 1 hour / 6 hours / 12 hours / daily / 3 days / weekly), **off by default**. On each tick it looks for the latest stable release, marks the extension icon with 新 when a newer one exists, and reminds you once in the page.
- The reminder links to the official release page. Installing stays the same: download the archive, overwrite the extension folder and reload the extension — the extension never touches that folder and downloads nothing.
- The extension popup shows the current reminder interval.

### Changed

- Store installs are updated by the browser itself, so the reminder only concerns unpacked installs: the background does not query at all once it sees `update_url`.

### Permissions

Adds `alarms` for the scheduled check. The badge and the in-page reminder need no extra permission; no notification permission and no sensitive permissions are introduced.

## [v0.6.91](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.91) · 2026-11-22

### Added

- Opt-in playback controls for individual scenarios. Feed comments support emoji, mentions from followed accounts and pasted images. Native comment boxes accept image paste when the native upload tool is available.
- Added a native owner-view shortcut on your own space.

### Fixed

- Live channels appear above followed accounts. Scrollable web fullscreen tracks video heading height changes.

## [v0.6.90](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.90) · 2026-11-22 · Manual update checks

Display version 0.6.90, browser update version 0.60.90.

### Fixed

- When GitHub rate-limits a manual update check, you can grant optional access to look up the official release page. Automatic checks never request this permission (#234).

## [v0.6.89](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.89) · 2026-11-22 · TV channel and control alignment

Display version 0.6.89, browser update version 0.60.89.

### Fixed

- The TV drama channel now opens its own page from the header instead of loading the home feed (#230).
- Align the home settings button with the theme switch, give timestamps a separate row on narrow cards, and restore the native danmaku list header spacing and arrow alignment (#233).

## [v0.6.88](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.88) · 2026-11-22 · Native search, glass surfaces and first-day footprints

Display version 0.6.88, browser update version 0.60.88.

### Changed

- On search results, the page's native query field is the only full search box. The header now has a compact Commands button. Clicking it or pressing `Ctrl K` / `⌘ K` or `/` opens the palette without replacing the current query.
- Liquid-glass navigation uses a directional rim instead of an even white outline in dark mode. Favorite folders refract their covers only along the pocket lip; labels, palette results and player-sidebar text sit on stable surfaces. Soft glass remains the default.
- The seven-day footprint summary welcomes users on their first recorded active day without treating a returning user with older records as new.

## [v0.6.87](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.87) · 2026-11-22 · Playback speed

Display version 0.6.87, browser update version 0.60.87.

### Fixed

- Keep the speed chosen with X, C or Z when the same video reloads in the player. A subsequent speed change in the native player takes precedence (#225).

## [v0.6.86](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.86) · 2026-11-22 · Compact footprints and glass corners

Display version 0.6.86, browser update version 0.60.86.

### Changed

- The homepage shows the last seven days of activity when only 0–2 days are active over the past year and no year/month view was explicitly chosen. Expanding the calendar remembers your choice. With three active days the full view appears automatically. Activity counting is unchanged (#226).

### Fixed

- Liquid-glass controls update their refraction when the corner setting changes, including when switching to square corners (#226).

## [v0.6.85](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.85) · 2026-11-21 · Favorite folder actions

Display version 0.6.85, browser update version 0.60.85.

### Added

- Start continuous playback from a favorite folder on a profile. Owners can also open the same folder on Bilibili to use its native bulk management tools.

### Changed

- The message settings link now explicitly identifies Bilibili's native settings, which open in a new tab (#218).

## [v0.6.84](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.84) · 2026-11-21 · Card actions, live navigation and update notes

Display version 0.6.84, browser update version 0.60.84.

### Changed

- Scroll to the end of the header live list to load the next batch, with a manual retry on failure (#223).
- Group the update notice by category, show only this version and link to the full changelog (#213).

### Fixed

- Reposition the visible header hover indicator when shortcuts are reordered (#219).
- Keep the block-creator label and hit area stable when a home cover preview starts (#222).
- Use available width for labeled video and live headers, keep Upload on one line, and improve contrast for live gift controls in dark mode (#223).

## [v0.6.83](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.83) · Square theme switch

Display version 0.6.83, browser update version 0.60.83.

### Fixed

- In the square corner setting, the theme switch thumb and glass highlight now match the square track. The other corner settings retain the circular thumb. (#221)

## [v0.6.82](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.82) · Home search corners and Japanese README

Display version 0.6.82, browser update version 0.60.82.

### Added

- Add a Japanese README with links between all three languages and clarify the optional App-feed authorization retention period (#216).

### Fixed

- Derive the home search button corners from the outer radius and inset. The small setting now aligns and the large setting keeps the button clear of the expanded suggestions panel edge (#221).

## [v0.6.81](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.81) · Home feed, comments and header fixes

Display version 0.6.81, browser update version 0.60.81.

### Added

- Like and unlike inline dynamic comments and nested replies (#220).
- Add a Following tab for recent uploads and a link to Bilibili rankings under Popular.
- Add GitHub forms for bug reports and feature requests (#215).

### Changed

- Keep duration at the bottom right of the cover, give the creator a dedicated line, and align playback stats and post time underneath.
- Stabilize the sticky category bar, render the account card at its display size, and refine the creator hover card.
- Show the Original Site button as a compact icon and reveal its label on hover and keyboard focus (#211).
- Apply the MARGIN theme to the native Add to Favorites and Set Group dialogs on watch pages (#214).

### Fixed

- Show Bilibili's auto-reply indicators in conversations and messages, and link to the native message settings (#218).
- Align the header hover indicator with its button when the shortcuts scroll, and center the theme thumb vertically in its track (#219).
- Keep the native publish hit area stable during the press animation so clicks at the button edge reach the comment editor.
- Reuse one collapse control for each comment thread and toggle only its own reply list (#209).
- Preserve a full line for the nickname on the account card and wrap long UIDs inside their own area (#212).
- Align the first video row below the category bar after refreshing at a custom content zoom.

## [v0.6.78](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.78) · Account card drag and motion settings

### Changed

- Clarify how reduced motion affects weather animation and account card dragging.

### Fixed

- Apply changes to dragging, UI effects, and reduced-motion preferences while the account card is open. Dragging resumes as soon as the settings allow it.

## [v0.6.77](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.77) · Search input and video tabs

### Changed

- Open videos in background tabs from the home card context menu so you can keep browsing. A normal left click still switches to the video tab.
- When saving recent searches is enabled, migrate surviving older history from page storage and deduplicate it against existing extension history.

### Fixed

- Keep spaces and letters in the focused watch-page search field from triggering the player. Preserve the search panel's keyboard controls and restore normal player shortcuts when it closes.

## v0.6.76 · Background video tabs and search history migration

### Changed

- Open videos in background tabs from the home card context menu. A normal left click still switches to the video tab.
- Move surviving search terms from older versions into extension storage when saving recent searches is enabled. Clearing or disabling history prevents remaining legacy entries from being restored.

## [v0.6.75](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.75) · Search corners and page stability

### Fixed

- Align the top-right corner of the expanded homepage search panel with its Search button for more even spacing around the corner.
- Include the 0.6.74 stability fixes for card actions opening videos in app windows and repeated reloads after rapid extension toggle clicks.
- Improve favorites loading and pagination for your own profile, and correct the native following and followers links. Check for a new release under Settings → Overview → Version updates.

## v0.6.74 · Card actions and page stability

### Added

- Add Check for updates to settings, sharing the existing release query and cache. Explicit checks refresh cached data, retain failures for retry and respect optional-service preferences.

### Fixed

- Keep block, dislike and Watch Later buttons from navigating their enclosing video link in app windows, preserving ordinary link and middle-click behavior.
- Guard popup enable switches against duplicate saves, read current settings before changes, coalesce reloads and stop stale page mounts.
- Fall back to the complete favorites API only for the authenticated owner's hidden space list, with pagination and private folders retained. Never apply this fallback to another user's space.
- Resume space pagination when scrolling past a missed observer threshold. Pause after failed loads until an explicit retry. Use native relationship-page links for following and followers.

### Notes

- Autoplay and emoji/mention previews remain pending approval. The reported comment auto-scroll is still awaiting a reproducible live-page case.

## [v0.6.73](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.73) · Space favorites and collection order

### Added

- Add remove, move and copy actions to owned favorites on profile pages, in both grid and list layouts, retaining Bilibili permissions.
- Add native default/reverse ordering to collections and series. Series default to newest first; collections keep the creator's native arrangement. Reset pagination on changes and ignore stale responses.

### Changed

- Share the drawer's action component. Fetch destination folders only when needed, including later pages and owned private folders. Keep videos and the selected destination on failure and block duplicate submissions.
- Reuse existing controls without new dependencies, permissions or global settings. Include search-return, hover-list, per-page preference and follow-avatar fixes from 0.6.70–0.6.72.

## v0.6.72 · Dynamic follow-list avatars

### Changed

- Add loaded-extension coverage for both themes, 1440/2560px windows and layout switching.

### Fixed

- Restore horizontal avatar/name rows in the left follow list instead of inheriting the top avatar strip's column layout.
- Fit each avatar to its 26px circular frame, preventing a 44px image from being clipped. Retain the existing top-strip and sidebar sizes.

## v0.6.71 · Per-page redesign controls (local trial)

### Added

- Add independent Home, Dynamic, Live and Watch redesign choices in settings and the extension popup, preserving current behavior by default. Dynamic details follow Dynamic; bangumi follows Watch.

### Changed

- Restore native appearance when a page is disabled and allow recovery through the extension popup. Reload only affected pages; scope early-theme mirrors and native-script guards to prevent cross-page interference.

### Notes

- Retain 0.6.70 search-return, header pagination and Watch Later removal fixes. Autoplay extensions and emoji/mention controls remain isolated previews outside the installed page code.

## v0.6.70 · Search return and header lists

### Added

- Add hover/focus Watch Later removal. Update the list only after server confirmation, prevent duplicate submissions and retain entries on failure.

### Changed

- Append header favorites, history and Watch Later previews in groups of eight. Reuse buffered results and request the next server page only when needed; allow explicit retry after loading errors.

### Fixed

- Close search panels before navigation and release input focus. Clear stale panels, morph origins and particle animations when leaving, backgrounding or restoring a cached page, retaining unsubmitted drafts.

## v0.6.69 · Large-screen layouts and account-card performance

### Added

- Add Current, Centered and Fluid homepage width presets, retaining the current layout by default. Presets support automatic columns and manual 4/5/6-column choices; smaller windows retain the existing responsive layout.

### Changed

- Change layout attributes without recreating loaded video cards. Width preferences persist, support settings import and synchronize across pages.
- Size the account-card chain canvas to its actual bounds and expand it as needed during dragging, avoiding a full-screen high-DPI buffer for a small chain.
- Limit highlight updates to 60 per second while retaining display-rate interpolation for card motion. Add 260 Hz clock coverage and browser regressions for dragging, resizing and shortcut hit areas.

## v0.6.68 · Vote page theme fix

### Changed

- Synchronize option tracks, percentage fills, headings and descriptions with the selected theme, retaining paid-vote accents, native clicks and vote percentages.

### Fixed

- Fix the native standalone vote page retaining a white outer panel and pale text in dark mode.

### Notes

- Add loaded-extension regressions for both vote hosts, repeated theme changes and late native stylesheets.

## v0.6.67 · Loading and animation performance

### Changed

- Compute glass height fields and clipping masks using symmetry, and simplify straight-edge distances to reduce main-thread work on first use and resize.
- Cache the background lens attribute location during initialization to reduce per-frame WebGL queries.
- Share attack and release coefficients across audio frequency bands in each frame.
- Add pixel regressions for odd, even and tiny glass textures and fractional radii.

## v0.6.66 · Interface responsiveness

### Changed

- Reuse recent home feed cards across recommendations, popular and batch navigation, with a 240-card cache limit. Display-option changes invalidate cached cards, and tab changes stop media previews.
- Batch segmented-control measurements before updating slider styles. Settings tabs update the departing and incoming panels and coalesce indicator measurements into the next frame.
- Defer settings synchronization while closed and skip redundant writes on reopening. Create the heatmap on demand when enabled.

## v0.6.65 · 2026-11-15

### Changed

- Pause automatic home loading and batch prefetch while a drawer is open or the document is hidden, and resume as needed on return. Skip repeated list geometry checks while a retry is pending.
- Pause cover previews and release their media resources when the page hides or leaves. Cancel pending hover work and prevent subsequent media requests after hiding.
- Add built-extension regressions for request counts, skeleton nodes, resumption and media cleanup. With fixed duplicate fixtures, requests fell from 30 to 6 and skeleton nodes from 60 to 12 over 4.8 seconds. Drawer and simulated-background intervals dispatched zero additional automatic feed requests.

### Fixed

- Wait for the existing 1.5-second retry interval after fully duplicate recommendation batches, reducing request bursts and skeleton rebuilding. Continue filling batches containing new items affected by filters.

## v0.6.64 · 2026-11-15

### Added

- Carry native App recommendation date labels, such as yesterday with a time or a month/day, into the existing publication row. Honor date and duration visibility settings using data already present in recommendation responses.

### Changed

- Apply a 12-second timeout to favorite-video and subscribed-collection reads so stalled responses release their request slots. Retry loads the selected folder after switching while paused.
- Generate folder textures and update blurred copies when folders enter the viewport. Load back covers lazily and coalesce offscreen updates until the folder becomes visible.
- Add regression coverage for failure recovery, timeout, offscreen rendering and App date display. In isolated Chromium with 50 folders lacking covers, initial generated textures decreased from 50 to 9 and pixel allocation fell by about 82%. Reporter-device performance and the cause of the reported HTTP 412 still require reproduction.

### Fixed

- Pause automatic favorites reads after preview or pagination failures and expose a retry action in the footer. Stop dispatching queued work after HTTP 412, API rejection or network errors, and reuse successful cached pages when retrying.

## v0.6.63 · 2026-11-15

### Added

- Integrate PR #185 with header dynamic details after a half-second hover over a row. Images open their dynamic page, video covers open playback, and details support reading, Escape and retry.
- Record viewport exposure and video-link clicks. Filtered, unrendered and prefetched cards stay unexposed. Keep recent request groups and the last 50 clicks in page memory.

### Changed

- Cancel detail requests on close or selection changes and ignore stale responses. Cache up to 20 details for 60 seconds, invalidate them with the list, and preserve article and other content links.
- Add unit coverage for recommendation parameters, cancellation and recovery, plus installed-extension regressions for recommendation feedback and header details on home and playback pages.

### Fixed

- Fix #188 by distinguishing initial, scroll and whole-list refresh recommendation requests. Include request counters, rows, columns and device metadata, and serialize requests so each can report the preceding batch.

## v0.6.62 · 2026-11-15

### Added

- Integrate the approved bars, radial, grid, line and dots visualizer forms, with grid selected by default.

### Changed

- Render the current video's live FFT samples through the shared audio analyser and frame loop, reusing pause, background and reduced-motion handling.
- Adapt visualizer dimensions and controls to both desktop views, with arrow keys, Home/End and a single keyboard tab stop.

### Notes

- Verify all five forms, paused rendering, keyboard selection and original-picture lyric menu layering.

## v0.6.61 · 2026-11-15

### Changed

- Keep the menu inside the viewport during resizing and scrolling, dismiss it when clicking the native video, and restore keyboard focus on Escape.
- Provide an in-flow menu on older browsers and verify original-picture lyrics, menu actions and cleanup on exit.

### Fixed

- Fix the original-picture lyric player covering lyric options by using a top-layer popover on supported browsers.

## v0.6.60 · 2026-11-15

### Changed

- Integrate the approved desktop listening prototype with larger artwork, side-by-side lyrics and a horizontal glass playback dock. Blend the artwork atmosphere into the shared home background.
- Group lyric import, caption reading and timing offset controls in an accessible menu with keyboard navigation, Escape focus restoration and outside-click dismissal.
- Refine active-line hierarchy, light-theme lyric contrast and staggered entrance motion. Improve long-title handling and layouts across six desktop viewport sizes.

### Fixed

- Fix video metadata overlapping the bottom controls in large windows. Clean up menu and motion state on exit and reuse the existing player, FFT and glass rendering.

## v0.6.59 · 2026-11-15

### Added

- Add an eased sliding view indicator, gentle playback-button spring feedback and restrained lyric and view transitions.

### Changed

- Redesign the desktop listening surface with refined cover, track and lyric proportions and a large video view.
- Bring playback controls into a floating glass dock with a separate refraction layer, soft highlights and consistent IconMCP controls.
- Improve narrow desktop layouts, keyboard focus and reduced-motion support. Cancel interrupted transitions and release glass filters and observers on exit.

## v0.6.58 · 2026-11-15

### Added

- Add a listening shortcut to the video-page header with video/danmaku and cover/lyrics views, using the current player, playback position, volume and speed.
- Automatically enable live audio visualization during playback, with rounded spectrum bars and a smooth waveform view. Reuse the existing background layer and synchronize the home background, intensity and theme settings.
- Support loaded player captions, local LRC/text imports, synchronized lyrics with seeking, and an adjustable original-video lyric region. Cover loading includes fallback sources and manual retry.

### Changed

- Load the listening module on first use. Suspend continuous spectrum drawing while paused, hidden or using reduced motion, and restore the native layout and release audio-analysis resources on exit.
- Add header regression coverage using the actual wallpaper layer across the dynamic feed, dynamic details, live rooms and home page, in both themes and scroll positions.

### Fixed

- Remove the native dynamic-detail dark-theme backdrop that caused an abrupt brightness boundary between the header and MARGIN wallpaper.
- Hide the native live-room navigation placeholder that could create a white strip and cover MARGIN controls, including placeholders mounted asynchronously.

## v0.6.57 · 2026-11-14

### Added

- Show the source and observation publication time. Hide unavailable hourly forecasts, precipitation probability and missing observation fields; never display the missing-value sentinel 9999 as weather.

### Changed

- Prefer National Meteorological Center observations and daily forecasts for supported Chinese cities, avoiding a timeout-only experience when the original forecast host is unreachable. Retain the original provider for overseas or unavailable domestic data.
- Match stations using bundled coordinates, province and city names. Add no browser permissions, geolocation permissions, settings or runtime dependencies.

### Fixed

- Preserve historical cache timestamps and actual forecast dates. Keep the external-services consent gate.

### Notes

- Cover direct domestic retrieval, fallback, offline cache, homonymous cities, missing or stale data and privacy boundaries. Public builds exclude the local listening experiment.

## v0.6.56 · 2026-11-14

### Added

- Add native favorite move/copy actions using existing account permissions and CSRF. Update the source only after confirmation, retain failed drafts and prevent duplicate submissions.

### Changed

- Share cached fallback results across concurrent weather refreshes. Retain cached weather and its original timestamp after same-city location updates or failed manual reloads.

### Fixed

- Keep native music details and the scrolling mini player above the sidebar. Apply the configured radius to music details and restore normal column stacking when closed.

### Notes

- Verify existing card metadata toggles and four-column home layouts. Add real Firefox temporary-addon keyboard coverage; issue #181 remains open because it was not reproduced.
- Public builds exclude the local listening experiment. No new runtime dependencies or permissions.

## v0.6.55 · 2026-11-13

### Changed

- Integrate PR #178: retain readable upload-button accent colors in flat and reduced-transparency modes; disable backdrop filtering in the latter.

### Fixed

- Match the All Updates windmill to the header icon, with a distinct clip-path ID and retained layout/selection behavior.

### Notes

- Cover both themes, three accents, reduced transparency and both feed layouts. Background image URLs shipped in 0.6.52.
- Public builds do not include the local listening experiment.

## v0.6.52 · 2026-11-12

### Added

- Support HTTPS image URLs for custom backgrounds. Preview before applying, persist the URL and synchronize open MARGIN pages.

### Changed

- Guard stale background reads, escape CSS image URLs and update the privacy notice.

### Fixed

- Preserve the current background when loading fails and discard previews after input changes. Retain local image uploads.

## v0.6.51 · 2026-11-12

### Changed

- Label cached data with its original timestamp and dated forecasts. Retain city-change, invalid-data and external-service consent checks.
- Wrap long cache labels to keep the city selector visible. Fresh weather remains available if cache writes fail.

### Fixed

- Read saved weather immediately before network refresh. Keep the last city if location lookup fails and retain historical weather if forecast requests fail.

### Notes

- Cover service outages, page reloads, browser restarts and same-city location refreshes.

## v0.6.50 · 2026-11-12

### Added

- Add optional navigation labels, off by default, shared by home and watch pages with horizontal scrolling for narrow headers (#157).
- Add classic/sidebar dynamic layouts, defaulting to classic. Reuse the existing UP strip in the left sidebar, move live cards to the right and return to the top on selection (#146).
- Add back-to-top controls to shared takeover pages and use a simple filled selection in the sidebar.

### Changed

- Add loaded-extension settings, navigation and layout regression coverage.

## v0.6.49 · 2026-11-12

### Added

- Add an opt-in Remember authorization switch for the App recommendation feed. Off by default, remembered credentials survive browser restarts for up to 30 days, bounded by Bilibili's expiry (#174).

### Changed

- Turning it off removes the saved copy while retaining the current session. Revocation, expiry checks and invalid-token responses clear credentials. Serialize auth changes and prevent stale requests from revoking a newer login.
- Store remembered credentials in extension-origin IndexedDB outside settings exports. Report failed QR credential saves and allow retrying.
- Add browser-restart, expiry, revocation, concurrency and settings-switch regression coverage, and update the privacy notice.

## v0.6.45 · 2026-11-12

### Added

- Add replies to root and nested inline dynamic comments using the existing composer and full comment IDs. Support cancellation while preserving failed drafts and recipients, retaining duplicate-submission protection.

### Changed

- Add a native Firefox MV3 content-script boundary test using synthetic history/weather responses, without real account actions. The blank native-page report in #171 and dual-monitor progress bar in #152 remain under investigation and are not claimed fixed.

### Fixed

- Fix Firefox weather requests failing on non-iterable native query/header iterators (#158). Use `forEach` while retaining endpoint restrictions, sensitive-parameter/header checks and external-service consent.
- Avoid page-owned Web Locks in Firefox content scripts so history sync does not misreport a storage failure (#172). Identify Firefox using the extension URL; retain in-flight deduplication, serialized background writes and Chromium cross-tab exclusion without clearing activity data.
- Include main's existing live-content wallpaper fix (#170) and hot-search placeholder fix (the first part of #171), with light/dark and empty-search regression coverage.

### Notes

- No new dependency or permission.

## v0.6.41 · 2026-11-11

### Changed

- Reuse the existing search palette in dynamic and other takeover-page headers, honoring both classic and expanding styles (#146).

### Fixed

- Restore card danmaku counts returned as numeric strings. Accept numeric and formatted counts, preserve explicit zero and the user's visibility setting, and omit invalid values.
- Keep dynamic-comment submission locked independently of reply pagination and show immediate sending feedback. Preserve rejected drafts and edits made while sending (#165).
- Guard repeated clicks and submit keys in the same native comment editor while its fetch/XHR publication request is pending. Retain the native request, response and error behavior without automatic POST retries or artificial delays.
- Merge PR #166 to prevent overlapping search placeholders and PR #167 to match morph corners to actual settings and synchronize shortcut hints.
- Handle Escape during the opening frame before the palette input receives focus, retaining reversal and timer cleanup.
- Let live-room content backgrounds become transparent only when a custom background is active; retain the original canvas when off and keep player/rank surfaces opaque (#95).

### Notes

- Continue deferring toolbar reordering and dynamic layout restructuring. No new dependency or permission.

## v0.6.40 · 2026-11-11

### Added

- Add a native follow-series entry to profile pages (#159). Keep eight initial live previews and load more only on request, with deduplication and retries (#160).

### Changed

- Integrate the approved PR #162 preview: author, view and danmaku metadata use icons with text or numbers, retaining accessible labels and followed badges. Explicit zero danmaku counts remain visible.

### Fixed

- Restore access to the signed-in owner's private favorite folders without granting access to other users' private content (#161).
- Add the existing IP, forecast and place-search endpoints to CSP connect-src for Firefox. Retain privacy controls without adding permissions or providers (#158).
- Preserve pinned-comment metadata and show the dynamic author's UP badge by UID, including nested replies. Deduplicate pinned rows (#157).

## v0.6.39 · 2026-11-11

### Changed

- Confine dynamic comment/repost displacement to an 8px rim and reduce its scale from 200 to 6. Keep the center undistorted to remove large gray waves and stretched edges on tall cards.
- Preserve transparent backgrounds, existing colors and the borderless finish. Retain viewport activation and soft/flat/reduced-transparency fallbacks without adding maps, animation loops, dependencies or permissions.

## v0.6.38 · 2026-11-11

### Fixed

- Remove the white inset rim and top highlight from inline dynamic comments and repost content. Retain transparent glass, background displacement, soft shadows and existing colors and interactions.

## v0.6.37 · 2026-11-11

### Changed

- Apply transparent glass to inline dynamic comments and repost content using the supplied 21st GlassEffect's static noise displacement, 3px backdrop blur and inset highlights. Preserve foreground colors, buttons, layout and comment interactions.
- Share one SVG filter per page and enable displacement only near the viewport. Add no React runtime, animation library, dependency or permission; generate no canvas maps at runtime. Retain soft, flat and reduced-transparency fallbacks.

### Notes

- Preserve the native header icons, weather search/location repairs and compact pagination arrows from 0.6.35–0.6.36.

## v0.6.36 · 2026-11-10

### Changed

- Share weather locations through extension local storage and migrate explicit legacy selections. Cache successful approximate IP locations for six hours; never substitute Shanghai on failure or overwrite manual choices with late responses.
- Coalesce same-page location/forecast requests. Keep city selection and retry available on errors, and label stale refreshes. Add no geolocation permissions, map SDK or forecast provider.
- Apply compact morphing arrows to both native search pagination directions at 32px height and 60px expanded width, retaining native events, disabled states and reduced motion.

### Fixed

- Add a lazy Chinese city/district index with exact matching and province/city context. Retain online lookup for other places and remove the Xinxiang-specific workaround.

## v0.6.35 · 2026-11-10

### Changed

- Restore the approved native Bilibili shapes for header messages, updates, membership, favorites, history and creator center. Retain IconMCP for the other shortcuts, 20px sizing, the glass capsule, badges and existing interactions.
- Scope the replacement to header shortcuts. Bundle SVGs locally without new dependencies, permissions or runtime requests.

## [v0.6.34](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.34) · 2026-11-10

### Added

- Merge @hhh2210's PR #141 restoring the native All / Charging videos filter for creator uploads. Show it only when available, reuse the native endpoint and existing segmented control, and retain sorting and filtered search without dependencies or permissions.

### Notes

- Preserve all 0.6.33 messaging, favorites, selection, weather and corner fixes; add eight charging-filter regressions.

## [v0.6.33](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.33) · 2026-11-10

### Added

- Confirm before removing individual videos from owned favorites. Preserve failed items for retry and open Play all with Bilibili's native list without fetching the whole folder (#147, #144).

### Changed

- Correct the upstream Xinxiang Chinese-name mapping and locality ordering, and show the China region label for Taiwan. No city database, provider or permission added (#153).

### Fixed

- Recall own messages within two minutes through native type 5 with the original long message key. Preserve content on server rejection and isolate asynchronous conversation updates (#151).
- Read composed Shadow DOM ranges when available to handle host-retargeted getRangeAt. Verify text/emoji deletion, selection replacement, undo and composition in Chromium and Firefox (#150).
- Match cover clipping to configured corner radii while retaining circular avatars and autoplay switches. Keep author rows at a minimum line height and test narrow columns and late text; the intermittent live blank still needs field reproduction (#149).
- Keep web-fullscreen mini progress at the player edge and use dynamic viewport height in scrollable mode without changing the scroll preference (#152).
- Fix accent propagation to glass search pills and update native-structure tests. Recheck centered settings across routes and elastic theme-switch motion (#148, #154).

### Notes

- Defer dynamic layout restructuring and level filtering as requested. Store listing issues remain maintainer-managed.

## [v0.6.32](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.32) · 2026-11-10

### Added

- Dynamics: expand, collapse and paginate comments inline while retaining loaded replies and drafts; support nested replies, retries and closing during slow requests. Compose text and up to nine pictures within MARGIN without navigating to the native page.
- Search: add an opt-in exact-target-first mode that stably promotes full-title or BV matches on the current page without additional queries or history collection. Improve contrast, compact glass controls and alignment while preserving native input and filter events.

### Changed

- Favorites and subscriptions: remove growing entrance delays, prefetch nearby covers with bounded concurrency and reuse cached results. Reduce per-frame work on blurred copies and fix missing paint and full-page flashing. Add Return to top.
- Appearance: use native continuous corners with circular and pill shapes preserved, improve local liquid-refraction controls, and retain soft, flat and reduced-motion options. Remove large opaque blocks from Watch Later.

### Fixed

- Native comments: fix the white detail iframe, apply the requested paper-plane publish animation while ignoring Lit render markers, and preserve native handlers, disabled states and keyboard operation. Add morphing pagination arrows.
- Reliability: contain modal focus, retry favorites after login, and report actual footprint-import persistence. Raise manual history backfill to 200 pages with cancellation, deduplication and backoff. Show version and change notes after upgrades.

### Notes

- No additional frameworks, dependencies or permissions. Public builds preserve material preferences and exclude the local trial's one-time liquid-mode initializer.

## v0.6.21 · 2026-11-09

### Changed

- Make native comment IP-location labels inherit the timestamp row's font and line height, fixing mismatched sizes in both themes and after font-size changes (#140).
- Add centering regression checks for both glass-switch states on the homepage, watch page and profile page (#95).

## v0.6.20 · 2026-11-09

### Changed

- Add the 44 patch tests, page lifecycle tests and loaded-extension heatmap regressions to continuous checks.

### Fixed

- Integrate heatmap reliability improvements: merge legacy activity through the worker queue, validate save acknowledgements and distinguish empty, signed-out, partial and failed synchronization.
- Preserve active visits shorter than 15 seconds when navigating, hiding or reloading a page. Retain cross-tab deduplication and exclude time spent away before a bfcache restore.
- Update the heatmap after storage changes, retain periodic refresh and add history synchronization/retry controls with failure backoff.
- Validate pagination cursors, deduplicate entries, handle request timeouts/cancellation and fix the patch's Web Locks type error.

## v0.6.19 · 2026-11-09

### Added

- Display selected emoji as images in private-message drafts while retaining editing, undo/redo, line breaks, the 500-character limit and the native send protocol (#137).
- Add a default-on switch for the dynamic feed's left follow list while keeping the top avatar strip visible (#139).

### Changed

- Use ordinary single-line ellipsis for recommendation usernames instead of combining legacy line clamping with no-wrap text. Add Chromium / Firefox paint checks for both themes and narrow columns.

### Fixed

- Fix settings backups failing to trigger a download. Include the display version in filenames and use the browser's save-location preferences without adding download permissions (#138).

## v0.6.18 · 2026-11-09

### Changed

- Center settings in a compact dialog capped at 960×680, adapting to smaller windows with internal scrolling.
- Reduce sidebar width and content padding while retaining categories, search and preferences. Stop background thumbnail work when closed and resume it on demand after reopening.

## v0.6.17 · 2026-11-09

### Changed

- Integrate the categorized settings panel from PR #135 with eight categories, cross-category search and keyboard navigation.
- Adapt 21st settings-sidebar and animated-tab interaction patterns using existing local icons and themes, with reduced-motion support and no added React or Motion dependency.
- Keep narrow-screen category navigation accessible, retain the player-corner setting and route the weather-permission shortcut to its category.

### Fixed

- Include the author's space-retry test race fix and preserve all message, live-page, follow-status and layout fixes from 0.6.16.

## v0.6.16 · 2026-11-09

### Added

- Add a separate player-corner setting, enabled by default, without changing other cards.

### Changed

- Grow the message composer with its content up to eight visible lines and keep message-category navigation aligned.
- Improve search and toolbar capsule outlines while keeping the full header transparent.
- Explain disabled weather networking and provide a settings shortcut without enabling external access automatically.
- Resolve real follow status for homepage video cards with batched, deduplicated requests and a short-lived memory cache; failures remain unknown.

### Fixed

- Fix private-message emoji rendering and missing picker entries, including native image URLs, large emoji and text emoticons.
- Keep live-room controls clear of the fixed header while preserving fullscreen transitions.

### Notes

- The categorized settings panel in PR #135 remains an independent preview and is not included in this version.

## v0.6.15 · 2026-11-08

### Changed

- Restore the original compact header search with its icon, placeholder and shortcut hint, without a submit button.
- Classic search uses the original panel interaction. In-place expansion and rotating trends remain optional, while homepage search and other fixes are preserved.

## v0.6.14 · 2026-11-08

### Added

- Integrate batch navigation and both search styles, defaulting to classic search with settings for the expanding panel and animation speed.
- Display native comment locations from existing public reply data, handling recycled nodes, missing fields and escaped text.

### Changed

- Improve creator information and follow markers, simplify toolbar surfaces, and cancel stale batch refreshes after tab changes.

## v0.6.13 · 2026-11-08

### Changed

- Extend #18 application-window navigation to middle-clicked Bilibili links and dynamic cards. Ordinary browser tabs, modified clicks, external links and downloads keep browser handling.

### Fixed

- Fix #102 higher-specificity follow-button styles overriding the selected accent. Search tabs, sorting and pagination follow the accent across light/dark themes, hover and restoration of classic colors.
- Limit unit-test discovery to tests so local backup copies cannot run stale tests.

## v0.6.12 · 2026-11-08

### Added

- Complete #103 with creator-space articles, audio and public favorite folders, including incremental loading, empty states, retries and direct links. Public folders show their videos; private folders and subscribed collections use the native page.

### Changed

- Integrate PR #124 to omit the ignored WebGPU powerPreference option on Windows while retaining low-power preference elsewhere. Disposal during platform lookup prevents subsequent GPU initialization.

### Fixed

- Use browser-computed content geometry in the profile-card hover regression to hit transformed links reliably.

## v0.6.11 · 2026-11-08

### Added

- Add #104 sequential multi-image messaging with file selection, paste, drop and per-image removal. Keep failed and remaining images, remove confirmed sends, and cancel the remaining queue when switching conversations.
- Add #99 a persistent video-only filter to the header dynamic menu, defaulting to all content. Place Watch Later on covers and ignore stale responses after filter changes.

### Fixed

- Improve #103 errors for HTML responses and clear failed navigation/WBI promises so space loading can recover on retry.
- Fix #101 preview delays caused by movement inside a cover, discard stale hover requests, and retry failed metadata or expired media URLs.

## v0.6.10 · 2026-11-08

### Fixed

- Fix #108 by preserving the watched video ID and part number in history links, including history search and header history entries.
- Fix #107 by keeping first-time feed tab changes at the first video row and restoring cached scroll positions after rendering. Reserve loading space and suppress scroll anchoring during the replacement.
- Fix #100 by scrolling the selected followed creator into view, with immediate positioning when reduced motion is enabled.

## v0.6.9 · 2026-11-08

### Changed

- Integrate PR #112 to remove the holographic strip and its animation from the avatar card.
- Keep the quick-entry label on one line, adjust icon sizes and spacing, and verify text wrapping and row overflow.

## v0.6.8 · 2026-11-08

### Added

- Integrate space and collection search based on PR #119. Continue through upload, collection-directory, and collection-video pages with up to three concurrent collection requests per batch. Cancel stale queries, allow retries, reuse result cards, and honor the selected sort order.

### Fixed

- Integrate cross-tab message synchronization based on PR #122. Use actual server unread counts, retain unread state after failed private-message acknowledgements, coalesce requests and broadcasts, and retry after delayed server updates.
- Fix stacked horizontal padding in dynamic-detail comments for third-party IP labels and action rows. Keep the reply-collapse button in normal document flow (#121).

## v0.6.7 · 2026-11-08

### Changed

- Apply the shared header refraction filter, translucent surface, and reflections to the theme-switch capsule. Follow liquid, soft, and flat glass settings and the system reduced-transparency preference.

## v0.6.6 · 2026-11-08

### Added

- Add a circular glass theme switch with round sun and moon particles, muted cool and warm highlights, press deformation, and a slower spring release. Supports click, drag, and keyboard input.

### Changed

- Batch particle drawing, cache unchanged icons, combine glow rendering, and coalesce drag updates per frame. Pause animation while idle, offscreen, or in a hidden tab, respecting system and extension motion preferences.
- Keep theme persistence through the existing settings writer, initialize directly to the saved theme, and release observers and motion subscriptions when the control is removed.

## [v0.6.5](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.5) · Pending release

### Fixed

- Fix slight movement of profile-card links during hover with high-refresh interpolation. Synchronize the physics state with the displayed position before pausing movement over a link.

## [v0.6.4](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.4) · Pending release

### Changed

- Integrate the privacy preview with optional external services and recent searches disabled by default. Opted-in searches stay in extension storage, capped at eight entries with 30-day expiration and cleanup on read.
- Store App-feed credentials in background-only session storage and clear legacy persistent credentials on upgrade. Reauthorization is required after upgrading and browser restarts. Add external request allowlists, credential isolation, URL checks, DOMPurify search highlighting, and an extension-page CSP.
- Integrate high-refresh performance changes. Backgrounds follow native rAF cadence with overload protection, hidden-tab suspension, and explicit caps. Normalize particle trails, damping, and brightness over time, and interpolate profile-card rendering between fixed physics steps.
- Animate ruler ticks with transforms and cache intro canvas geometry through ResizeObserver. Retain the glass intro and no-WebGL fallback restored in 0.6.2.
- Scan newly inserted comment subtrees, use a Map and explicit stack for reply ordering, and skip unchanged style writes. Add privacy, performance, and development security checks.

## [v0.6.3](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.3) · Pending release

### Added

- Restore livestream reservation cards in followed feeds, creator spaces, and reposts, including titles, schedules, reservation counts, and server-provided button states (#98).
- Support reserving, cancellation, server confirmation prompts, and retries with duplicate-click protection. Respect ended, deleted, and app-only states, and provide the live-room link when available.

## [v0.6.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.2) · Pending release

### Changed

- Restore the glass intro with software rendering at a lower initial resolution. Use a lightweight TV-logo entrance and header landing when WebGL is unavailable.

### Fixed

- Fix initialization order during early intro exits and clean up animation and timeout resources. Add browser coverage for initial playback, same-tab reloads, skipping, and reduced-motion settings.

## [v0.6.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.1) · Pending release

The display version is 0.6.1 and the internal update version is 0.60.1. Increment the patch number for every delivered update and synchronize the manifest, package versions, and both changelogs.

### Added

- Add Watch Later actions to videos and reposted videos in the header's dynamic feed, with retries and duplicate-click protection.
- Accept selected text dropped onto the homepage search, header search entry, and search panel. Press Enter or the search button to confirm.

### Changed

- Rescan native video filters when result lists change, reducing work from unrelated comment and danmaku updates while supporting delayed lists and full replacements.

### Fixed

- Collapse search-result grid columns when their video is filtered, and restore them when the filter is cleared.
- Keep the homepage's return-to-original button at the bottom left so scrolling and appended recommendations remain usable.

## [v0.6](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.60.0) · 2026-11-07

The displayed release version is 0.6. The internal update version is 0.60.0 so browsers and update checks recognize it as a newer release.

### Added

- Add an independent control-animation switch for buttons, panels, cards and triple-action feedback while background and weather motion follow their own settings. Add a Flat surface option that removes backdrop blur, refraction and primary floating shadows. Persist and import both settings, with home, watch and search regressions. Release held input and clean up animations when effects are disabled during a triple-action hold (#85).
- Add the approved compact squeeze carousel to channel pages, with a main image, two narrow previews and a translucent caption gradient. Reuse Bilibili covers, titles and links, support keyboard and rapid switching, resizing and reduced motion, and load the module only on channel pages.
- Expand, collapse and paginate nested replies inside dynamic cards. Fetch on demand, preserve long reply IDs, support retries and discard stale responses after closing or reopening comments. Retain native emoji assets and author profile links.
- Add opt-in danmaku jump suggestions for standard BV videos. A matching explicit timestamp from at least three different senders produces a prompt, with click-to-seek, undo and dismiss. Validate each part's CID and duration, bound response size and request time, cancel on disabling and load the module on demand (#64).
- Add creator filtering and grouping to Watch Later across shared drawer entry points. Distinguish identical names by UID, update groups and counts after deletion, and ignore stale list responses after reopening (#82).
- Add a Subscriptions view to Favorites for subscribed collections and other users' saved folders, with list pagination and retry support. Separate cache keys by content type, fetch each complete collection once and render its videos in batches, and discard stale responses after switching views (#75).
- Integrate #87 "Danmaku airborne", disabled by default. Click an underlined timestamp to seek, with undo available. Correct malformed, ambiguous and hour-based timestamps, reject out-of-range seeks, and clean up notices on media changes or disabling. Load the feature on demand and parse timestamps locally.
- Restore a live badge below the profile avatar that opens the corresponding live room. Live status loads independently so slow or failed status requests leave profile information and actions usable (#71).
- Add previous and next scroll buttons to the followed-creator strip on the dynamic feed. Controls reflect scroll boundaries, search results, and viewport changes, and support keyboard input and reduced motion. Keep the empty search field stable on blur so creator clicks reach their target (#72).
- Add Collections and Series to user spaces, with covers, video counts, detail views, pagination, list view, empty states and retry. Discard stale responses after switching tabs (#67).
- Add native Bilibili image and emoji support to private messages: select, paste or drop a single image with preview/removal; lazily load emoji packs with categories, search and cursor insertion, and render original emoji images/GIFs in chat. Preserve failed drafts, cancel uploads on conversation changes and retry only the unsent part of mixed image/text messages.
- Add classic / Bilibili blue / pink accents and soft frosted / liquid refractive controls. Classic colors and soft frosting are the defaults; primary actions and links share theme variables while notifications and errors keep semantic colors. Soft mode skips displacement-map computation; large drawers use solid surfaces. Keep the classic home layout and pill search field.
- Add responsive 2 / 3 / 4-column favorites, full hover previews and a plain three-dot menu. New installs open folder contents directly while existing choices remain intact. Personal shortcuts can be reordered with keyboard focus preserved; watch-later icons match native search cards.
- Add “Mark all as read” for all message categories, keeping the separate chat action. Refresh server unread counts after processing and retain failed categories and drafts. Fix ignored chat acknowledgement failures, the 25-page cap, and system cursor handling across personal notices and announcements, including cursor precision.
- Added an Upload visibility option (#11) and fixed narrow headers pushing the avatar off screen and displacing the account card (#38).
- Added collapse/reopen controls for both generations of native nested comments while preserving pagination, drafts and asynchronous replies (#11).
- Added opt-in community advertisement skipping (#64), using BilibiliSponsorBlock's read-only hash-prefix API and matching the current CID and duration. Skips can be undone; network failures leave playback intact. Added the `bsbsb.top` host permission, with no new requests while disabled, and updated privacy information and attribution.
- Resolve missing comment identifiers on demand and expand pinned/hot replies below the post, with collapse and a full-comments link on failure (#61).

### Changed

- Add a 16px gap between the wide player and the action card, aligning the creator card with the action card's top edge. Cover ordinary videos, Watch Later, favorite playlists, zoom, mini-player scrolling and repeated mode changes so rounded borders have space below the player (#92).
- Apply existing theme, accent, radius and control-motion preferences to the live homepage's search, navigation, rankings, areas and room cards. Use native color variables with the native layout and recommendation player, supporting system theme changes, immediate disable and `?margin=off` without loading the watch-page UI module (#88).
- Style the new `/c/` channel components with shared typography, cover corners, text colors and carousel surfaces. Transparent channel containers allow the selected background to show through. Add light/dark theme and video-navigation regressions (#84).
- Merge the real Fullscreen API regression from #77, alongside late-body initialization and transitions between live web and native fullscreen modes.
- Document direct temporary-extension installation from a built folder or ZIP in Safari versions that expose this developer option. The reporter in #12 confirmed successful installation and no obvious issues so far. Broader platform compatibility still requires ongoing validation.
- Pause background thumbnail generation when the swatches leave the viewport or the settings panel closes, and resume when visible. Reduce offscreen shader compilation and interaction delays on first use.
- Focus the image viewer's close button on opening, cycle Tab within the viewer and restore focus to the originating image on closing. Cancel pending opening animation after closing and preserve existing page scroll styles.
- Mount the watch-page card as soon as native hydration finishes, removing the previous polling delay of up to about 1.5 seconds. Coalesce startup observation by animation frame and bound its lifetime, with periodic checks covering late nodes.
- Load native profile-page drawers through a separate on-demand module, reducing the entry script by about 64% and lowering startup script parsing. Add regressions for initial loading, late mounting, hydration and native media node continuity.
- Update the header hover setting and its description to match the current sliding indicator behavior (#11).
- Add a responsive inset to profile statistics and action buttons, with left-aligned placement in narrow windows.
- Let the footprint card fill the content area when weather is disabled (#69).
- Use the homepage's standalone settings button across extension pages (#70).
- Reduce bundled Chinese font fragmentation from 97 to 34 files per family while preserving Unicode coverage, outlines and variable weights. Common-character groups remain separate; no system-font substitution or remote fonts. Use maximum Deflate compression for the release ZIP.
- Unify extension-owned action icons with locally bundled IconMCP outlines across navigation, search, favorites, messages, settings, feed actions and the image viewer. Preserve brand marks and native player/comment controls.
- Position the header glass indicator on interaction and use an interruptible 200ms transition, removing continuous hover layout polling and overlapping bounces. Add a 150ms emoji-panel entrance and a 140ms attachment fade; cancel on dismissal, removal or conversation changes and respect reduced motion.
- Soften the watch header fade and remove full-header blur in soft-glass mode. Render private-message sessions without waiting for profile requests, hydrate names/avatars progressively and show page-memory chat history before refreshing, preserving the active draft and focus.
- Restore the previous watch-page UI outside the requested title, player, uploader, danmaku-list and playlist area. Comments return below the player with their previous styling; remove fixed side comments, input-height options and the compact theme button. Preserve performance improvements and native nodes.
- Update home and watch settings lists only when their contents change, avoiding hidden order, CDN and filter-chip rebuilds during theme changes. Skip unchanged segmented-control values.
- Reuse folder geometry and cover nodes while hovering. Recalibrate after drawer/page scrolling, viewport resizing and column changes, preserving animated backgrounds and full hover effects.
- Keep visible backgrounds animated during playback, continuous scrolling and open drawers by removing obsolete pause conditions. Hidden tabs, covered fullscreen backgrounds and reduced-motion preferences retain their protections. Add activity regressions that count GL draw calls separately from physical-device FPS measurements.
- Keep the previous comment input height and heading typography, while retaining the modern comment editor's 14–17 text-size fix.
- Keep the classic home layout, pill search field and day/night switch; discard the side navigation proposal. Restore the previous watch header and day/night switch while preserving player, danmaku and playlist controls.
- Preview background intensity locally while dragging and persist once on release, avoiding repeated storage writes and full settings-panel synchronization.
- Render space profile identity and actions before slower statistics or optional banner fallback; patch only counters and the banner afterward, preserving focused controls and interaction state.
- Refresh unread badges when returning to the tab or window, including shortly after reading messages elsewhere; coalesce duplicate resume events.
- Stabilize interactive targets on draggable account cards: links and buttons use a pointer cursor, and hovering them holds the card position and tilt while other areas retain drag and flip behavior (#11).
- Preserved the native author card's measured width and replaced its scaling entrance with an opacity transition; removed excess share-button width (#38).
- Added regressions for native media seek/undo, application-window navigation, header controls, favorites, nested comments and card geometry.
- Added dynamic-data unit tests and browser regressions for delayed/failed refreshes, other feed tabs, zoom, comment fallback and late sidebars.
- Added browser regression tests for space drawers in light and dark themes, and included them in CI.

### Fixed

- Wrap watch-page toolbar actions when space is limited so menus and location controls stay inside the card. Keep the wide-mode sidebar in document flow to prevent native sticky positioning from abruptly moving recommendations into view. Check automatic wide mode immediately while waiting for native SSR hydration before interacting, reducing the fixed delay when controls are ready (#97).
- Remove cover tooltips that obscure hover previews on home and profile pages. Collapse the block action to an accessible icon during playback. Render attached video cards in dynamics while retaining the original post and comment targets, and prevent video statistics from wrapping or squeezing icons in article details (#93).
- Keep native comment picture-detail popups above the extension header so their close buttons remain clickable in both themes (#96). Extend nested-reply regressions to following and profile feeds, including pagination and retries, and check sun/moon alignment across three pages (#95).
- Fix the header covering live web fullscreen by recognizing the native `player-full-win` state. Cover repeated transitions, native fullscreen round trips, delayed body initialization and header restoration when only scroll locking remains (follow-up on closed issue #76).
- Fix native like and costume animations appearing at the page's top-left by preserving SVGA measurement before reparenting and costume icons. Cover normal and scaled layouts (#91). Add first-frame checks for reply expansion and pagination, verifying the existing `--bg1_rgb` dark-loading fix (#90).
- Stop resize-triggered shader draws after disabling animated backgrounds or selecting an image. Verify control-effect preferences against hardware animation and the software-rendering static fallback, excluding settings thumbnails from draw counts.
- Fix a cold-start square-corner flash before the first theme mirror exists by applying default player styling synchronously and reconciling stored settings. Share the startup settings read and skip the watch UI module download when page redesign is disabled.
- Fix live leaderboard text blending into dark backgrounds and guard-skin text conflicting with the selected theme. Apply readable colors to ranking tabs, usernames and scores.
- Support the native columns on Watch Later and favorite-list playback pages, restoring the description/tag card and preventing the author card from overlapping a wide player. Align normal-mode author cards with the player top and wide-mode cards with the toolbar, preserving document positions through mini-player scrolling, page zoom and expanded tags (#11, #86).
- Merge #60 and prefetch enough cards for the intended scroll position before refreshing. Cover positions before, at and after the sticky boundary, top-of-page refresh, zoom, tab changes and failure recovery.
- Release size, visibility and pointer listeners and cancel pending animation frames when switching favorite categories or deleting cards, preventing removed folder components from accumulating.
- Fix the header covering live web fullscreen and failing to return after native fullscreen exits. Track player mode, native fullscreen and live web fullscreen separately, including fullscreen transitions and initialization before the document body is available (#76, informed by #77).
- Align the player after automatic wide-mode layout settles, leaving room for the header. Cancel alignment when the page has already scrolled, the user scrolls, the video changes or wide mode exits (#83).
- Preserve coordinates and pointer identity when replaying a delayed release after a triple-action hold. This fixes release-position feedback being placed at the top-left corner. Add normal-click, hold-timeout and successful-hold regressions. The loading-time percentage reported in #85 still requires independent measurement.
- Fix earlier settings notifications overriding the latest rapid theme toggle and interrupting the switch animation. Coalesce theme writes on home, watch and takeover pages, restoring settings and offering a retry after save failures.
- Hide the watch-page scroll ruler while settings or favorites drawers are open so its ticks cannot cover the panel or intercept clicks.
- Fix automatic web fullscreen being skipped when the native player starts in wide mode. Cover normal, wide, mini and fullscreen states, including manual exit behavior.
- Show server or network errors and stop polling when App QR authorization fails. Ignore earlier QR status responses after retrying, avoiding misleading expiry messages. Add regressions for theme writes, overlays, automatic player modes, the image viewer and authorization.
- Fix square corners on the black video loading surface. Apply the existing clipping before the native player sets its screen mode, covering radius settings, wide mode, mini player and fullscreen.
- Fix the weather search selecting the Shandong namesake of Zhuhai. The weather card and settings share explicit location candidates with regional details, including a supplementary city-suffix search for Chinese names. Discard stale searches and weather responses after clearing, switching cities, or returning to automatic location, and validate cached weather against the current coordinates (#73).
- Fix excessive trailing space in the native video share capsule and collapsed text after native label transitions. Cover counts, the copy prompt, and browser zoom levels (#38).
- Fix the creator card jumping upward and danmaku or playlist spacing changing when a wide player becomes a mini player. Preserve the preceding document layout and anchor sidebar placement to the original player placeholder, including resize, sidebar updates, and return to wide mode (#58).
- Fix the wide player covering the creator card during scrolling when native sticky positioning pins the left column. Keep the wide column in document flow and cover creator hit testing, screen-mode transitions, and recovery from the mini player (#58).
- Fix recommendations and playlists being pushed far below the player when automatic wide mode starts. Sidebar placement accounts for existing native spacing and removes the duplicate danmaku spacer, with coverage for automatic entry, manual toggling, late mounting, and cleanup (#58).
- Match the title container to the actual wide player's width, including window resizing (#66).
- Keep the home category bar's layout space during its sticky transition to prevent flickering while older followed videos load (#11 feedback).
- Remove the visible full-width header band while scrolling over image backgrounds. Drop the header tint, parent backdrop blur and lower mask across pages while keeping individual search/navigation glass controls. Add high-contrast background checks for scrolling, both themes and both glass modes.
- Fix uploader cards following the floating mini-player and creating excessive right-column gaps. Align against the player's document placeholder, preserve the initial gap during scrolling and recalibrate at the top; retain normal-mode, title-wrap and wide-mode-return alignment.
- Fix automatic feed filling bypassing its retry delay when recommendations are duplicates or fully filtered, causing repeated requests and skeleton creation. Coalesce automatic loads during empty-batch cooldowns; changing tabs, refreshing or restoring the previous batch clears the cooldown.
- Align the author panel with the player in normal mode, updating after title wrapping, resizing and leaving wide mode without moving native nodes (#11).
- Do not classify an intentional 30fps background cap as dropped frames; use the effective frame interval so removing the cap resumes the normal cadence while retaining load-based fallback.
- Fixed white reply-loading masks in dark mode by synchronizing the native `--bg1_rgb` token, including live theme changes (#65).
- Fixed the direct-open favorites setting across watch, search, space, message, feed, history and native-space entries, including live updates (#11).
- Disabled gravity simulation for fixed account cards, fixing gradual drift with dragging disabled; reduced-motion mode also stays fixed (#11 / #38).
- Kept search, profile and video navigation inside Chrome application windows (#18), preserving ordinary browser tabs, modified clicks and explicit Open in New Tab actions.
- Fixed collapsing feed height and header-widget jumps during refresh (#59), integrating PR #60 by @liguochuan00 with stale-request guards and zoom-aware positioning. Failed refreshes preserve the old list.
- Rendered emoji in dynamic posts, reposts and inline comments (#61), preserving original image URLs and falling back to text when loading fails.
- Reposition late-mounted or resized collection sidebars in wide mode and clean up observers and spacing when leaving wide mode (#58).
- Fixed the full-screen overlay blocking native space pages after drawers close.
- Kept the history drawer in its original style container so it appears above the space page.
- Cancelled pending close callbacks when reopening history; closing restores the previous scroll state and focus.
- Calculated history progress from watched seconds and duration, including the completed marker.

## [v0.52.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.52.0) · 2026-11-04

### Added

- **New "6 per row" grid option** (#48, GitHub #11): auto / 4 / 5 / 6, falling back 6 → 5 → 3 on narrow windows.

### Changed

- **Removed the YouTube-style layout** (#51): 映间 now ships a single visual language. Deleted `ui/yt/` (648 lines), both YT stylesheets, the `ytHome` setting and all branches that depended on it. Tag filtering, the space-page waiver and the message-toggle linkage are unaffected.

### Fixed

- **Header no longer reflows on hover** (#49, #50, GitHub #11): items keep a fixed width, a sliding indicator moves instead of expanding text, and each icon now has a native tooltip.
- **Background image applies immediately after upload** (#47, GitHub #31): `chrome.storage.onChanged` never fired when the settings object was unchanged; the uploader now notifies the background layer explicitly.

## [v0.51.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.51.0) · 2026-11-04

### Added

- **YouTube-style layout** (Settings → Appearance, off by default): Home, watch page, channel page and search page use a large-thumbnail + two-line-info arrangement; the header "Settings" entry becomes its own button instead of a row in the expandable menu. From PR #32 (@zwh-study); conflicts with `main` resolved as unions by the maintainer.
- **Tag filters** (Settings → Content filters, off by default): hide videos by tag on Home, Popular and channel uploads; space pages are exempt. Same PR #32.
- Space video cards show a "charging exclusive" badge. From PR #41 (@yangdev02), for GitHub #40.

### Changed

- Internal: `styles.css` split into 8 section files (joined in the original order, byte-identical, no cascade change); 53 vitest unit tests added and wired into CI; `settings.merge()` now validates the `theme` enum.

### Fixed

- **Message page refreshes promptly**: the list reloads when you switch back to the tab, when the window regains focus, and while the page stays open; entering from the header message panel forces a fresh fetch; the header unread badge stays in sync with the list. From PR #44 (@shaojunxiong-crypto).
- Fix: clicking "换一批" (next batch) on Home snapped the page back to the top (GitHub #39). The scroll position is preserved now; switching category tabs still returns to top.

## [v0.50.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.50.1) · 2026-11-04

### Added

- Home cards show the exact publish time (e.g. 2026-10-24 16:17:44) on its own line; new setting "Click category tab to refresh" (Settings → Home widgets, off by default). From PR #33 (@me1dlinger), for GitHub #25.

### Fixed

- Fix: only top/bottom fixed danmaku showed, no scrolling danmaku (GitHub #36). With the OS "reduce motion" on (e.g. Windows "Animation effects" off) or Margin's own reduce-motion setting, Margin shortened all page animations to an instant, which also made scrolling danmaku jump straight to the end. The player and danmaku layer are now excluded.
- Fix: native space sub-pages (favorites, bangumi, follows) weren't themed, and clicking Home / Dynamic / Uploads there needed a refresh to show Margin's space page (GitHub #30). Bilibili blue is now Margin ink, and moving to a space page Margin takes over now loads it automatically.
- Fix: footprint month strip jittering on horizontal scroll and clipping dates at both ends. From PR #14 (@Coffeiz).

## [v0.50.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.50.0) · 2026-11-03

### Added

- Feed page: like, repost and comment right on the card, no detail page needed. Like toggles instantly; Repost opens an inline box (optional text, sent only when you press Repost); Comment opens hot comments and an input inline (Enter to send), with "All comments" still opening the detail page. Endpoints per bilibili-API-collect. Thanks to @昵途人 for suggesting it, and @今天鱼块了吗 for the feedback.
- New "Corner radius" setting (Appearance → Layout): square / small / default / large for cards, buttons and panels; avatars stay round. Thanks to @博尔加诺斯 for suggesting it.
- New "Comment font size" setting (Appearance → Fonts): 14–17px. Thanks to @月明溪潺 for suggesting it.
- New "Expand labels on hover" toggle (Header): when off, header icons only expand their label on click. Thanks to @百叶间 for suggesting it.
- Co-created videos get a "合作" tag on the cover in Popular, Followed classics and space uploads; the recommendation API doesn't expose this flag, so the main feed can't show it yet. Thanks to @優希堂沙也香 for suggesting it.

### Changed

- Home: Recommended / Popular / Followed classics each keep their list and scroll position, so switching back picks up where you left off instead of jumping to the top. Thanks to @Ctrl_Shift_N for suggesting it.
- Home card titles show the full title on hover. Thanks to @大きい林檎番組 for reporting.
- Followed classics are now sorted newest first within each batch instead of shuffled. Thanks to @Order_阿包 for suggesting it.

### Fixed

- Home "Footprint + Weather" on narrower screens (1280–1859px) no longer pushes weather onto its own row leaving a big gap: the footprint card shrinks with the window (smaller cells) and weather stays alongside; they stack only below 1280px. The trailing partial month (<3 weeks) on the heatmap is no longer labeled, so labels don't overlap.
- Fix: pressing Space in the search box on the watch page played the video and the space never got typed. Margin's inputs live in Shadow DOM and the Bilibili player only checks the event target; keys typed in Margin inputs no longer reach the page. Thanks to @AAA卡利古拉 for reporting.
- Reply tree now also works with the legacy comment section Bilibili still serves to some accounts (v0.49 only handled the new one). Note it applies to replies after you expand them. Thanks to @飞行雪羢 for reporting.

### Notes

- Includes PRs #13, #15, #17 and #28 merged on GitHub.

## [v0.49.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.49.1) · 2026-11-03

### Added

- Messages: a "Load more chats" button now sits at the end of the chat list, so you can load more by hand if auto-loading doesn't fire; auto-loading at the bottom is also more reliable (it re-checks after each page).

## [v0.49.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.49.0) · 2026-11-03

### Added

- New reply tree for nested comments: expanded replies are indented by who they reply to ("回复 @name"), joined by hairlines, up to three levels deep. The page script can't read Bilibili's reply-parent field, so a reply is matched to the nearest earlier comment by that name and may occasionally land one level off; can be turned off in Settings → Watch page. Styling after klyv-ui's Comment Thread on 21st.dev. Thanks to @橘味魔术师 for suggesting it (inspired by BewlyCat's reply styling).
- New stepless speed keys on the watch page: X slows down and C speeds up by 0.1× (0.1×–16×); Z toggles between the current speed and 1×. The current speed shows briefly in the middle of the picture. Can be turned off in Settings → Watch page. Thanks to @岁月_2023 for suggesting it.
- "Comments N" on feed cards is now clickable: it opens the post in a new tab, scrolled to the comments. Thanks to @cyf84 for reporting that feed comments couldn't be viewed.

### Changed

- Calmer motion: the theme switch now takes 0.3 s with no overshoot instead of 0.5 s with a bounce; the account card no longer swings on its lanyard or tilts with the mouse by default (turn on "Draggable account card" to bring it back), and its fade-in is down to 0.2 s. Reduce motion turns all of it off. Thanks to @岁月_2023 for suggesting it.
- Space page: clicking "Following" now opens Set groups / Unfollow instead of unfollowing straight away; following someone opens group selection; the "⋯" menu can block the user. Thanks to @EA乖离 for the report and @我是真心困啊 for the suggestion.

### Fixed

- Fix: the row of followed-UP avatars at the top of the Feed page had disappeared, because Bilibili changed the response format and the old parser got an empty list. The row also no longer stops at 30, scrolls sideways with the mouse wheel, and can search your followings by name. Thanks to @bgbfbfb for the report.
- Fix: the Messages page showed only the first 20 chats. More now load as you scroll; chats outside the list get their name and avatar instead of a bare UID; a new "Mark all read" marks every chat read at once. The red badge that never cleared was most likely unread messages in chats you couldn't reach. Thanks to @随便起一个昵称就好啦 for the report and the diagnosis.
- Fix: system tips in chats ("you can send only 1 text message before they follow or reply") showed as a dark bubble of raw JSON; they're now small centered grey text. Thanks to @随便起一个昵称就好啦 for the report.
- Fix: System notices missed site-wide announcements (privacy-policy updates and the like) because only personal notices were fetched; "点击查看>>" and links inside notices are now clickable. Thanks to @随便起一个昵称就好啦 for the report.
- Fix: in dark mode, hovering a group in Bilibili's following/fans sidebar turned it white-on-white. Thanks to @EA乖离 for the report.

## [v0.48.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.48.0) · 2026-11-03

### Added

- Experimental "App feed" (Settings → Experimental, off by default): the home Recommended tab uses the Bilibili mobile app's recommendation API. Scan a QR code once with the Bilibili app to get the same personalised feed as on your phone; without it you get the non-personalised app feed. "Not interested" and blocking an uploader are sent back to the app feed. The token stays on this device and can be revoked any time. API and QR flow based on bilibili-API-collect and BewlyBewly's "Authorize app" (MIT), reimplemented natively.
- Experimental "X-style rerank" (off by default): following the candidate → scoring → filtering stages of X's open-source recommender, home recommendations are reordered on this device: uploaders you finish watching move up, quick exits (under 10 s) and "Not interested" move down; each batch mixes in up to 3 videos from people you follow posted in the last 48 hours (tagged "Following · new"); watched videos are dropped and the same uploader never appears twice in a row. Preferences come only from Bilibili's own watch history (cached for 6 hours); negative feedback stays local. Works together with the App feed.
- Merged PR #10 (@zwh-study): Reduce motion, global block words (search, watch-page recommendations, popular / ranking / bangumi too), global wide mode, hide ads (on by default, display only), home section order, and a message reminder toggle.
- Home: a "Previous batch" button next to "Refresh" brings back the batch you just replaced (click again to go forward). Thanks to @K-aloy for suggesting it, and to @我是真的小心眼 for the feedback.
- Background: new "Random pool" — random mode only picks from the styles you keep lit. Thanks to @K-aloy for suggesting it.
- New host permission `app.bilibili.com`: the app feed API has no CORS, so it is requested from the extension's background worker; nothing is requested while the feature is off.

### Changed

- Messages: replies / mentions show your quoted comment first (thin left rule) and then their reply, so short lines no longer look like two replies; the DM panel now fills to the bottom of the window. Thanks to @K-aloy for the feedback.

### Fixed

- Fix: the first ~1 s of a video played twice on open. The watch-page card backdrop was inserted into the left column before Bilibili's SSR page finished hydrating, so Vue saw a DOM mismatch, re-rendered the page and rebuilt the player; it now waits for hydration. Thanks to @K-aloy for the report.
- Fix: in web fullscreen the mouse wheel scrolled the page instead of changing volume (side effect of v0.43's scrollable web fullscreen). While the player fills the screen, the wheel over the picture changes volume as usual; over the bottom control strip, or once you have scrolled down to the comments, it only scrolls and no longer touches the volume. Thanks to @bgbfbfb for the report.
- Fix: long-pressing Like for the triple action only spun the ring once if you let go as soon as it filled. Margin's ring fills in 1.5 s but Bilibili's own long press needs longer; once the ring is full Margin now keeps the press held until Bilibili's triple lands (up to 2.5 s). Thanks to @阿埋为爱拉磨中 for the report.
- Fix: the message badge could keep one unread that never cleared. Unread counts now use the same newer endpoint as Bilibili's own header (falling back to the old one). Thanks to @-九条泷川- for the report.

## [v0.47.4](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.47.4) · 2026-11-02

### Added

- Messages: images in a chat open in an in-page lightbox (← → to switch, Esc to close); Ctrl-click still opens the original in a new tab.
- Comments: Enter sends, Shift + Enter adds a line; never sends while an IME is composing or an @ mention is being typed.

### Changed

- Settings: rarely changed options moved into collapsible drawers that show the current value when closed. Design reference: 21st "Accordion" (coss.com) and "Disclosure" (hero_ui).

## [v0.47.3](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.47.3) · 2026-11-02

GitHub issues:

### Added

- #8 Feed: in-page image viewer with ← → and thumbnails, long posts fold, whole card opens the detail, keyword / uploader blocklist applies to the feed, comment sort tabs on detail pages no longer touch the tab bar.

### Changed

- #9 Header "Dynamics" popover loads more on scroll instead of a fixed 8.

### Fixed

- #6 Watch-later / playlist pages: title no longer hidden under the header; after switching to the native page a "Back to MARGIN" pill appears.

## [v0.47.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.47.2) · 2026-11-02

### Added

- Live room skin: MARGIN header, canvas background instead of the room skin, rounded player and chat cards, light / dark aware. Playback, danmaku, gifts and chat untouched; full-page event templates stay native. Thanks to @桃花映眼 for suggesting reskinning live rooms.
- Video CDN node picker with latency test (Settings › Watch page). Only the stream host is rewritten and the original URLs stay as backups. Idea from bilisail. Thanks to @离港码头 for suggesting picking and speed-testing CDN nodes.
- New home tab "Classics": the most-played videos older than 90 days from random followed uploaders. Thanks to @wsxszzz for suggesting surfacing followed creators' older popular videos.
- Ctrl+K can be turned off (Settings › Header); / still opens the command palette. Thanks to @真红love的宝贝鱼 for suggesting handling Ctrl+K shortcut conflicts.

## [v0.47.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.47.1) · 2026-11-02

### Added

- Header shortcuts are customizable: toggle each entry in Settings › Header and reorder the Bilibili links with arrows; Settings always stays, with a reset button. Thanks to @离港码头 for suggesting customizing header icons.
- Content zoom 100% / 110% / 120% for home, space, messages, history and feed; sticky tabs keep their offset. Thanks to @桃花映眼, @゙゙入间美兔 for suggesting text being too small and too much whitespace.

### Changed

- Space page tabs and tools become a sticky pill bar instead of sitting on top of video covers.

## [v0.47.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.47.0) · 2026-11-02

### Added

- Space page: search within the uploader's videos (box next to the Videos tab, Esc clears). Thanks to @戊水Amber for suggesting searching within a creator's space.
- Space page: "Recent coins" and "Recent likes" tabs, shown only when the user made them public. Thanks to @离港码头 for suggesting showing recent coins and likes.
- Watch-page scroll ruler can be dragged, not just clicked. Thanks to @海虎爆破拳11 for suggesting dragging the scroll ruler.
- Settings › Appearance: "Body font" (any installed font name; also used for titles when set to Sans) and a "Monospace numbers" toggle. Thanks to @我的王之力啊123, @Eyedazzler for suggesting choosing a local font and turning off mono.
- Warn once when BewlyBewly (or a similar full-site extension) is also running, since the two take over the same pages (reported: only the search page restyled on Edge). Thanks to @Eous_the_Bangboo for suggesting only the search page working in Edge.

### Changed

- Home: the header search fades in once the big search box scrolls out of view. Thanks to @吉安天命 for suggesting keeping search visible while scrolling.

### Fixed

- Fix "Message" on the watch-page uploader card opening Replies instead of the chat: Bilibili links use `#whisper/mid…` (no slash); both forms now open that conversation. Thanks to @离港码头 for suggesting fixing the message link.
- Fix missing space banner: complete legacy host-less `bfs/space/…` paths; fall back to `web-interface/card` for name, avatar and banner when acc/info is risk-controlled (-352). Thanks to @FUSEAKIRA for suggesting the missing space banner.
- Weather clock runs on its own 15 s task instead of the sky animation, so it no longer freezes while scrolling, with a sheet open, or under reduced motion (the sun/moon still move with local time). Weather data refreshes every 30 minutes. Thanks to @海虎爆破拳11 for suggesting the frozen weather clock.

## [v0.46.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.46.0) · 2026-11-01

### Added

- "Not interested" on home cards: hover × or the context menu fades the card out and reports it through Bilibili's own home-feed feedback endpoint, with undo (which cancels the feedback). "Block uploader" also tells Bilibili "don't show this uploader". Thanks to @A一命二运三风水 for suggesting disliked videos still being recommended.
- New appearance setting "Title font": serif (default) or sans, applied to home, takeover and skinned pages. Thanks to @这是我小号不用怀疑, @Eyedazzler for suggesting letting users choose the font.
- New appearance setting "Draggable account card": off keeps the card hanging still; click still flips it. Thanks to @nianyi呀 for suggesting a switch for dragging the account card.

### Changed

- The "Grain" background no longer looks like TV static: grain is now fixed to screen pixels instead of re-randomised every frame, at half strength (frame-to-frame flicker 1.03 → 0.07). Thanks to @昂卟哩唔啵 for suggesting the flickering grain background.
- Card hover buttons drop their backdrop blur for a solid translucent fill.

### Fixed

- Fix message center unread dots not clearing until refresh: opening a whisper sends the read ack (update_ack); opening replies / @ / likes / system clears the sidebar count and advances the system read cursor; the header badge refreshes right away. Thanks to @Weslie077, @戊水Amber for suggesting unread dots not clearing.

## [v0.45.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.45.0) · 2026-11-01

### Changed

- Much lighter favorites sheet: compositor time per frame while scrolling drops from ~13 ms to ~4.5 ms, hovering folders ~16 ms → ~10 ms, and on the watch page ~18 ms → ~8 ms. The biggest cost was the sheet's own backdrop-filter: every frame of the animated background or the playing video behind it forced an 820 px-wide area to be re-blurred. The favorites sheet and sheets on the watch page are now solid (they were already 90% opaque, so the look barely changes).
- While any sheet (settings, favorites) is open, the animated background and weather animation freeze.
- Folder hover parallax no longer rewrites CSS variables on the folder root (which restyled the whole folder including its blurred copy); it moves the few layers directly, and the highlight translates instead of repainting its gradient. Hover style recalculation roughly halves.

### Notes

- Approach informed by similar fixes on GitHub: Slush97/grimoire#264, vuejs/vitepress#1049, nextcloud/server#45452.

## [v0.44.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.44.0) · 2026-11-01

### Changed

- Faster load: MARGIN's own script time on the watch page drops from ~650 ms to ~240 ms, home from ~450 ms to ~340 ms. Removed forced reflows during load: the sun/moon switch's first paint (~160 ms), segmented controls measuring inside the closed settings sheet (~110 ms), QR codes now drawn when idle, liquid-glass maps computed once per size.
- Smoother scrolling: script time while scrolling the watch page drops from ~440 ms to ~150 ms. The header TV eyes no longer read layout on every pointer move and frame; the scroll ruler stops reading page height inside scroll events and only updates the ticks that change; the watch card underlay no longer re-measures every 1.5 s.
- Background canvas and footprint heatmap sizes now come from ResizeObserver instead of extra layout reads.
- Lighter loads on other pages too: MARGIN script time on space ~2.1 s → 0.5 s, feed ~1.5 s → 0.45 s, history ~1.3 s → 0.45 s, search ~1.2 s → 0.6 s (relative, sandbox software rendering). The settings sheet is built on first open (~220 nodes); the account card is built on first avatar hover and no longer downloads two large avatars at load; segmented controls measure only in post-layout callbacks; the header TV reads its color after layout; icons are parsed once and cloned.

## [v0.43.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.43.0) · 2026-11-01

### Added

- Settings "Home top" becomes "Home components": hide the search box, date row or refresh button individually; hiding the big search brings back the header search. Thanks to @Riiiiiiiiick for suggesting managing home components.
- New "Card info": toggle uploader, views, danmaku, publish time, duration and recommendation reason on home video cards; separators follow automatically.
- New header "Zones" entry: hover for 24 Bilibili zones (anime, guochuang, movies, animation, games, knowledge…). Thanks to @真新镇的撒东西 for suggesting the missing zones entry.
- New "Watch page" settings: auto web fullscreen (off by default); scrollable web fullscreen (on by default) — scroll down to the comments while the player scrolls away, Esc exits. Thanks to @scorpio19xx for suggesting auto web fullscreen and scrolling to comments in web fullscreen.

### Changed

- Less stutter: the animated background freezes while a video plays and in web/full screen, pauses while scrolling, and drops to 30 fps below the first screen; the weather card drops its blur while scrolling; closed settings/favorites sheets no longer take part in compositing.

## [v0.42.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.42.2) · 2026-11-01

### Changed

- "All favorites" in the header favorites popover opens the favorites panel in place instead of a new tab.

### Fixed

- Fix the footprint heatmap's last month label (e.g. "11月") wrapping onto today's cell.

## [v0.42.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.42.1) · 2026-11-01

### Fixed

- Fix web-fullscreen player being covered by the right column (uploader card, danmaku list, recommendations); header hides in web fullscreen. Thanks to @子时欧拉欧拉欧拉 for suggesting the covered web-fullscreen player.

## [v0.42.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.42.0) · 2026-11-01

### Added

- Video cards show danmaku count: uploader · views · danmaku · time; time hides first on narrow cards. Thanks to @ooohes for suggesting showing danmaku counts on cards.
- New setting "Videos per row" on home: auto (6–8 by width) / 4 / 5. Thanks to @看到你时我的表情belike for suggesting four videos per row.

### Changed

- Player control bar back to Bilibili's original (v0.40.0 floating glass dock removed), in-video views · danmaku chip removed.
- Favorites "play all" and watch-later playlists (/list/…) use the watch page styling. Thanks to @55348868 for suggesting supporting favorites play-all.
- Header hover popovers (live, messages, feed, history, favorites, watch later) open instantly, no 1.5s delay.

## [v0.41.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.41.0) · 2026-11-01

### Added

- Views · danmaku count chip inside the video, shown with the control dock.
- Hover preview on feed and space video covers; "Watch later" button on home, space and feed covers (block button moved top-left).
- History: uploader name links to their space; new timeline / grid views.
- Settings: manual weather city with candidates, or back to auto.

### Changed

- Watch page "one card" (after 21st Post Card, shadcnui-blocks): player, danmaku bar, actions, description and tags share one surface.
- Sending bar follows the theme again (reverts v0.40.1 dark body).
- Whispers: card / notice / share messages shown in full, sender avatar, wider chat.
- Watch: restyled uploader hover card, centered rec thumbnails, quick menu focus line and top gap fixed.

### Fixed

- Feed: live notices and live-room shares render (cover, title, area, popularity, LIVE badge); season / bangumi / course / music / common cards no longer blank.
- Feed sidebar fits the viewport and scrolls; all live users listed.

## [v0.40.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.40.1) · 2026-11-01

### Changed

- Danmaku sending bar merged into the player as one dark body in both themes; removed Bilibili's 1px white divider; translucent pill input and a separate pill send button.
- Thin bottom progress bar hides while the control dock is shown.

## [v0.40.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.40.0) · 2026-11-01

### Changed

- Player controls redesigned after 21st "Video Player" (chetanverma16): a floating rounded dark-glass dock inset 12px inside the video, white progress, spring in / blur out; all native controls kept.
- Danmaku input bar uses a pill input to match.

### Fixed

- Fix: home search trending list could differ from Bilibili's header because it was fetched once per page load; now refreshes every 5 minutes and uses the same signed endpoint.

## [v0.39.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.39.2) · 2026-11-01

### Changed

- Typography pass two (references: W3C clreq, Vercel Geist, Linear): comments go from Bilibili's 12/18px to 14/24px with Geist + Source Han Sans (watch and detail pages); automatic CJK–Latin spacing (text-autospace); tabular numerals everywhere; peer titles share one spec (space list titles 18px/1.45 like history), text-wrap pretty/balance; weights limited to 400/500/600; native-page secondary text now meets 4.5:1.

## [v0.39.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.39.1) · 2026-11-01

### Changed

- Style consistency pass (first round, for the "UI feels inconsistent" feedback): header gets a progressive blur + stronger fade when content scrolls under it; standalone pages drop the redundant Home button so every header has the same entries; stray radii (5/7/9/11px) snapped to 6/8/10/12px, one pink (#fb7299), search tab text back on the type scale (14px). Thanks to @P1r2y for suggesting the UI feeling inconsistent.

## [v0.39.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.39.0) · 2026-11-01

### Added

- Header hover lists now cover more entries (same 1.5 s rest delay, one open at a time): Live (followed streamers on air), Messages (unread per category), History (last 8 with progress and device), Favorites (folders with counts; clicking still opens the drawer), Watch later (with duration and progress). Thanks to @不遇春雪 for suggesting a hover list for history.

## [v0.38.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.38.0) · 2026-11-01

### Added

- Header "动态" (Moments) hover list: rest the pointer on the button for 1.5 s to open the latest 8 followed posts (avatar, uploader, time, type, title, cover). Move into the panel to keep browsing; leaving or Esc closes it, and opening clears the unread badge. Passing over the header does not trigger it. Thanks to @星星不在闪耀 for suggesting showing recent posts on hover.

## [v0.37.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.37.2) · 2026-11-01

### Fixed

- Fixed watch page recommendation covers where the hover preview spilled past the rounded frame and showed a black bar: the inline preview and frame preview now fill the cover and are clipped to its radius.

## [v0.37.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.37.1) · 2026-11-01

### Changed

- Watch page quick menu moved from bottom-center to the bottom-left corner. Collapsed it is a small translucent round button (fully visible on hover), so it no longer covers the video or comments; it still expands into the same panel. Thanks to @DML靓仔 for suggesting moving the quick menu off center.

## [v0.37.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.37.0) · 2026-11-01

Fixes from Bilibili comment feedback.

### Added

- Your own space page: Follow / Message are replaced by Favorites, History and Watch later shortcuts. Thanks to @--聪聪子-- for suggesting history and favorites on your own space.
- Favorites: new setting "Open favorites directly" lists all videos on click instead of fanning out the latest four. Home now opens Favorites / Watch later from `bilibili.com/#fav` and `#later`; the ID card shortcuts use them. Thanks to @--聪聪子-- for suggesting opening favorites directly.

### Changed

- Following feed avatar strip: creators with new posts come first and get an accent ring plus a dot (the logic existed but had no styles); the selected avatar now uses an ink ring so it reads differently. Thanks to @--聪聪子-- for suggesting avatars for creators with new posts.

### Fixed

- Home infinite scroll: fixed the feed sometimes stopping at the bottom. It now re-checks remaining height after each load and when scrolling stops, retries later when a whole batch is filtered or duplicated, and silently retries the recommendation API twice on transient errors. Same fix on the Following feed page. Thanks to @小龙爱搓澡 for suggesting infinite scroll stalling.
- ID card lag in Firefox: the card is positioned with `transform` and its size is cached, removing a forced reflow every frame; the bead chain only clears last frame's area; the photo backdrop uses an upscaled tiny image instead of `filter: blur`; the holo stripe only animates while hovered; blend-mode layers are dropped in Firefox. Thanks to @雪花Snow-Official for suggesting ID card lag in Firefox.

## [v0.36.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.36.1) · 2026-10-31

Safe-DOM cleanup ahead of Firefox Add-ons review.

### Changed

- Removed all 17 uses of `innerHTML` / `insertAdjacentHTML`. Bundled icons and fixed markup are now parsed with `DOMParser` (an inert document, no script execution) and imported, via new `setMarkup` / `appendMarkup` helpers.
- Search suggestions (home search box and command palette) no longer insert HTML returned by the Bilibili API: only the highlight tag is recognised and turned into text nodes plus `<mark>`; everything else is treated as plain text.

### Notes

- `web-ext lint` unsafe-assignment warnings went from 14 to 0. No visual or functional changes; regression-tested in Firefox 153 ESR and Chrome.

## [v0.36.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.36.0) · 2026-10-31

Firefox support.

### Added

- New Firefox package `margin-firefox.zip` (Firefox 140+), attached to every release alongside `margin.zip`. The code is identical to the Chrome build; only the manifest differs: an event-page background for Firefox, a gecko extension ID, and a data-collection declaration (weather uses an IP-based city lookup). Thanks to @秋前雨- for suggesting Firefox support.

### Fixed

- Fixed always appearing logged out in Firefox: Firefox content-script requests are sent as the extension, so Bilibili APIs never saw the login. Requests to Bilibili domains now go out as the page; Chrome and Edge are unaffected.

### Notes

- Tested on Firefox 153 ESR across home, watch, search, space, feed, messages and history pages in light and dark themes.
- Install via `about:debugging` → Load Temporary Add-on (removed on restart) until MARGIN is listed on Firefox Add-ons. The README now covers Firefox and other Chromium browsers.

## [v0.35.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.35.0) · 2026-10-31

### Added

- The Footprint heatmap and the weather card at the top of the home page can now be turned off separately: Settings → Home top. Both stay on by default. Thanks to @看不见的战争 for suggesting hiding the heatmap and weather card.

### Changed

- Turning Footprint off only hides it; activity is still recorded locally and comes back when you turn it on again. Turning weather off stops all weather and city-lookup requests.
- With both off, only the search bar remains and the feed moves up; with weather alone, the card keeps its 480 × 240 size, aligned left.
- When Footprint is off, the header Footprint button and the palette's "看足迹" show a notice with a one-tap turn-on.
- Settings export / import includes both switches.

## [v0.34.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.34.2) · 2026-10-31

### Added

- Added the missing Live entry: a 直播 (Live) link now leads the header shortcuts on every redesigned page, the command palette (Ctrl K) finds it by "直播" or "live", and the account card's quick links include it too. Thanks to @常喝新西粥 for suggesting adding a Live entry.

## [v0.34.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.34.1) · 2026-10-30

### Fixed

- Fixed the Footprint heatmap tooltip on the home page getting cut off when hovering the rightmost column (today). The tooltip now stays inside the card horizontally and flips below the cell when there is no room above.

## [v0.34.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.34.0) · 2026-10-29

Watch page title area and right column redesigned.

### Changed

- Views, danmaku, date, and copyright under the title now sit in one clear capsule with hairline dividers and monospace numbers instead of directly on the background.
- Uploader card follows 21st "Item With Actions" and "Profile Hover Card": avatar, name, two-line bio, a small message button at top right, and full-width buttons below a divider (solid follow with follower count, outlined charge). Avatars with pendants are scaled into the grid so they no longer cover the name.
- Episode list follows course-player tables of contents: monospace 01, 02… numbers, right-aligned monospace durations, a tinted current row, a count chip, and a progress line under the header. Cover mode keeps the native layout.
- The danmaku list header is a consistent 44px row.

## [v0.33.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.33.0) · 2026-10-29

New background: Gateway (汇流).

### Added

- Ported from 21st "Gateway Flow" (Neuform): 80 dotted Bézier paths converge from both edges, each carrying a particle inward; clicking sends out a shockwave that pushes particles away.

### Changed

- On the home page the paths converge on the search bar; elsewhere on the screen center. Dark uses white dotted lines on black, light uses dark ink on #eef1f6 paper, and line color crossfades with the theme.
- Drawn with Canvas 2D at device pixels (capped at 1.5×) so the dotted lines stay crisp; pauses like other backgrounds when hidden, during the intro, or with reduced motion, and keeps the same flow speed when throttled to 30fps.
- The settings thumbnail renders with the same code.

## [v0.32.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.32.1) · 2026-10-29

### Fixed

- Watch page "Up next" and recommendations: uploader name, play and danmaku counts used the faintest gray and were nearly invisible on dark backgrounds; they now use the secondary text color (≥4.5:1 in both themes), with matching icons.

## [v0.32.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.32.0) · 2026-10-29

Detail pages redesigned: single posts, opus articles, columns, and bangumi playback.

### Added

- New sticky sidebar: author card (avatar, followers, bio, follow / visit space), reading progress and estimated time, an auto-generated table of contents that highlights the current section, the uploader's latest videos, and like / coin / favorite / forward / comment.

### Changed

- Opus / column / single-post pages use a two-column layout ported from 21st "Article With Author Sidebar" (olewandowski1): a 708px article card with a full-bleed cover, 28px serif title, 16/28 body text, serif subheadings, hairline quotes, and rounded images.
- Sidebar actions forward to Bilibili's native toolbar, so counts, active states, and the native coin / favorite / forward dialogs stay intact. The native floating TOC and vertical toolbar are replaced on wide screens and restored when the window is too narrow.
- Native comments are kept; tabs get serif labels and a thin underline, and the duplicate "评论" heading is hidden.
- Bangumi playback: rounded player, serif title, episode and extras panels as cards, monospace episode chips with an inverted current episode.
- Smoke tests now cover an offline opus page: sidebar, author, TOC, actions, and no overlap with the article.

## [v0.31.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.31.2) · 2026-10-29

More accurate footprint, better keyboard and screen-reader support, settings backup.

### Added

- New "Data" section in settings: export settings and footprint to a JSON file, or import a backup (validated and confirmed first; footprint days are merged, keeping the longer time).

### Changed

- Footprint timing: audibly playing video in a background tab now counts (listening only); in the foreground it still needs input within 90s or playback.
- A day only counts as "opened" and towards the streak after 1 minute in total; a bare open no longer lights a cell.
- History backfill only fills days without a local record, estimates each item conservatively (min of duration, progress and 20 minutes) and pages back to the earliest day shown on the heatmap (up to 60 pages).
- Adaptive heatmap levels: quartiles of your own active days over the last year, falling back to 15 / 45 / 90 minutes with fewer than 14 active days.
- The hover tooltip says where a duration comes from: local record or history estimate.
- Accessibility: clear keyboard focus rings on every control (search capsules light up when tabbed into), the closed settings sheet is no longer reachable by Tab, and icon-only buttons, avatar and image links now have accessible names.
- Contrast: light-theme secondary text (--faint) goes from 3.2:1 to 5.1:1, small accent-coloured text uses a deeper blue (≥4.6:1), and the watch page's tertiary text is darkened to match; the dark theme already passed.

## [v0.31.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.31.1) · 2026-10-29

Stability: history overlap fix, fall back to the native page on module errors, automated smoke tests.

### Changed

- New smoke test `npm run test:smoke`: loads the built extension and opens home, watch, search, space, messages, history and feed on an offline mocked Bilibili, checking for extension errors, key elements, non-overlapping history rows, native fallback and the background footprint timer, and saves light and dark screenshots. GitHub Actions runs it on every push (separate smoke workflow, screenshots uploaded as artifacts).

### Fixed

- Fixed history timeline items overlapping each other (since v0.23): the home search box's `.hs-row` class shared its name with history rows and squeezed each entry to 54px. The history page now uses its own `hi-` prefix.
- If a page module fails to load or mount, you no longer get a blank page: the error is logged, Margin's UI is removed and the page is handed back to native Bilibili (reloading once when native scripts were blocked).

## [v0.31.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.31.0) · 2026-10-29

Performance: per-page code loading, sliced CJK fonts, one scheduler for timers.

### Changed

- The entry script injected into every Bilibili page drops from 447 KB to 34 KB: UI code for home, watch, search, space, messages, history and feed now loads on demand by route; the intro engine and the ID-card QR code library load only when used.
- Both CJK fonts (Noto Sans SC subset 1.7 MB, LXGW Neo ZhiSong subset 1.3 MB) are split into ~100 frequency-ordered slices so pages only download the characters they show; font traffic on a first home load drops from 3.25 MB to 1.68 MB.
- All periodic work (footprint timing, unread badges, trending rotation, weather animation, comment skin) shares one scheduler and pauses entirely while the tab is in the background.
- Footprint time is now accumulated by a background service worker, so several Bilibili tabs no longer overwrite or double-count each other. Data format unchanged.
- The watch-page skin stylesheet is applied at document start without waiting for the UI code, so the native page doesn't flash.

## [v0.30.3](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.30.3) · 2026-10-29

Lighter opening animation, fixes stutter.

### Changed

- While the intro plays, the home background, weather animation and header TV eyes it fully covers are paused, resuming as soon as it fades out, so they no longer compete for the GPU.
- The intro nebula is evaluated twice per pixel instead of once per dispersion sample (20×), with 3 noise octaves instead of 4.
- Adaptive resolution for the intro canvas: pixel density steps down on sustained dropped frames.

## [v0.30.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.30.2) · 2026-10-29

Shader background for the opening animation.

### Changed

- The intro background is now a flowing nebula using the Live Orb fbm domain warp: Bilibili blue breathes at the centre like an orb, pink and orange drift around it; soft tinted paper in light mode, a dim glow on near-black in dark mode.
- The glass tile refracts this moving backdrop, so its rim dispersion visibly bends it.
- Reverted the v0.30.1 skeleton shader (misunderstood request); skeletons use the CSS shimmer again.

## [v0.30.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.30.1) · 2026-10-29

Shader loading skeletons.

### Changed

- Cover placeholders on video cards and Watch Later now use a WebGL shader: the Live Orb fbm domain-warped ink fog drifts slowly, with an occasional pink-to-orange accent and a diagonal light sweep; text lines keep the CSS shimmer.
- One shared WebGL context renders a small image; each cover copies its own region via a 2D canvas. ~30fps, stops as soon as skeletons are gone, one still frame under reduced motion, CSS shimmer kept without WebGL.

## [v0.30.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.30.0) · 2026-10-29

The header TV comes alive.

### Changed

- The top-left TV's eyes are now drawn in WebGL (a port of the 21st Live Orb technique): the screen is a slightly convex CRT surface, the two capsule eyes sit on it and turn in 3D toward the pointer with perspective foreshortening, blink now and then, and glance around after the pointer rests for 3 seconds.
- No animation frames while still; a timer waits for the next blink or glance. Pauses when the tab is hidden, the icon is off screen, or reduced motion is on.
- Follows the day/night theme; falls back to the original SVG icon without WebGL or after a lost context. The intro still lands on the same spot.

## [v0.29.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.29.1) · 2026-10-29

Favourites card size fix.

### Fixed

- Video cards in the Favourites sheet are back to auto-fill width (min ~210px) instead of inheriting the home page's 6/7/8-column grid. Regression from v0.25.0.

## [v0.29.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.29.0) · 2026-10-29

Performance, see docs/performance-v0.29.0.md.

### Changed

- Takeover pages (home, feed, history, messages) now block the hidden native Bilibili scripts: home load script time 2.0s → 0.3s, JS heap 48.5MB → 3.6MB, nodes 15k → 2.7k. Space page excluded; risk-control 412 / -352 lets native scripts through once.
- Weather dot sky reuses its paths and only updates d.
- ID card animation loop sleeps once settled and wakes on pointer input.

## [v0.28.3](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.28.3) · 2026-10-29

Secondary text legibility.

### Changed

- Secondary text tokens (--muted, --faint, native --text3, --graph_medium) darkened in light / lifted in dark so they stay readable over the colourful animated background.
- Watch page meta row (views, danmaku, date, copyright, AI notice) now uses --muted with selectors updated for the current Bilibili DOM; soft shadow in dark mode.

## [v0.28.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.28.2) · 2026-10-29

ID card back re-laid out (keeps the original 21st ID Card Lanyard Connect row).

### Added

- Links as a 2×3 grid under an "ACCOUNT" eyebrow; adds Message center.
- New quick-access icon row: favourites, history, watch later, dynamics.

### Changed

- Log out moved to the signature line; no more empty gap, stripe and barcode tightened.

## [v0.28.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.28.1) · 2026-10-29

ID card front re-laid out (after 21st ID Card Lanyard + Flip Card stats row).

### Changed

- Following / followers / coins as a three-column stat row; exp numbers share the line with the membership role.
- Top-right shows level and UID; info rows show exp to next level, B-coins and a scan hint.
- No text on the card below 10px, matching the site type scale.

## [v0.28.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.28.0) · 2026-10-29

Avatar ID card upgrade.

### Changed

- ID card enlarged ~1.28× (scale 0.86 → 1.1) for readability.
- Front/back QR codes are now real (qrcode-generator, MIT) and open your space when scanned.
- Front footer now shows unread messages and new dynamics counts (clickable, highlighted when non-zero) instead of placeholder text.

### Fixed

- Hovering the avatar must dwell 200ms before the card drops, so passing over it no longer opens it.

## [v0.27.3](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.27.3) · 2026-10-29

Ball-chain ID card.

### Added

- A metal ball chain hangs from the avatar into the card slot, theme-aware.

### Changed

- Drag-swing and tap-to-flip kept; the card pivots at its slot.

## [v0.27.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.27.2) · 2026-10-29

No more lanyard rope.

### Changed

- The card floats under the avatar on a hidden pivot, still draggable and flippable, kept inside the viewport.

## [v0.27.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.27.1) · 2026-10-29

Card placement.

### Changed

- Clasp under the avatar, shorter rope, card at 86%.
- Tilted gravity keeps the card inside the viewport.

## [v0.27.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.27.0) · 2026-10-28

Avatar card becomes an ID card.

### Added

- Hovering the avatar drops a 21st ID Card Lanyard style card: rope physics, drag-swing, tap to flip, account links on the back.

### Changed

- Closes 0.5s after the pointer leaves.
- Home elastic gallery removed.

## [v0.26.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.26.0) · 2026-10-28

Dot-matrix weather card.

### Added

- New home weather card (21st Weather Widget port): animated sky, hourly and 3-day forecast.
- Open-Meteo + IP location, editable city, 30-minute cache.

## [v0.25.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.25.2) · 2026-10-28

Gallery follows recommendations.

### Changed

- The elastic gallery shows the first 5 recommended videos of each batch, refreshes with Shuffle and never repeats them in the grid.

## [v0.25.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.25.1) · 2026-10-28

Elastic gallery.

### Added

- Home widgets replaced by 21st Elastic Gallery: 5 accordion covers with vertical CJK titles; resume recent history when signed in.

## [v0.25.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.25.0) · 2026-10-28

Home layout matches search.

### Changed

- Home width, gutters and columns now match the Bilibili search page (6/7/8 columns by width).
- Footprint card fixed width with a widget slot.

## [v0.24.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.24.0) · 2026-10-28

Intro finale.

### Changed

- After the intro the TV flies to the top-left and stays as the home link.
- Header Command tab removed; Ctrl+K still works.

## [v0.23.3](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.23.3) · 2026-10-28

Watch menu type scale.

### Changed

- CJK 18px, English 11px tracked caps, labels 14px.

## [v0.23.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.23.2) · 2026-10-28

Menu fonts and comment spacing.

### Changed

- Floating menu uses sans fonts (Margin Sans SC + Alte Haas Grotesk).
- 24px top padding on comments.

## [v0.23.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.23.1) · 2026-10-28

Comment skin.

### Changed

- Native comment header and composer follow Margin colours.
- Command palette entry moved to the header (Ctrl+K).

## [v0.23.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.23.0) · 2026-10-28

Combined homepage-search and performance update. Includes all optimizations and fixes from v0.22.5 through v0.22.7; no separate performance patch is required.

### Added

- Rotating trending-search placeholders, focus dimming, and an expanding homepage search panel.
- Recent searches, trending terms and input suggestions, with history deletion, keyboard selection and dismissal.
- A text-dissolve submission effect with simplified reduced-motion behavior.

### Changed

- Cached WebGL constants/palettes and reused glass displacement maps during header expansion, regenerating exact maps after dimensions settle.
- Reused yearly/monthly activity nodes, retaining centered date selection, current statistics/tooltips and midnight refresh.
- The theme switch uses transforms. Homepage/watch-page UI updates precede asynchronous persistence. The watch page removes the whole-page snapshot transition that obscured live switch motion, retaining the switch and background animations.
- Page color transitions have a narrower scope; background theme interpolation follows its normal target cadence to reduce contention.

### Fixed

- Backgrounds remain animated during scrolling, video playback and theme changes during playback. Accumulated deadlines correct high-refresh drawing cadence while retaining adaptive operation around 60/30 under load.
- Card-relative date-tooltip positioning fixes offsets caused by backdrop-filter changes; resizing and horizontal graph scrolling dismiss stale tips.
- Restored valid 0.8s front-panel and 0.75s file-card transitions. Pointer geometry reads are coalesced per frame, preserving folder headroom and fan clipping.

### Validation scope

Earlier targeted checks covered shader/component visual comparisons, activity-date logic, continuous animation, folder interpolation/final geometry, live homepage/watch-page theme switching and persistence. See [background/activity measurements](docs/performance-v0.22.5.md) and [folder/theme-switch measurements](docs/interaction-performance-v0.22.7.md).

These changes do not guarantee stable 60fps in every scenario. Earlier live concurrent-video tests still showed drawing-rate variation. The v0.23.0 local update verified code inclusion and release-file integrity; a complete performance suite was not rerun for that update.

## v0.22.7 · 2026-10-28

### Changed

- Moved the theme switch using transforms and narrowed page color transitions.
- Updated theme UI before saving settings and removed watch-page snapshots that froze the switch.
- Kept backgrounds animated during theme interpolation at the normal target cadence.

### Fixed

- Fixed duplicate easing functions that invalidated folder-opening transitions; coalesced pointer geometry reads.

## v0.22.6 · 2026-10-28

### Fixed

- Positioned activity-date tooltips in card-local coordinates.
- Dismissed stale tips on horizontal graph scroll and card resizing.

## v0.22.5 · 2026-10-28

### Changed

- Reduced glass-map generation, repeated WebGL uploads and activity-view node rebuilding.

### Fixed

- Corrected high-refresh background scheduling, retaining load adaptation and continuous animation during scroll/playback.

## [v0.22.4](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.22.4) · 2026-10-28

### Fixed

- Reserved folder-opening headroom and narrowed the fan/clipping region to reduce overlap with adjacent cards.

## [v0.22.3](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.22.3) · 2026-10-28

Watch menu English sub-labels.

### Added

- Each floating-menu item gets an Instrument Serif italic English sub-label.

## [v0.22.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.22.2) · 2026-10-28

Watch menu font.

### Changed

- Floating menu uses LXGW WenKai Medium, subset to the menu characters only (5.6KB).

## [v0.22.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.22.1) · 2026-10-28

Day/night switch colours.

### Changed

- Warm paper track, white clouds and a Bilibili pink-to-orange sun by day; ink track and cool white moon by night.

## [v0.22.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.22.0) · 2026-10-28

New day/night switch.

### Changed

- Theme toggle replaced by a native port of Uiverse theme-switch, keeping its structure, proportions and curves.
- Page colour fade now 500ms, in sync with the switch.

## [v0.21.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.21.1) · 2026-10-28

Sun/moon toggle fixes.

### Changed

- Back to the original 21st Sun Moon Theme Toggle behaviour: colour-only page fade, 150ms button easing, twinkling stars.

## [v0.21.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.21.0) · 2026-10-28

Scroll performance and motion tokens.

### Changed

- Large blurred surfaces drop their backdrop while scrolling; off-screen cards skip rendering.
- Motion unified to three easing curves and 150/200/300/400ms durations; press feedback on buttons.

## [v0.20.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.20.0) · 2026-10-28

Footprint card glass.

### Changed

- Footprint card uses 21st Glass Calendar glass (translucent fill, 24px blur, hairline border, 24px radius); GL refractive lens disabled.

## [v0.19.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.19.0) · 2026-10-28

Footprint month view.

### Added

- Footprint card gains a 21st Glass Calendar month view: year/month toggle, scrollable day strip, tap a day for details.

### Changed

- Background targets ~60fps and steps down on slow frames.
- Header selection pill becomes a clear highlight.

## [v0.18.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.18.1) · 2026-10-28

Typography pass.

### Changed

- Font sizes reduced to a 12-step integer scale on a 4px spacing grid.
- Serif only for titles ≥16px, mono only for numbers and English eyebrows, tighter CJK tracking, concentric radii.

## [v0.18.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.18.0) · 2026-10-28

History and feed pages.

### Added

- History and the feed home become Margin pages (21st Activity Timeline / SocialPostCard).

### Changed

- Instrument Serif Latin titles and italic English eyebrows.

### Fixed

- Fixed the square corner on the collapsed danmaku list.

## [v0.17.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.17.0) · 2026-10-28

Intro animation.

### Added

- Home intro (21st Glass Reveal with the Bilibili TV), once per session, skippable, can be turned off.

### Fixed

- Fixed a stray blue dot on the triple-action button.

## [v0.16.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.16.0) · 2026-10-28

Header complete.

### Added

- Header adds VIP, Creator Center and Upload, plus unread badges for messages and feed.
- Avatar card with level, following, followers, coins and sign-out.
- Create and delete favourite folders.

## [v0.15.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.15.0) · 2026-10-28

"Flux" background.

### Added

- New Flux background: a WebGPU compute particle flow field, loaded only when selected, with a WebGL fallback.

## [v0.14.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.14.2) · 2026-10-28

Performance.

### Changed

- Background thumbnails in settings compile lazily and are cached.
- Scrolling reuses the background texture; software rendering keeps the background static.

## [v0.14.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.14.1) · 2026-10-28

Watch page shadows.

### Changed

- Action pills, description and comment cards and the floating menu use Smooth Shadows with a hairline ring.

## [v0.14.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.14.0) · 2026-10-28

Shadow and radius tokens.

### Changed

- Shadows unified to --sh-xs/sm/md/lg plus a --ring hairline (movements.dev Smooth Shadows); nested radii are concentric.

## [v0.13.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.13.2) · 2026-10-28

Heatmap glass tweak.

### Changed

- Softer edge bend and aberration on the heatmap glass, lighter border and shadow.

## [v0.13.1](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.13.1) · 2026-10-28

Refractive heatmap glass.

### Changed

- Heatmap glass follows movements.dev Refractive Glass, with inner stroke and sheen.

## [v0.13.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.13.0) · 2026-10-28

Space and messages layout.

### Changed

- Space header becomes a large fading banner with a big serif name; videos gain a list view.
- Messages grouped by day with sentence-style notices and quotes; DMs grouped by date.

## [v0.12.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.12.0) · 2026-10-28

Space and messages.

### Added

- Personal space rebuilt as a Margin page: editorial profile bar, videos and posts.
- Message center rebuilt: categories, notice stream and DM conversations.

## [v0.11.5](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.11.5) · 2026-10-28

Theme switch sync.

### Changed

- Removed the header bottom hairline.
- Background palette and toggle animate in step; watch page fade is 1740ms.

## [v0.11.4](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.11.4) · 2026-10-28

Performance and search page.

### Changed

- Background shader renders at lower resolution and 24fps, pausing while scrolling or playing video.

### Fixed

- Search page box matches the header, suggestion popup fixed, sticky search bar hidden.

## [v0.11.3](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.11.3) · 2026-10-28

Update notice and Edge listing.

### Added

- Popup shows when a new version is available.
- Edge Add-ons listing assets: privacy policy, screenshots, logo, publish script.

## [v0.11.2](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.11.2) · 2026-10-28

Favourites, wide mode, triple action.

### Added

- Margin triple-action animation (21st Hold to Confirm + Like Burst).

### Fixed

- Favourites wrap to multiple rows; right column yields in wide mode; danmaku list edges fixed.

## v0.11.1 · 2026-10-28

Header hover.

### Changed

- Header shortcuts expand into labelled pills on hover.

## v0.11.0 · 2026-10-28

Fonts and typography.

### Added

- Bundled font subsets: Geist, Geist Mono, Source Han Sans, LXGW Neo ZhiSong; editorial typography.
- Header tooltips (21st Tooltip port).

## v0.10.6 · 2026-10-28

Full-strength liquid glass.

### Changed

- Background strength and fade mask moved into GL compositing so the glass is no longer washed out.

## v0.10.5 · 2026-10-28

Physically based liquid glass.

### Changed

- Heatmap glass rewritten: curved-edge refraction with Fresnel, dispersion, light blur and directional highlights.

## v0.10.4 · 2026-10-28

Clear glass.

### Changed

- Heatmap glass drops the milky tint and heavy blur for edge refraction, dispersion and highlights.

## v0.10.3 · 2026-10-28

Home search box.

### Changed

- Large centred search box on home; header search hidden there.

## v0.10.2 · 2026-10-28

Search page fix.

### Fixed

- Only one search box on the search page.

## v0.10.1 · 2026-10-28

Theme fade safeguard.

### Fixed

- 1.6s fallback so the theme cross-fade never gets stuck.

## v0.10.0 · 2026-10-28

Site-wide takeover.

### Added

- Search and other pages get the Margin look; shader backgrounds site-wide.

### Changed

- Liquid-glass heatmap; two-column command palette.

## v0.9.3 · 2026-10-28

Watch page theme switch.

### Changed

- Whole-page cross-fade on the watch page; softer dark-mode glass highlights.

## v0.9.2 · 2026-10-27

Feed bar fix.

### Changed

- Removed the grey glass strip under the feed tabs.

## v0.9.1 · 2026-10-27

Header logo removed.

### Changed

- Removed the top-left header logo.

## v0.9.0 · 2026-10-27

Shader backgrounds.

### Added

- Six 21st shader backgrounds; footprint card loses its border.

## v0.8.0 · 2026-10-27

Glass footprint card and scroll ruler.

### Added

- Glass footprint card, shimmer skeletons and a ruler-style scroll indicator.

## v0.7.1 · 2026-10-27

Watch Later drawer.

### Added

- New Watch Later side drawer.

## v0.7.0 · 2026-10-27

Command palette and context menu.

### Added

- Command palette (Ctrl+K) and a right-click menu on video cards.

## v0.6.2 · 2026-10-27

Sticky tabs.

### Changed

- Sticky category bar becomes liquid glass.

## v0.6.1 · 2026-10-27

Watch page menu.

### Added

- Floating quick menu on the watch page.

## v0.6.0 · 2026-10-27

Liquid-glass header.

### Changed

- Header becomes liquid glass.

## v0.5.2 · 2026-10-27

Player bottom corners.

### Fixed

- Fixed the player bottom corners.

## v0.5.1 · 2026-10-27

Player edge.

### Fixed

- Removed the black edge outside the rounded player.

## v0.5.0 · 2026-10-27

Watch page redesign.

### Added

- Watch page gets the Margin look: title, player, description and related column.

## v0.4.2 · 2026-10-27

Sun/moon toggle.

### Added

- New sun/moon theme toggle.

## v0.4.1 · 2026-10-27

Footprint on home.

### Changed

- Footprint heatmap moved onto the home page.

## v0.4.0 · 2026-10-27

Footprint heatmap and expandable tabs.

### Added

- Bilibili footprint heatmap (first open time and duration per day).

### Changed

- Header uses Expandable Tabs.

## v0.3.0 · 2026-10-27

Palettes and favourites.

### Added

- Mist blue / night blue palettes, ice background and glass-folder favourites.

## v0.2.1 · 2026-10-27

UI fixes.

### Fixed

- Fixed broken blur, narrow-screen header and sticky bar overlap.

## v0.2.0 · 2026-10-27

Settings and home features.

### Added

- Settings panel, feed filters, hover preview, favourites and animated backgrounds.

## v0.1.0 · 2026-10-27

Clean-room rewrite.

### Added

- Margin rewritten from scratch with Vite + TypeScript (vanilla DOM + Shadow DOM), no longer based on BewlyBewly.
- New home feed and header.

## Legacy (based on BewlyBewly, branch `legacy-v0.6`)

The first build before the clean-room rewrite, which restarted numbering at v0.1.0.

### v0.6.4 · 2026-10-27

#### Added

- 6 random shader backgrounds plus custom image background.

### v0.6.3 · 2026-10-27

#### Added

- Glass-folder favourites in the right column.

### v0.6.2 · 2026-10-27

#### Added

- Footprint heatmap in the right column (first visit time and duration per day).

### v0.6.1 · 2026-10-27

#### Added

- 21st interactions: hover preview, shimmer search, typewriter command palette, circular theme reveal.

### [v0.6.0](https://github.com/jiuyang5354/bilibili-margin/releases/tag/v0.6.0) · 2026-10-27

#### Added

- First preview: Bilibili home and watch page redesign on top of BewlyBewly.
