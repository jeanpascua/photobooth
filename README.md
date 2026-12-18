# Holiday Photobooth

A browser photobooth that takes a 4-shot photo strip. Pick a holiday frame, drag stickers around, add a caption, then save or share the strip as a PNG.

Everything runs in the browser. Photos are never uploaded anywhere.

## Use it

Open the GitHub Pages link, allow camera access, hit Start. There's a 3 second countdown before each shot.

- Frames: Snow day, Candy stripe, Evergreen, Cranberry, Plaid, Midnight, Plain
- Stickers: tap one to add it, drag to move, then Smaller / Bigger / Rotate / Remove (mouse wheel also resizes)
- Redo 1 to 4 retakes a single shot
- Save the strip downloads a PNG; Share opens the phone share sheet where supported

## Run locally

The camera only works over HTTPS or on localhost:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

No build step, no dependencies. Just `index.html`, `style.css` and `app.js`.
