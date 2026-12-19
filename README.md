# Holiday Photobooth

[![CI](https://github.com/jeanpascua/photobooth/actions/workflows/ci.yml/badge.svg)](https://github.com/jeanpascua/photobooth/actions/workflows/ci.yml)

A browser photobooth for holiday parties. Open the present, take your shots, dress up the strip, then download it or share it straight from your phone.

Live: https://jeanpascua.github.io/photobooth/

Photos never leave your device. There is no server, no account and no tracking. The strip is drawn on a canvas in your browser and saved from there.

## Features

- Full-screen camera, like a phone camera app. It asks for a wide 16:9 view, so upright or sideways you see the room around the shot: the part that gets saved is outlined and the rest is dimmed. Only a timer button (3, 5 or 10 s) and Start float on top, so everyone can get in frame before tapping Start.
- On a sideways screen the thumbnails and buttons sit beside the saved box, so nothing covers the photo. Upright phones get a tip to turn sideways, since a tall picture loses its top and bottom to fit 4:3.
- While shooting, only the camera, a big countdown and a "2 of 4" counter show.
- Every session takes 4 photos and makes a classic photobooth strip of 4. Photos are mirrored, the way you see yourself on screen.
- The editor fits the screen with no scrolling: the strip stays in view and four tabs (Theme, Filter, Stickers, Text) show one set of big controls at a time. Sideways and on a laptop the tools sit next to the strip.
- 8 preset themes, one tap each
- Filters: Cozy, Film, Frosty, Cocoa, B&W, Glow
- 24 holiday stickers. Tap to add, drag to move, then make it smaller, bigger or remove it
- A caption that starts as "Merry Christmas" with the year, with today's date under it. The Text tab has a letter counter (up to 32) and a clear button, and tapping the box selects the text so it is quick to replace
- Typing on a phone: the editor shrinks to the space above the keyboard and hides the top buttons, so the strip and the caption box both stay in view. Done or Enter closes the keyboard
- Redo a single shot without retaking the rest
- Download as PNG, or Share on phones that support it (falls back to download)
- Opened from Messenger, Facebook or Instagram, it moves itself to your phone's real browser (see Browser notes)

## Light on purpose

- No framework, no build step, no dependencies. Under 80 KB of HTML, CSS and JS before compression.
- Fonts are self-hosted WOFF2 files, so nothing loads from third parties.
- The frame and filtered photos are cached on an offscreen canvas. Typing a caption or moving a sticker only redraws text and stickers.
- Redraws are batched to one per animation frame.
- The PNG is encoded in the background after you stop editing, so Download and Share respond right away.
- The camera turns off when the tab is hidden or the shoot ends.
- Fewer animations on small screens, none with "reduce motion" turned on.

## Run it locally

ES modules do not load from `file://`, and the camera needs HTTPS or localhost, so serve the folder:

```sh
npm run serve        # same as: python3 -m http.server 8000
```

Then open http://localhost:8000.

## Tests

```sh
npm test             # node --test, needs Node 20 or newer
```

The tests run in plain Node with no packages. Anything that needs the browser (canvas, camera, share sheet) is passed in, so the tests hand in small fakes from `test/helpers/`. CI runs them on Node 20 and 22 for every push and pull request.

## How the code is laid out

```
src/
  app.js              wires the page to everything below (the only file that touches the DOM)
  camera.js           start/stop the webcam, crop a frame to 4:3
  stickers.js         StickerBoard: add, hit test, move, scale, rotate, remove
  share.js            file name, Web Share API, download fallback, in-app browser check and the link out of it
  core/
    color.js          hex parsing, shading
    random.js         seeded random numbers, so a strip looks the same every redraw
    layout.js         strip sizes and photo positions, scatter helper for decorations
  render/
    renderer.js       StripRenderer: frame, photos, caption, stickers, with caching
    patterns.js       background patterns (registry)
    themes.js         preset themes, fonts, sticker list
    filters.js        pixel filters (registry)
    decor.js          snowflakes, stars, baubles, string lights
test/                 one test file per module
fonts/                self-hosted WOFF2 files
```

Some rules the code follows:

- Each module does one job. `core/` and `render/` never touch the page, they get a canvas factory or a 2D context.
- Browser APIs (`mediaDevices`, `navigator`, `document`, `URL`) are passed in as arguments. That is what makes the tests possible without a browser.
- Patterns, filters, presets and layouts are plain registries. Adding one does not mean editing the renderer.

### Add a pattern

Add an entry to `PATTERNS` in `src/render/patterns.js`:

```js
hearts: {
  name: "Hearts",
  draw(c, L, t) {
    // c = 2D context, L = layout (size, photo rects), t = theme colors
  },
},
```

Point a preset in `src/render/themes.js` at it to use it. The renderer tests pick it up by themselves.

### Add a filter

Add an entry to `FILTERS` in `src/render/filters.js` with a `name` and a `px(r, g, b)` function that returns `[r, g, b]`. Optional: `vignette` (0 to 1) and `grain` (noise strength).

### Add a preset theme

Add an entry to `PRESETS` in `src/render/themes.js` with a name, a pattern key, and `bg`, `accent` and `text` colors.

## Browser notes

- Works in current Chrome, Edge, Firefox and Safari, desktop and mobile.
- Checked with Playwright on Chromium, Firefox and WebKit (the Safari engine) at phone, tablet, phone-on-its-side and laptop sizes. A full camera session using each browser's fake webcam passes in Chromium and Firefox.
- The Share button only appears where the browser can share image files (most phones). Desktop Firefox gets Download only.
- On iPhone, Share then "Save Image" puts the strip in your Photos.
- If the camera is blocked, the page tells you how to allow it.
- Turning sideways needs auto-rotate on in the phone's settings.
- Firefox on Android could leave the spot under a closed keyboard blank. The editor gets redrawn once the keyboard goes away.
- Messenger, Facebook and Instagram open links in their own built-in browser. It ignores downloads and stays upright, so turning the phone does nothing and photos come out sideways.
- In those apps the page jumps to your phone's browser on load (an `intent://` link on Android, `x-safari-https://` on iPhone). If the app blocks the jump, a screen shows up after 1.5 s with an "Open in browser" button, a tip to tap ⋯ and pick Open in browser, and "Continue here anyway".
- If you stay in the built-in browser, Download shows the strip full size. Press and hold it to save.
- Tested on a Samsung S25 in Messenger: the jump to the browser and press-and-hold save both work. Not tested on iPhone yet.

## License

MIT
