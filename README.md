# Holiday Photobooth

A browser photobooth for holiday parties. Unwrap the present, take your shots, then dress up the strip and save it as a PNG.

Everything runs in the browser. Photos are never uploaded anywhere.

## What you can change

- Layout: strip of 4, strip of 3, or a 2 x 2 grid
- Timer: 3, 5 or 10 seconds, mirror on or off
- Themes: Tree lot, First snow, Peppermint, Cabin, Tinsel, Gingerbread, Silent night, Plain
- Or mix your own: pattern (string lights, snowflakes, baubles, stars, candy stripes, plaid, polka dots, plain), background, decoration and text colors
- Photo corners (square, soft, round) and photo edge (none, white, dark, decoration color)
- Photo filters: Cozy, Film, Frosty, Cocoa, B&W, Glow
- Stickers: 24 holiday emoji or type any emoji, then drag, resize, rotate, bring to front, remove
- Caption with 4 fonts, plus a second line (today's date, your own text, or nothing)
- Redo any single shot without retaking the rest

## Run locally

The camera only works over HTTPS or on localhost:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

No build step, no dependencies. Just `index.html`, `style.css` and `app.js`. Fonts load from Google Fonts.
