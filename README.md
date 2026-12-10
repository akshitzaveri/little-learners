# Little Learners

Interactive 3D learning games for a 6-year-old. They are built to run on an old iPad (iOS 12 Safari) and speak English or Gujarati.

| Game | Folder | What it teaches |
|---|---|---|
| 🏗️ Build a House | `house-builder/` | How a building goes up: plan, dig, foundation, columns and beams, brick walls, roof, door and windows, paint |

## How it's put together
- The whole site is plain static files. Each game lives in its own folder, and `index.html` at the root is the menu.
- `sw.js` caches every game on the iPad, so once loaded the games work offline. **Run `python3 build-sw.py` after any change**, otherwise the iPad keeps the old version.
- Games use Three.js r128, the last release that supports WebGL 1 (iOS 12). Write ES2017 JavaScript (no `?.` or `??`), and use touch events rather than pointer events.

## Narration (per game)
- All the words are in `<game>/text.js` (`en` and `gu`).
- To record them, run `pip install edge-tts`, then `python3 <game>/make-voice.py`. It uses Microsoft's free neural voices and saves the clips in `<game>/voice/`.

## Adding a game
1. Copy `house-builder/` as a starting point, or start a new folder.
2. Add a card for it in the root `index.html`.
3. Run `python3 build-sw.py`, then upload.

## Testing on the Mac
Double-click `start-server.command`, then open the address it prints on the iPad.
