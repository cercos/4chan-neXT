## 4chan-neXT changelog

### 1.2.7.9 (2026-12-09)

- New Sync button in the settings footer: keep your settings, watched threads, your posts, hidden posts and read position the same on all your devices. Everything is encrypted in your browser before it is uploaded.
- New `watch` filter option: add `watch` to a filter and any thread whose opening post matches it is added to the Thread Watcher automatically.
- Thread Watcher sorting can now be set to Ascending or Descending.
- Export, Import and Reset Settings are now under Backup in the settings footer.
- Fixed the Index and Reply Navigation arrows needing two clicks after sitting idle. [#33](https://github.com/cercos/4chan-neXT/issues/33)
- Fixed a dragged thread landing in the wrong spot with manual sort in the Thread Watcher.
- Fixed captcha errors showing twice.

### 1.2.7.8 (2026-12-05)

- New News page in settings with neXT news and announcements. You can turn off checking for news.
- New "Mark Hot Posts" setting: posts with enough replies get a 🔥 and an optional scrollbar marker. [#9](https://github.com/cercos/4chan-neXT/issues/9)
- New "Pause Videos Off-Screen" setting.
- New optional stats footer for the Thread Watcher, brought over from 4chan-eX. [#12](https://github.com/cercos/4chan-neXT/issues/12)
- The Captcha Solver now works on the sign-in and report pages. On sign-in, where the Browser solver can't run, a note offers a one-click switch to Cloud.
- The Invisible captcha layout now shows itself when you need to act: a Cloudflare check you may have to tick, or 4chan's "Please wait a while" with a countdown. It hides again once that's done.
- Cloud solver answers that 4chan accepts or rejects now help improve its accuracy.
- **The Browser solver now updates its model automatically** and tells you when it does. You can turn this off with `Auto-update Browser Model`.
- Captcha setting descriptions now sit next to their checkboxes like other settings.
- "Open Threads in New Tab" now applies to the Thread Watcher, and manual sort reorders live while dragging. [#24](https://github.com/cercos/4chan-neXT/issues/24)
- Icon set changes apply instantly without a reload. Font Awesome icons updated to version 7. [#15](https://github.com/cercos/4chan-neXT/issues/15)
- Fixed other userscripts being blocked from running. [#22](https://github.com/cercos/4chan-neXT/issues/22)
- Fixed Tegaki not opening in Chrome. [#26](https://github.com/cercos/4chan-neXT/issues/26)
- Fixed X/Twitter embedded videos not playing.
- Fixed the Video Duration Badge getting rate-limited by 4chan. [#8](https://github.com/cercos/4chan-neXT/issues/8)
- Fixed "Hide stub" on threads and posts already stubbed by a filter. [#30](https://github.com/cercos/4chan-neXT/issues/30)
- Fixed dragging a watcher row to the tab bar opening a 404. [#24](https://github.com/cercos/4chan-neXT/issues/24)
- Fixed the per-image spoiler checkbox in the Quick Reply file list. [#25](https://github.com/cercos/4chan-neXT/issues/25)
- Fixed the index not scrolling to the top after changing sort or mode. [#16](https://github.com/cercos/4chan-neXT/issues/16)
- Fixed settings not responding to taps on mobile.

### 1.2.7.7 (2026-11-30)

- Stable release with everything from 1.2.7.4 through 1.2.7.6: the Dōgiri editor rework, a Cloud option for the Captcha Solver, the captcha layouts back plus a new Invisible layout, and `Stacked TCaptcha` renamed to `Enhanced Captcha`.

### 1.2.7.6 (2026-11-29)

- Dōgiri got a big rework and now works more like a regular video editor:
  - Build a video from clips: mark a range on the source, add it to the output timeline, then reorder, trim, duplicate or repeat clips however you like. Ctrl/Shift+click selects several at once.
  - A cleaner side panel with Output, Clips and Captions tabs, a Process step with a preview of the result, and Send to QR or Save file when you're happy with it.
  - Fit to board picks the size and quality for the board's limit by itself, and size estimates are much more accurate.
  - Simpler caption editing: add a caption at the playhead and edit its text, timing, position and size in the Captions tab.
  - Follows your theme's colors, works better on small screens, and offers to restore unsaved edits without getting in the way.
- Heads up if you have custom CSS for Dōgiri: its layout was rebuilt, so those rules will likely need redoing. Sorry about that.

### 1.2.7.5 (2026-11-28)

- The captcha layouts are back (Stack, Classic, Inline and Dots), plus a new Invisible layout that stays out of the way until you post, solves in the background, and shows its progress on the Submit button.
- `Stacked TCaptcha` is now called `Enhanced Captcha` (your setting carries over), and the captcha settings are easier to follow.
- Heads up if you use custom CSS: the captcha area of the Quick Reply was restructured, so some custom CSS for it may no longer work. Sorry about that. The Quick Reply now carries a class for the layout in use (`fourchanx-captcha-style-stack`, `-classic`, `-inline`, `-dots` or `-invisible`) and one for the captcha's state (`captcha-t-state-loading`, `-ready`, `-complete` and so on), which make good hooks for new rules.

### 1.2.7.4 (2026-11-27)

- Added a Cloud option to the Captcha Solver: it solves captchas on a server, so there's no engine or model to download.
- Clearer descriptions for the browser solver settings.

### 1.2.7.3 (2026-11-27)

- Updated the model to v1.2, now above a 95% success rate. To get it, open Settings > Posting and click `Update model` under the Captcha Solver. If there's no update button, click `Remove`, then `Download model`.
- Captcha improvements and fixes: the solver now leaves answers it isn't sure of for you to pick, and training sends and message text are more reliable.
- Removed the other stacked captcha styles in favor of the answer stack, since they didn't work well with the auto-solver.

### 1.2.7.2 (2026-11-24)

- `Save Captchas for Training` is now `Send Captchas for Training`: captchas from your successful posts are sent automatically to help train the captcha solver model, and Settings shows how many you've sent. Export has been removed.

### 1.2.7.1 (2026-11-23)

- Added a Reply Count filter: hide or highlight threads in the index and catalog by how many replies they have, e.g. `/<10/` or `/>=300/`. Also available in Easy Filters.
- Added a `Remux Videos` setting (on by default): MP4 uploads using VP8/VP9 video are converted to WebM in Quick Reply so 4chan accepts them, and you get a warning when an attached video won't be accepted.
- Added an experimental Captcha Solver (off by default) that fills in captcha answers for you to check before posting. It runs locally in your browser after a one-time 10.5 MB engine download and a separate model download, both of which need to be downloaded again if you clear your browser cache. Settings shows when a newer model is available.
- Added a `Save Captchas for Training` setting (shown when the Captcha Solver is on) to help improve the solver model. It saves captchas from your successful posts so you can export them from Settings as a `.jsonl` file. Please collect at least 100 before exporting. An upload location isn't available yet, so for now just export the file and hang onto it until one is provided.
- Fixed the captcha not loading in the Chrome extension.
- Fixed hovered videos restarting from the beginning when opened.

### 1.2.6.5 (2026-07-25)

- Big mobile revamp: the whole layout now works better on phones and touch screens. Turns on automatically on mobile, or toggle it under `Mobile` in Settings.
- Added the Dōgiri video editor: edit an attached video before posting without leaving the page. Cut it into clips, add captions, strip the audio, and render a new webm, with size-targeted renders for board limits. Attach a video to the Quick Reply and click the film button to open it. Includes named projects, per-video autosave with restore, undo/redo, a filmstrip timeline, and keyboard shortcuts. Settings live under Posting (`Dogiri Editor`, on by default; requires Quick Reply). See the [User Guide](./docs/user-guide.md) for details.
- Added a Columns option to the catalog: pick a fixed column count (1-12) or leave it on Auto.
- Fixed leftover theme classes sometimes applying the wrong color palette after switching themes to certain detached windows and other overlay windows.
- Fixed downloads hanging for some userscript managers.
- Various small refinements to embeds and their settings.

### 1.2.5 (2026-07-06)

- Switched the Chrome extension to Manifest V3.
- Added unit tests and CI test and build steps.
- Fixed the scrollbar thumb color fallback when an external styling script is active.
- Added a "Stacked Captcha Style" setting with three layouts for the stacked TCaptcha: Classic row (the original), Inline chips (default; compact chips beside the Get Captcha button, no status text), and Stepper dots (minimal dots beside the counter with hover previews). Keyboard controls work the same in all three, and error messages always show. The prompt's reference image is also drawn larger for easier matching.
- Various small styling and UI fixes.

### 1.2.4 (2026-07-02)

- Fixed the "Click Passthrough" setting not applying properly when off in Firefox: clicking an expanded video now contracts it instead of pausing.
- Stopped settings migrations from overwriting your existing preferences on update. The hcaptcha whitelist entries are no longer re-added if you already have them, and the relative-time setting is only migrated from the old option when you have not already set it yourself.
- Fixed the header board links sitting slightly off-center when "Centered links" is on. The centering previously assumed a fixed shortcuts width, so any other width (for example one set by a styling script) shifted the links off to one side. The header now uses a real centered layout, so the links stay centered no matter how wide the shortcuts area is.

### 1.2.3 (2026-06-27)

- Reworked auto-update hosting so rollbacks stick. Update checks now track new releases through the repository instead of always pulling the very latest, so installing an older release and turning off "Check for updates" in your userscript manager keeps you on that version instead of being force-updated forward. Normal updates still arrive automatically when a new release is published.
- Made compatibility with site styling scripts generic so it works across styling scripts rather than a single one. When a styling script is detected the Styling page names it, lets you hand individual sections (Site Style, Text Colors, Custom CSS) over to it with per-section checkboxes, and shows a shortcut to open that script's own settings when it exposes one.
- Fixed the per-section styling toggles resetting back to all-on after navigating between pages when a styling script loaded later than the page. Detection now waits for the script to appear before deciding, so your section choices stick.
- Made inputs, dialogs, menus, dropdown (select) popups, and detached settings windows follow the active theme instead of rendering as hardcoded white boxes. They now pull from a shared background color sampled from the live page, so they match custom and styling-script themes too.
- Settings-dialog scrollbars now use a neutral gray by default and step aside so a styling script can theme them when one is active.
- Added grouped modifiers to the Custom Board Navigation syntax: prefix a modifier before a brace to apply it to every board inside, instead of suffixing each one. For example `replace{ g biz pol }` is the same as `g-replace biz-replace pol-replace`, and you can combine modifiers like `title nt{ g a biz }`. Boards outside the braces, and any board that already has its own `-modifier`, are left untouched so per-board overrides still win.
- Updated the README screenshot and development guidance.

### 1.2.2 (2026-06-26)

- Added neXT settings highlights for the header menu as a green dot for neXT settings and an amber dot for changed menus or settings.
- Added a "Hide board banner" setting (Header menu, off by default) that hides the rotating board banner image at the top of the page.
- Fixed beside-scrollbar marker mode using a darker scrollbar thumb than over-scrollbar mode.

### 1.2.1 (2026-06-23)

- Added a "Video Duration Badge" setting (off by default) that shows a video length badge on webm/mp4 thumbnails. It reads each video's length from its metadata lazily, only as thumbnails scroll into view, so it uses a little extra bandwidth.
- Expanded the Custom CSS editor:
  - Added a line-number gutter.
  - Added a formatting options popover (the gear) to choose the indent (2 spaces, 4 spaces, or tab), a blank line between rules, and one selector per line.
  - Added a collapsible keyboard-shortcuts guide (Ctrl+/ comment, Ctrl+S save, Shift+Alt+F format, Tab/Shift+Tab indent, Enter auto-indent).
- Reorganized the Styling settings into clearer subsections, and added number inputs (with px units) beside the sliders for the catalog highlight border widths.
- Added number inputs beside the Thread Watcher dropdown's thumbnail size and hover-preview scale sliders, so you can type an exact value instead of only dragging.
- Various appearance and styling refinements across the settings pages and UI.

### 1.2.0 (2026-06-21)

- Added an "Icon style" setting (Settings > Icons) to pick the icon set used across the script's buttons and UI, with eight sets to choose from: Font Awesome (default), Lucide, Material Icons, Phosphor, Tabler, Bootstrap Icons, Heroicons, and Ionicons. Reload the page to apply the change everywhere.
- Added an Undo button for Mark All Read in the Thread Watcher, enabled via the "Show Undo Button" setting (Display menu, off by default).
- Added a "Then by" secondary sort to the Thread Watcher Sort menu.
- Added a bouncing down-arrow hint at the bottom of the Thread Watcher when the list has entries scrolled out of view.
- Fixed an expanded image not contracting on click when the Quick Reply comment preview was beside it in inline preview mode.
- Fixed thumbnail and hover preview toggle not toggling in thread watcher dropdown menu.
- Made the Quick Reply comment preview cheaper to update, so typing stays smooth with a big thread open.
- Improved load performance on large threads: theme color and styling work that previously ran many times during load is now cached and batched, and the scrollbar markers no longer rebuild on every post as the thread loads.
- Scrollbar markers now ride the native scrollbar instead of a custom JavaScript one, so scrolling stays smooth on long threads. Pick a mode from the Scroll markers header menu: "Beside scrollbar" (Single or Columns) sits the markers next to the native bar with its thumb tinted to the theme, and "Over scrollbar" (Single or Columns) floats them over the bar's lane, fading the native thumb on hover so the markers underneath stay visible. Over modes need overlay (floating) scrollbars and are greyed out otherwise; in Chromium enable the `#overlay-scrollbars` flag (`chrome://flags/#overlay-scrollbars`, also `brave://`, `edge://`, etc.). On Firefox and some browsers the native scrollbar is drawn over the markers, so hovering to preview in the Over modes can be unreliable; use a Beside mode if hovering is essential to you.
- Added a "Show preview" checkbox to the Scroll markers header menu (on by default) to turn off the post preview shown when hovering a scrollbar marker.
- Stopped the index unread line from bordering threads in the catalog; it now only applies to the index, as it did in XT.
- Improved page load on large threads by removing a layout reflow from the scrollbar check.

### 1.1.9 (2026-06-17)

- Completed the remaining three phases of the TypeScript migration (strict null checks, `noImplicitThis`, and `noImplicitAny`) via assisted codemods, so the entire `src/` tree now type-checks clean under full strict mode. Only optional tightening of leftover loose types remains.
- Fixed search not highlighting words that were split by line-break points in the text (e.g. inside long URLs).
- Fixed highlight neXT badges not showing due to issue with rollup.js.

### 1.1.8 (2026-06-16)

- Improved the Settings dialog on small screens: navigation collapses into a hamburger menu, horizontal navigation scrolls instead of wrapping, descriptions switch to tooltip mode with a mobile tap-to-reveal fallback, the archives controls use a compact layout, and footer actions move into a drop-up menu.
- Settings textareas that autosave on change now flash a "Saved" badge, and Ctrl+S/Cmd+S saves the focused settings textarea instead of triggering textarea tag shortcuts.
- Fixed the Quick Reply not remembering the last-used Name (and Options) after posting, restoring the pre-1.1.0 behavior where the name carries forward across posts and survives a page reload.
- Added a "Clear Name and Options After Posting" Quick Reply setting (off by default) for anyone who preferred the fields auto-clearing. When on, the Name and Options fields blank out after each post and aren't remembered across sessions. Subject and comment always clear regardless, and an "always" persona still overrides it.
- Scoped the old reCAPTCHA helper-layer CSS so it no longer disables post menu transitions.

### 1.1.7 (2026-06-15)

- Regex field searches (e.g. `comment:/cat|dog/i`) now highlight their matches in the index/catalog instead of only filtering the results. Text fields paint the matched characters; fields with no visible text (flag, file MD5, email, pass) glow the matching icon, and in catalog mode the thumbnail glows so the hit is still visible.
- Expanded the search box "?" help with grouped examples (keywords, per-field regex, lighting up icons/thumbnails, multiple fields) and the full list of searchable fields, with the example terms shown as standout pills.

### 1.1.6 (2026-06-15)

- Added settings page header controls to collapse or expand all sections at once, plus an accordion mode that keeps only one section open at a time.
- Improved settings page behaviors: sections highlight as a whole on hover/focus to track where you're working, and the Sauce and Quick Reply Personas "Detach" buttons moved into their section headers.
- Post menus now animate when opening and closing instead of popping in and out. The menu stays in the DOM and toggles visibility, so both the enter and exit transitions finish smoothly and can be customized with userstyles or Custom CSS.
- Inline sauce links are now wrapped in a `.sauce-container` span, so they can be targeted or revealed on hover with custom CSS.
- Fixed QR inputs not retaining values after submitting.
- Added setting to enable/disable thread watcher attachment system. (Threads & Posts > Monitoring > Thread Watcher > Attachment Controls)
- Fixed "Edit image" only inserting a quote instead of opening the image in the Tegaki editor.

### 1.1.5 (2026-06-14)

- Added a "Filtered thread" row to the catalog Highlights settings that configures how filter-highlighted threads look in the catalog (color, opacity, background, location, border, glow, text colors), with a "Use defaults" button. The color shows the theme's own filter color when left blank.
- Added an optional glow effect with adjustable intensity to the catalog highlight rows (Your post, Watched thread, Filtered thread).
- Added a "Highlight location" option (Tile or Image) to the catalog highlight rows, so the highlight can be drawn on just the thumbnail instead of the whole tile.
- Adjusted the Styling settings page layout and color controls.
- Added a "Format CSS" button and Shift+Alt+F shortcut to the Custom CSS editor that tidies indentation, braces, and spacing, and puts each selector of a comma list on its own line.

### 1.1.4 (2026-06-12)

- Added a keybind for the hide modifier, so the default Shift+click to hide can be reassigned to whatever modifier(s) you want.
- Added an "Undo last hide/filter" keybind (default Ctrl+Z) to undo recent thread hides and MD5 filters.
- Added Ctrl+/ to comment and uncomment the selection in the Custom CSS editor; multi-line selections are wrapped in a single comment, and comments nested inside it survive the round-trip.
- Added live class-name autocomplete in the Custom CSS editor, suggesting classes that exist on the page, with a toggle to turn it off.
- Added clickable color swatches in the Custom CSS editor's left gutter for each line with a color (hex, rgb/rgba, hsl/hsla); clicking one opens the native color picker and writes the result back in the line's original format, preserving any alpha.
- Added a "Detach" button to the Custom CSS editor that pops the whole section out into a floating, draggable, resizable window so you can edit with more room.
- Custom CSS now flashes a "Saved" confirmation when it autosaves, and Ctrl+S in the editor forces a save.
- The scrollbar now follows the active theme.
- Updated the script-manager icons.
- Fixed Quick Reply autofill (again): with "Allow Browser Autofill" on, the Name/Options/Subject fields use their original field names so browsers and password managers actually recognize them; with it off, the fields no longer lock up while typing. The toggle now also applies to an open Quick Reply immediately.

### 1.1.3 (2026-06-11)

- Fixed the persona picker beside the Quick Reply Name, Options, and Subject fields so it lists every saved persona for the board.

### 1.1.2 (2026-06-11)

- Index/catalog search now also matches the preview replies shown under each thread, not just the OP, so a thread no longer vanishes when your term appears only in a reply.
- Added an `op:` search prefix that restricts index/catalog search to OP text only (e.g. `op:catfish`); works glued or spaced, and `op:op:` searches OP text for the literal `op:`.
- Fixed index/catalog search misreading a pasted URL like `https://…` as a regex query, which matched every thread while highlighting nothing; `field:/regex/` queries are now only recognized for real filter fields.
- Fixed expanding a thread in the index not highlighting search matches in the newly loaded replies.
- Stopped the index search field from saving every keystroke to the browser's autocomplete history.
- Fixed inlined quotes (clicking a quote link) rendering under the post's floated image instead of beside it; the inline box now establishes a block formatting context (`display: flow-root`).
- Fixed Quick Reply personas not applying; `always` persona defaults (name/options/subject) again pre-fill the Quick Reply fields while the browser-autofill hardening stays in place.
- Improved Quick Reply comment preview performance (notably on Firefox): removed a duplicate per-keystroke render path and stopped the expensive width measurement from running on every mouse move while dragging the QR or the floating preview, so typing and toggling the preview are no longer laggy.
- Added an "Allow Browser Autofill" Quick Reply setting (off by default) that lets the browser and password managers autofill/suggest the Name, Options, and Subject fields for users who prefer it.
- Reworked QR Drafts to save drafts per-thread instead of per-board, so reopening a thread restores that thread's own draft; the setting was renamed from "Remember QR State" to "QR Drafts" (existing value carried over) and the ~100 MB attachment cap is now per-thread.
- Added a drafts discard bin: when a thread 404s/archives, or you discard manually, the unsent draft is moved to a recoverable bin instead of being lost, with a toast offering a one-click "Keep it" to pin it past the 24-hour auto-purge.
- Renamed the QR "remove file first" option to "Dump List Remove File First" (value migrated from the old setting keys).
- Added per-context "Comment Preview Thread Behavior" and "Comment Preview Catalog/Index Behavior" settings
- Added a "Toggle comment preview" keybind (default Alt+V).
- Added a "Highlight brackets" toggle (off by default) to the Custom CSS editor that highlights the matching bracket
- Shortened and clarified the wording of various settings descriptions.

### 1.1.1 (2026-06-09)

- Added a "Highlight neXT" settings toggle that marks settings added or changed compared to upstream 4chan-X.
- Hardened Quick Reply Name, Options, and Subject fields against browser autofill/autocomplete and stopped restoring saved values into those fields.
- Removed the Quick Reply media metadata stripping settings.
- Changed the Quick Reply comment preview visual style to match an actual thread post, with docked, QR-attached, and floating view modes.
- Added Quick Reply comment preview settings for default mode, attach location, inline behavior, remembering floating position, and showing the QR titlebar toggle.
- Added Quick Reply docking alignment, QR/window resize handling, Settings overlay stacking, and QR reopen behavior for remembered floating positions.
- Moved the Quick Reply saved-draft trash button next to the close button when the thread selector is hidden.
- Fixed console spam from JSON.parse on non-2xx CrossOrigin responses.
- Added CSS Custom Highlight API search highlighting for thread index and settings search.
- Added IDE-style editing to the Custom CSS editor: auto-closing brackets/quotes, skip-over and empty-pair deletion, seletcion wrapping, Tab/Shift+Tab indent and dedent, and brace-aware auto-indent on Enter.
- Added an "Auto-close Tags" option that closes supported board tags (`[code]`, `[spoiler]`, `[math]`/`[eqn]`, `[sjis]`, etc.) in the Quick Reply comment box, inserting the matching closing tag.

### 1.1.0 (2026-06-08)

- Completed the TypeScript migration using decaffeinate, custom codemods, `@rollup/plugin-typescript`, and custom Rollup transformers.
- Added back legacy 4chan XT settings.
- Fixed Shift+Space triggering captcha
- Post on captcha completion now works with new captcha
- Added the ability to edit captcha answers in stacked captcha.
- Changed settings descriptions to always show, with a toggle for tooltip descriptions.
- Tweaked the Styling settings page layout.
- Fixed Quick Reply comment preview quote text coloring.
- Fixed Quick Reply comment preview links, cross-board quote links, programmatic quote insertion refreshes, and `[math]` / `[eqn]` preview rendering.
- Added `QR Drafts`, a per-thread Quick Reply draft system that restores queued posts and attachments after refreshes, closes, and crashes.
- Added an option to hide the native board-index post form by default; the existing Original Form toggle can still show it.
- Fixed the `/pol/` Quick Reply flag selector to use the existing board flag CSS instead of duplicating sprite offsets.
- Added a Settings Window navigation layout option for switching between the vertical sidebar and horizontal titlebar navigation.
- Added a styling hooks reference (`docs/styling-hooks.md`) listing the highlight classes and CSS variables for custom CSS/userstyles.
- Added a local styling guide (`docs/styling-guide.md`) and pointed Styling settings / README links at it.
- Added a local user guide (`docs/user-guide.md`) and linked it from README and the Settings footer.
- Made the colored left edge the default highlight style; the per-row "Edge only" / "Border only" checkboxes are now a single "Highlight background" opt-in. Existing setups are migrated so filled highlights are preserved.
- Turning on "Highlight background" now hides the edge (the two are mutually exclusive), so lowering opacity no longer shows the edge bleeding through the fill.
- Simple Filters now highlight with a color swatch and/or a custom CSS class (applied together) instead of a plain class text field; an "apply color" toggle falls back to the theme default. The `highlight:` filter option now accepts a comma-separated list of classes.
- Set a minimum size on the Settings window so the Simple Filters table no longer breaks when the window is shrunk.
- Shortened the Quick Reply titlebar label to "QR" and tightened titlebar icon spacing.

### 1.0.8 (2026-06-05)

- Added a setting to show or hide the Quick Reply preview button.
- Added gallery grid layout support with updated thumbnail placement.
- Added border highlighting for catalog threads.
- Added the ability to re-enable disabled style settings while StyleChan is active.
- Changed "Download all media" to always bundle downloads as a ZIP archive.
- Fixed scrollbar marker single mode so the scrollbar no longer pushes the header out of alignment.
- Fixed edge highlighting and auto text for edge highlighting.
- Fixed attached Thread Watcher dragging so dragging either the Quick Reply or Thread Watcher title bar moves both together; detach now only happens from the attach button.

### 1.0.7 (2026-06-05)

- Added an attach/detach control for docking the Thread Watcher to the Quick Reply.
- Added a preview toggle icon to the Quick Reply header.
- Grouped and cleaned up Thread Watcher settings in the settings dropdown.
- Fixed update metadata so userscript managers can find the download and update URLs.
- Fixed QR captcha wait messages so embedded sign-in links render correctly and long messages wrap inside the captcha box.
- Fixed a LibreWolf/Violentmonkey sync error when storage change events provide empty board data, which could also disrupt settings updates such as Custom CSS.
- Small Quick Reply, Thread Watcher, and settings fixes.

### 1.0.6 (2026-06-03)

- Added IDE-style "over scrollbar" marker mode with header menu toggle.
- Added YouTube → yewtu.be link rewriting.
- Reorganized thread updater sound settings; volume is now a slider.
- Fixed thread updater sound race condition and multi-tab beeping.
- Settings dialog opens to General by default; descriptions are hover tooltips.
- Removed unused legacy settings and renamed "Filtering" to "Filters".
- Styling page color cache and build tooling update.

### 1.0.5 (2026-06-02)

- Fixed captcha behavior.
- Fixed captcha text colors.
- Fixed/added settings for highlight colors.
- Added sorting to Thread Watcher.
- Fixed flag dropdown colors.
- Added dynamic font colors.
- Settings cleanup

### 1.0.4 (2026-06-01)

- Added scrollbar hover thumbnail preview.
- Added comment previewing.
- Fixed highlight colors previewer.
- Added more options for thread updater sound.
- Added built-in site theme styles.
- Added StyleChan compatibility.

### 1.0.3 (2026-05-31)

- Fixed QR dump list.
- Fixed QR action button behavior.
- Fixed Tegaki buttons.

### 1.0.2 (2026-05-31)

- Bug fixes.
- Added "Download all media" support.
- Added new QR settings for thumbnails and layout.
- Added discernible classes on roots for targeted styling.

### 1.0.1 (2026-05-30)

- Fixed captcha bug.
- Rebuilt and repackaged release assets.

### 1.0.0 (2026-05-29)

- Fork renamed from 4chan XT to 4chan-neXT.
- Versioning restarted for this fork line at `1.0.0`.
- Project docs updated for the new name and release baseline.
- Migration requires exporting settings from 4chan X and importing them in 4chan-neXT due to the namespace change.

### 2.24.2 (2025-12-23 🎅🏻)

I'm officially stopping XT since I don't use 4chan anymore. This update removes the update URL, and merges the last two
bug fix pull requests that were open.

- Fix file redirect for palanq.win [#205](https://github.com/TuxedoTako/4chan-xt/pull/205)
- Fix new 4chan captcha submission when "Verification not required" [#209](https://github.com/TuxedoTako/4chan-xt/pull/209)

### 2.24.1 (2025-05-17)

- Update pastebin embedding [#183](https://github.com/TuxedoTako/4chan-xt/pull/183)
- Added a fallback color for the (you) markers on the scrollbar for alt chans.

### 2.24.0 (2025-04-06)

- Mark your posts and replies on the scrollbar. [#162](https://github.com/TuxedoTako/4chan-xt/issues/162)
  - This can be turned off with the "Scroll Markers" setting.
  - This wasn't tested on a platform with auto-hiding scroll bars.
- Fixed reply highlight in the Burichan style.
- Changed reply highlight in the Futaba style to a visible color.
- Restored --xt-fxt-bg.

### 2.23.1 (2025-03-01)

- Do not run on cloudflare pages.
  [#158 \(comment\)](https://github.com/TuxedoTako/4chan-xt/issues/158#issuecomment-2691769200)
- Added the "Avoid OffscreenCanvas" setting, which enables a workaround for
  [#132](https://github.com/TuxedoTako/4chan-xt/issues/132).

### 2.23.0 (2025-02-22)

- Slight tweaks to positioning of floating embedding icons. [#154](https://github.com/TuxedoTako/4chan-xt/issues/154),
  [67](https://github.com/TuxedoTako/4chan-xt/issues/67)
- Updated archive list.
- Fixed bug where adding an image on the quick reply would apply the image on the post selected when downloading the
  images finishes, instead of the post where the download was started.
  [#156](https://github.com/TuxedoTako/4chan-xt/issues/156)
- Fixed ghost threads created when going from the catalog view to the index view and then unhiding a thread.
  [#142](https://github.com/TuxedoTako/4chan-xt/issues/142)

### 2.22.1 (2025-01-27)

- Fix submit keybind. [#153](https://github.com/TuxedoTako/4chan-xt/issues/153)

### 2.22.0 (2025-01-26)

- Convert a few more things into icons. [#150](https://github.com/TuxedoTako/4chan-xt/issues/150)
- Implement FxTwitter improvements based on
  [saxamaphone69's comment](https://github.com/TuxedoTako/4chan-xt/issues/60#issuecomment-2600724308).
  - Replies now load, so the setting for the number of replies to load isn't useless anymore.
  - Community notes are shown.
- Added button in the keybind settings to reset them to the defaults.
  [#151](https://github.com/TuxedoTako/4chan-xt/issues/151)
- Allow multiple actions for one keybind.
  [Requested on Greasy Fork](https://greasyfork.org/nl/scripts/489508-4chan-xt/discussions/274093)

### 2.21.2 (2025-01-15)

- Fix notification padding. [#146](https://github.com/TuxedoTako/4chan-xt/issues/146),
  [#147](https://github.com/TuxedoTako/4chan-xt/pull/147)
- Fix shortcuts getting squished in the non-4chan-XT catalog. [#148](https://github.com/TuxedoTako/4chan-xt/issues/148),
  [#149](https://github.com/TuxedoTako/4chan-xt/pull/149)
- Fix not being able to clear keybinds with backspace.
  [Greasy Fork comment](https://greasyfork.org/en/scripts/489508-4chan-xt/discussions/274072)

### 2.21.1 (2025-01-12)

- Reverted change from the `icon` to `xt-icon` CSS class to fix the interaction the icons have with other user scripts
  like StyleChan.

### 2.21.0 (2025-01-11)

- Convert various Unicode characters to SVG icons. [#141](https://github.com/TuxedoTako/4chan-xt/pull/141)
  by [@saxamaphone69](https://github.com/saxamaphone69)

### 2.20.0 (2025-01-04)

- Made soundpost detection case-insensitive. [#135](https://github.com/TuxedoTako/4chan-xt/pull/135)
- Removed `keyboard-focus` related code. [#137](https://github.com/TuxedoTako/4chan-xt/pull/137)
- Made the "MD5 filtered." notification auto hide after 10 seconds.
  [#133](https://github.com/TuxedoTako/4chan-xt/issues/133)
- Changed the init script to allow for a reflow between the loading of the custom style among others, and parsing the
  thread. This should lessen the flash on page load.
- Added a new option in the date format for a month number without zero padding: `%n`.

### 2.19.0 (2024-12-22)

- Removed the css for the header for widths above 1300px, because it was preventing long custom navigation lists from
  wrapping. [#120](https://github.com/TuxedoTako/4chan-xt/issues/120) I don't know what the purpose was of the different
  style, the commit where that was added isn't really descriptive: c396db49b9d8fe1becad2fd9c8b29e88ead7b587? So let me
  know if I broke something.
- Limit subject input to 100 characters. [#128](https://github.com/TuxedoTako/4chan-xt/issues/128)
- Added ws and nsw classes for work safe and not work safe boards.
  [#129](https://github.com/TuxedoTako/4chan-xt/issues/129)
- Using shift click to hide a post no longer selects half the page.
  [#131](https://github.com/TuxedoTako/4chan-xt/issues/131)
- The file select dialog for the settings import will only show json files.
- Upstream came back, so I had to port those new features.
  - Fix for unwanted sorting of catalog under certain settings. [ccd0#3212](https://github.com/ccd0/4chan-x/issues/3212),
    7dfba22042d01fde1e762af68e92109d80d0164d
  - Turn JS Whitelist functionality off by default. 419e90c38eddc65a5a32e4a17a8211b3157ae61e
    - Better way of turning off JS Whitelist. 7df2750fadffe0b5cc441b21034563c95c8500bd
    - Update documentation. 62e4ccf1e869ab4757fa2b9107d1a52b1890a1fc
  - Fallback when XPCNativeWrapper is unavailable [ccd0#3430](https://github.com/ccd0/4chan-x/pull/3430)
  - Add ability to clear whole thread watcher [ccd0#2926](https://github.com/ccd0/4chan-x/pull/2926)

### 2.18.0 (2024-11-20)

- The quick reply now supports mp4. [#124](https://github.com/TuxedoTako/4chan-xt/pull/124)
- Updated the build to rollup 4, which removed the `$1` that was added for some variables, so the diff with the previous
  version is bigger than necessary. Now there are no more `npm audit` vulnerabilities.

### 2.17.0 (2024-11-10)

- Tweak stub-icon CSS to undo increased padding. [#117](https://github.com/TuxedoTako/4chan-xt/pull/117)
- Update x.com embed regex to include FxTwitter, VxTwitter, and nitter links.
  [#123](https://github.com/TuxedoTako/4chan-xt/pull/123)
- Thread Watcher: Prune Read Dead Threads and Open Unread Dead Threads.
  [#122](https://github.com/TuxedoTako/4chan-xt/issues/122)

### 2.16.0 (2024-10-26)

- Split post functionality in the quick reply, thanks to [@paradox460](https://github.com/paradox460).
  [#116](https://github.com/TuxedoTako/4chan-xt/pull/116)

### 2.15.4 (2024-10-19)

- Do not run on the home page, to fix the cloudflare error. [#113](https://github.com/TuxedoTako/4chan-xt/pull/113)
- Fixed crash on sauce urls using `%hMD5`. [#115](https://github.com/TuxedoTako/4chan-xt/issues/115)

### 2.15.3 (2024-10-12)

- Fixed parsing of filter entries where options are used before the regex.
  [#112](https://github.com/TuxedoTako/4chan-xt/issues/112)

### 2.15.2 (2024-10-11)

- Added discernible classes and names to stubs. [#111](https://github.com/TuxedoTako/4chan-xt/pull/111)
- Removed alt-chans that no longer exist from the `@include` list.

### 2.15.1 (2024-10-09)

- Fixed filter for poster ID not hiding new posts of that poster.
- [#108 \(comment\)](https://github.com/TuxedoTako/4chan-xt/issues/108#issuecomment-2398058231)
  - Put filter reasons in spans for easier customization with user styles.
  - Fixed thread stubs in the index not showing the reason.
  - Added subject to thread stubs. [ccd0#3371](https://github.com/ccd0/4chan-x/pull/3371)

### 2.15.0 (2024-10-07)

- Filter updates
  - Stubs will now show the reason a post was hidden. You can set a custom reason per filter.
    [#108](https://github.com/TuxedoTako/4chan-xt/issues/108), [ccd0#126](https://github.com/ccd0/4chan-x/issues/126)
  - You can hide all posts of a poster ID that hit a filter. [#94](https://github.com/TuxedoTako/4chan-xt/issues/94)
  - Filters can now hide posts recursively, like manually hidden posts.
  - You can now apply a hide and highlight on the same filter. The highlight class will apply to the stub.
- You can now export the settings without exporting your history.
  [#69](https://github.com/TuxedoTako/4chan-xt/issues/69)

### 2.14.1 (2024-09-29)

- Notification sound fixes:
  - Fixed wrong default value for the volume.
  - The volume is now corrected when set to the audio in case a wrong value is given.
  - Preview in the settings now works on pages that aren't a thread, like the catalog.

### 2.14.0 (2024-09-28)

- Added `anonymous: true` to cross-origin gmOptions to fix failing requests when first-party isolation is enabled on
  Firefox. [#105](https://github.com/TuxedoTako/4chan-xt/issues/105)
- Allow setting a custom thread update sound and volume in the advanced settings.
  [#103](https://github.com/TuxedoTako/4chan-xt/issues/103)
- Cleaned up code related importing settings from older versions, in this case from versions before 1.14.15 (released at
  the end of 2019), and the loadLetter fork. If you want to import setting from there, use an older version as an
  intermediate.

### 2.13.3 (2024-09-07)

- Fixed thread expansion in the index again.
  [#97 \(comment\)](https://github.com/TuxedoTako/4chan-xt/issues/97#issuecomment-2322505527)
- Fixed keybinds not working the first time. [#101](https://github.com/TuxedoTako/4chan-xt/issues/101)

### 2.13.2 (2024-08-30)

- Fixed sound posts on images and gifs not looping. [#89](https://github.com/TuxedoTako/4chan-xt/issues/89)
- Fixed thread expansion in the index. [#97](https://github.com/TuxedoTako/4chan-xt/issues/97)
- Fixed dead posts restored from arch.b4k.co having wrong image URLs.
  [#99](https://github.com/TuxedoTako/4chan-xt/issues/99)

### 2.13.1 (2024-08-24)

- Restored the button to remove an entry from the dump list and the spoiler checkbox on the thumbnail.
  [#90](https://github.com/TuxedoTako/4chan-xt/issues/90)
- Fixed Tegaki integration in the quick reply. [#93](https://github.com/TuxedoTako/4chan-xt/issues/93)

### 2.13.0 (2024-08-16)

- Future proofing: a manifest V3 version is now available. [#83](https://github.com/TuxedoTako/4chan-xt/issues/83)
  - This version only works on chromium.
  - The V2 version is still the default: to use the V3 version, go to the crx directory, rename or delete
    `manifest.json`, and then rename `manifestV3.json` to `manifest.json`.
- Fixed "Auto-load captcha". [#42](https://github.com/TuxedoTako/4chan-xt/issues/42)
- Fixed double controls when expanding a video the second time. [#87](https://github.com/TuxedoTako/4chan-xt/issues/87)

### 2.12.0 (2024-08-04)

- Ignore "Randomize Filename" if it's a soundpost. [#78](https://github.com/TuxedoTako/4chan-xt/pull/78)
- Allow custom header positioning. [#84](https://github.com/TuxedoTako/4chan-xt/pull/84)
- Fixed duplicated thread stats in the index.
  [#71 \(comment)](https://github.com/TuxedoTako/4chan-xt/issues/71#issuecomment-2242285191)
- Added handling for b4k image redirects. [#77](https://github.com/TuxedoTako/4chan-xt/issues/77)
- Updated archives list, removing TokyoChronos.
- Added `from-archive` CSS class for posts restored from archives, and `from-archive-link` for quote links linking to
  them. For use in custom styles. [#74](https://github.com/TuxedoTako/4chan-xt/issues/74)

### 2.11.1 (2024-07-21)

- From [#76](https://github.com/TuxedoTako/4chan-xt/issues/76):
  - Fixed errors on /f/. The captcha should load again.
  - Fixed video thumbnails not being generated in the quick reply.
  - Video preview now auto plays.
- Hovering over an OP in the index now also shows the number of replies and images in the thread.
  [#71 \(comment)](https://github.com/TuxedoTako/4chan-xt/issues/71#issuecomment-2241358550)

### 2.11.0 (2024-07-20)

- Automatic conversion of invalid image files in the quick reply.
  - When encountering an invalid image format, like webp, it will convert to png, depending on browser support.
  - When the resolution of an image is too large, it will be shrunk.
  - When an image file is too big, it will be converted to jpg with increasingly lower quality until it fits.
    [#72](https://github.com/TuxedoTako/4chan-xt/issues/72)
    - There is a button to convert to jpg manually in the quick reply.
  - A warning will be shown is an image was changed automatically.
  - There is a new preview button on the quick reply modal to check the result before posting.
  - This uses build-in functionality of the browser, so only image formats that the browser supports can be converted,
    and no videos can be converted.
- File thumbnails are now always opened when a file is added in the quick reply.
  [#75](https://github.com/TuxedoTako/4chan-xt/issues/75)
- Post filtering and highlighting aren't mutually exclusive anymore. Stubs are affected by the highlight class.
  [4chan-x#3359](https://github.com/ccd0/4chan-x/issues/3359)

### 2.10.4 (2024-06-29)

- Handle the case of a Youtube URL formatted using /watch/ without any ?v= parameter.
  [#73](https://github.com/TuxedoTako/4chan-xt/pull/73)

### 2.10.3 (2024-06-20)

- Fixed reply and like count being switched in fxTwitter embeds.
  [#60 \(comment\)](https://github.com/TuxedoTako/4chan-xt/issues/60#issuecomment-2180536991)

### 2.10.2 (2024-06-15)

- Fixed wrong link on dead links to other threads. [#70](https://github.com/TuxedoTako/4chan-xt/issues/70)
- Fixed quoted OPs not showing reply and image count. [#71](https://github.com/TuxedoTako/4chan-xt/issues/71) Might be a
  new feature, since it seems it was never supported, but I'm counting it as a bug fix because native 4chan has it.

### 2.10.1 (2024-06-01)

- Address wobbly spin animation. [#65](https://github.com/TuxedoTako/4chan-xt/pull/65)
- Remove dead link to Mayhem archive documentation. [#66](https://github.com/TuxedoTako/4chan-xt/pull/66)
- Switch menu-button to FA icon. [#68](https://github.com/TuxedoTako/4chan-xt/pull/68)
- Fix quick reply dialog remembering styles outside it's position after dragging.
  [#62](https://github.com/TuxedoTako/4chan-xt/issues/62)
- Fix errors when hovering over a dead link to a post that would be filtered in the archive.

### 2.10.0 (2024-05-20)

- Improve FxTwitter embeds. [#60](https://github.com/TuxedoTako/4chan-xt/issues/60)
  - Improve style.
  - Link @names and #hashtags.
  - Move some settings to the advanced setting: you can now choose which language to translate into instead of English
    or nothing.
- Remember QR size option is no longer Firefox only. [#61](https://github.com/TuxedoTako/4chan-xt/pull/61)
- CSS custom properties, also known as CSS variables, used by 4chan XT are now documented in
  [src/css/README.md](./src/css/README.md).
- Now that 4chan redirects to https, http support is dropped.
  [#61 \(comment\)](https://github.com/TuxedoTako/4chan-xt/pull/61#issuecomment-2119154714)
- Also dropped 4channel.org in the list of supported sites.

### 2.9.0 (2024-05-12)

- FxTwitter embeds. Has some extra functionality in the settings. Twitframe is also still available in the settings.
  [#57](https://github.com/TuxedoTako/4chan-xt/pull/57)
- Fixed youtube shorts embeds. [#58](https://github.com/TuxedoTako/4chan-xt/pull/58)
- Fixed the extension version not displaying the error message in case fetching the thread from an external archive
  failed. [#8 \(comment\)](https://github.com/TuxedoTako/4chan-xt/issues/8#issuecomment-2105740679)
- Button to watch threads now uses an svg icon instead of a background image, and is now a button instead of an anchor.
  This should only be important if you use custom css to style it.

### 2.8.2 (2024-05-03)

- PostHiding now waits for the board config, so the option to hide by poster ID should always appear on boards with
  those. [#41 (comment)](https://github.com/TuxedoTako/4chan-xt/issues/41#issuecomment-2087805190)
- Restoring deleted posts from archives when reply threading is active no longer recalculates the threads. Turning reply
  threading off and on again still works. [#55](https://github.com/TuxedoTako/4chan-xt/issues/55)

### 2.8.1 (2024-04-23)

- Fixed quick reply modal putting icon buttons in the wrong place in the catalog.
  [#54](https://github.com/TuxedoTako/4chan-xt/issues/54)
- Removed 'Work around CORB Bug', which was fixed in chrome 85, while this script is 90 and up.
  - Because this meant a file had a dependency less, which in combination with the circular dependencies, caused some
    files to be in a different order in the output, and caused some common variables to not have `$1` appended. So sorry
    for the giant diff.
- Code specific for the userscript isn't in the chrome extension anymore and vice versa.

### 2.8.0 (2024-04-18)

- Fixed post hiding on poster ID not applying to new posts.
  [#41 (comment)](https://github.com/TuxedoTako/4chan-xt/issues/41#issuecomment-2057981978)
- Fixed semicolon in Yotsuba B CSS [#48](https://github.com/TuxedoTako/4chan-xt/pull/48)
- Capitalized "Watcher" in the header for consistency. [#49](https://github.com/TuxedoTako/4chan-xt/pull/49)
- To address the restore from archive issues [#51](https://github.com/TuxedoTako/4chan-xt/issues/51):
  - Added an error message when fetching fails instead of failing silently.
  - Added option to select archive to fetch from.
- Counting poster IDs is now used as a fallback for the missing IP count.
  [#52](https://github.com/TuxedoTako/4chan-xt/issues/52)
- Trying to fetch the captcha in /biz/ without verified email verification now shows the error to the user instead of
  failing silently. [#53](https://github.com/TuxedoTako/4chan-xt/issues/53)

### 2.7.1 (2024-04-12)

- Right-align shortcut icons in header when header links are centered.
  [#45](https://github.com/TuxedoTako/4chan-xt/pull/45)
- OneeChan compatibility fixes:
  - Do not apply highlights of your posts and replies when OneeChan is detected since the CSS specificity from XT was
    higher. [#43](https://github.com/TuxedoTako/4chan-xt/issues/43)
  - Switched from `overflow: clip;` to `overflow: auto;` on posts.
    [#44](https://github.com/TuxedoTako/4chan-xt/issues/44)
- Fixed Expand/Contract All Images icon in the header. [#47](https://github.com/TuxedoTako/4chan-xt/issues/47)

### 2.7.0 (2024-04-06)

- Re-added font-awesome for the header icons. This time I'm only importing the icons needed instead of the whole icon
  font. [#38](https://github.com/TuxedoTako/4chan-xt/issues/38)
- Added button to un-randomize the filename in the quick reply. [#40](https://github.com/TuxedoTako/4chan-xt/issues/40)
  - Moved the icon buttons and submit to a new row to give the file input some space.
- Added option to hide posts by poster ID. [#41](https://github.com/TuxedoTako/4chan-xt/issues/41)
- Made the audio the source of truth for video sound posts. Should fix
  [#36](https://github.com/TuxedoTako/4chan-xt/issues/36), but I didn't find a video to longer audio to test on.

### v2.6.0 (2024-03-30)

- Added an option to Update stats more often and add purge position when a thread is close to getting purged, for anons
  who manage general threads. [#39](https://github.com/TuxedoTako/4chan-xt/issues/39)

### v2.5.2 (2024-03-06)

- Fixed thread watcher icon not changing colors when somebody replies to your post in the tomorrow theme.
  [#35](https://github.com/TuxedoTako/4chan-xt/issues/35)
- Fixed header color in the futaba theme.

### v2.5.1 (2024-03-03)

- Fixed missing semicolon in yotsuba.css. Thanks to
  [@saxamaphone69's review](https://github.com/TuxedoTako/4chan-xt/commit/d795e93e045f5192b51f5680b7e65cd089e99625#commitcomment-139046323).

### v2.5.0 (2024-02-25)

- Quick MD5 filter on shift + click on a thumbnail or expanded file.
  [#32](https://github.com/TuxedoTako/4chan-xt/issues/32)
  - Can be turned off in the settings.
- Moved different themes to CSS variables.
  - This shouldn't make a difference for the end user, but I have accidentally broking things before.
- Added `color-scheme: dark;` for tomorrow and spooky themes for dark scroll bars, inputs and buttons.

### v2.4.6 (2024-02-08)

- Fixed inserted posts from external archives missing the hide button before it.

### v2.4.5 (2024-02-04)

- Fixed hovering over a link to a hidden thread throwing an error.
  [#30](https://github.com/TuxedoTako/4chan-xt/issues/30)
- Fixed example of the type option on general filters. [#29](https://github.com/TuxedoTako/4chan-xt/issues/29)

### v2.4.4 (2024-02-01)

- Fixed icons next to embed links. [#28](https://github.com/TuxedoTako/4chan-xt/issues/28)
- Updated some of those icons, and compressed some others.

### v2.4.3 (2024-01-25)

- Updated CSS to remove older properties. [#25](https://github.com/TuxedoTako/4chan-xt/issues/25)
- Fixed image prefetching icon incorrectly showing it is enabled by default.
  [#26](https://github.com/TuxedoTako/4chan-xt/issues/26)
- Fixed mixing of line endings in the entire output. [#24](https://github.com/TuxedoTako/4chan-xt/issues/24)

### v2.4.2 (2024-01-23)

- Fixed infinite loop when a thread from a tinyboard website is in the thread watcher.
  [#23](https://github.com/TuxedoTako/4chan-xt/issues/23)
- Fixed bug that ocurred on threads on websites without IP counter.
  [#23](https://github.com/TuxedoTako/4chan-xt/issues/23#issuecomment-1905295911)
- Fixed mixing of line endings in the header comments. [#24](https://github.com/TuxedoTako/4chan-xt/issues/24)

### v2.4.1 (2024-01-21)

- Fixed new Relative dates settings' interaction with elements that aren't the date info on posts, like the refresh
  button on the 4chan-XT catalog.

### v2.4.0 (2024-01-21)

- Reworded 'Link Title in the catalog' setting's description. [#21](https://github.com/TuxedoTako/4chan-xt/pull/21)
- Relative times and full time stamps are no longer mutually exclusive. Setting was moved to the Time Formatting section
  of the advanced settings because the other settings because the Main settings only supports boolean settings.
- Build script: added a transformer on the TypeScript output to keep the script from getting bigger when moving files
  from js to ts. If you think this is a waste of time on the build step you can use the `-no-format` flag.

### v2.3.5 (2024-01-09)

- Fixed poster IDs not appearing on new posts. [#20](https://github.com/TuxedoTako/4chan-xt/issues/20)

### v2.3.4 (2023-12-31)

- Fixed previewing posts from external archives inserting posts from other threads into the current thread.
  [#18](https://github.com/TuxedoTako/4chan-xt/issues/18)

### v2.3.3 (2023-12-30)

- Improved interaction between restoring from the archive and reply threading.
  - Known issue: parents from threads get put at the end instead of the correct place when reply threading is on.
- Previewing a deleted post from an external archive by hovering over a link no longer excludes it when restoring the
  thread from the archive. It now gets added direly when you do that.
  - Known issue: when reply threading is on, this moves the reply to the restored post, but doesn't scroll to it.
- Added a "Link Title in the catalog" setting for embeds as a workaround for
  [ccd0/4chan-x#3427](https://github.com/ccd0/4chan-x/issues/3427). Fetching titles in the catalog is off by default.
- Restored span around ➕︎ and ➖︎ icons in the index for user styles. [#17](https://github.com/TuxedoTako/4chan-xt/issues/17).

### v2.3.2 (2023-12-27)

- Fixed the settings import mistaking a 4chan XT config for a [loadletter/4chan-x](https://github.com/loadletter/4chan-x)
  one and failing. [#16](https://github.com/TuxedoTako/4chan-xt/issues/16)

### v2.3.1 (2023-12-26)

- Fixed classes on capcode. [#14](https://github.com/TuxedoTako/4chan-xt/issues/14)
- Fixed default FAQ link in the header. [#15](https://github.com/TuxedoTako/4chan-xt/issues/15)

### v2.3.0 (2023-12-25) (Merry Christmas)

- Added `.fourchan-xt` class. [#11](https://github.com/TuxedoTako/4chan-xt/issues/11)
- Added `window.fourchanXT` with the version number in `version` and a `buildDate` `Date` object.
- Version number is no longer prefixed with "XT ", and will now follow major.minor.bugfix.
- Fixed "Expand All Images" shortcut in the header. [#13](https://github.com/TuxedoTako/4chan-xt/issues/13)
- Ran the chrome extension version, and fixed a problem with the ajax function. How long has that been down? I use the
  user script version myself.

### XT v2.2.6 (2023-12-22)

- Fixed header shortcuts with text instead of icons. [#12](https://github.com/TuxedoTako/4chan-xt/issues/12)

### XT v2.2.5 (2023-12-21)

- Fixed posts scrolling under the header when navigated to by the id.
  [#10](https://github.com/TuxedoTako/4chan-xt/issues/10)
  - Now `scroll-margin-top` is used, which needed `overflow: clip;` instead of `:hidden`, which is why the minimum
    chrome version is bumped to 90.
- Disabled automatic retry when captcha failed. [ccd0/4chan-x\#3134](https://github.com/ccd0/4chan-x/issues/3134),
  [ccd0/4chan-x\#3424](https://github.com/ccd0/4chan-x/issues/3157).
  - I think. I honestly had trouble reproducing this issue.

### XT v2.2.4 (2023-12-19)

- Fixed Index, Archive and Catalog navbar links no longer bold on blue boards:
  [ccd0/4chan-x\#3424](https://github.com/ccd0/4chan-x/issues/3424).

### XT v2.2.3 (2023-11-08)

- Fixed error when "Force Noscript Captcha" is enabled.

### XT v2.2.2 (2023-10-29)

- Fixed trying to get thread JSON from unsupported archives.

### XT v2.2.1 (2023-10-28)

- Fixed thread not scrolling to last read post.
- Set default 'Exempt Archives from Encryption' to false. This setting will _not_ change automatically when updating.
- Enabled automatic updates. If you don't want updates, turn them off in your user script manager.

### XT v2.2.0 (2023-10-27)

- Added ability to restore deleted posts from an external archive. This can be found in the drop down menu at the top
  right. [#8](https://github.com/TuxedoTako/4chan-xt/issues/8)
- Also minify css in the minified build.

### XT v2.1.4 (2023-09-02)

- Fix DataBoard class, should solve [#7](https://github.com/TuxedoTako/4chan-xt/issues/7)
- Fix Settings.upgrade to work with version numbers prepended with XT

### XT v2.1.3 (2023-08-21)

- Embed x.com links.
- Settings no longer close when the mouse ends up outside of the modal when selecting text in an input or textarea.

### XT v2.1.2 (2023-07-22)

- Fix inlining/previewing of archive links like quote links. [#5](https://github.com/TuxedoTako/4chan-xt/issues/5)

### XT v2.1.1 (2023-07-16)

- Time formatting now falls back to browser locale instead of giving an error when the locale is not set.
- Update notification link now links to the changelog on the right branch on github.

### XT v2.1.0 (2023-06-24)

- Limited support for audio posts: they work in threads but not yet in the gallery. Might add if there's demand.
  - Can be disabled in the settings
- Small performance improvements
  - Removed unnecessary `Array.from`s from coffeescript to js migration
  - Time module: cache Intl.DateTimeFormat objects
  - callbackNodesDB: increase nr of callbacks because the setTimeout triggers a reflow, which in some of my tests took
    as long as the actual chunk of callbacks

### XT v2.0.0 (2023-04-30)

This is the first XT release, which means this is after the migration from coffeescript to typescript, but there are
some other changes as well. These changes aren't in the upstream PR.

- Optimized image filters: filters are in a Map with the hash as key, instead of iterating over all image filters
- I removed font awesome to make the script smaller, and used unicode icons instead. This might break some user scripts
  build in 4chan X that rely on them, and I only tested on windows.
- For even smaller user script size, there is a minified version available
- https://github.com/ccd0/4chan-x/pull/3352, fix for https://github.com/ccd0/4chan-x/issues/3349 was ported

## Original 4chan X changelog

For the original changelog, see [original 4chan X CHANGELOG.md](./original%204chan%20X%20CHANGELOG.md).
