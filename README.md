# Holiday Photobooth

[![CI](https://github.com/jeanpascua/photobooth/actions/workflows/ci.yml/badge.svg)](https://github.com/jeanpascua/photobooth/actions/workflows/ci.yml)

A browser photobooth for holiday parties. Open the present, take your shots, dress up the strip, then download it or share it straight from your phone.

Live: https://jeanpascua.github.io/photobooth/

Photos never leave your device. There is no server, no account and no tracking. The strip is drawn on a canvas in your browser and saved from there.

## Features

- Layouts: strip of 4, strip of 3, or a 2 x 2 grid
- Timer (3, 5 or 10 s) and mirror toggle
- 8 preset themes, or mix your own pattern, background, decoration and text colors
- Photo corners and photo edge color
- Filters: Cozy, Film, Frosty, Cocoa, B&W, Glow
- 24 holiday stickers or any emoji you type. Drag, resize, rotate, bring to front, remove
- Caption in 4 fonts, with a second line (date, your own text, or nothing)
- Redo a single shot without retaking the rest
- Download as PNG, or Share on phones that support it (falls back to download)

## Light on purpose

- No framework, no build step, no dependencies. Under 60 KB of HTML, CSS and JS before compression.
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
  share.js            file name, Web Share API, download fallback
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

It shows up in the Pattern menu by itself, and the renderer tests pick it up too.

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

## License

MIT
