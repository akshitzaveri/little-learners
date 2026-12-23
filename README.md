# Little Learners

Interactive 3D learning games for a 6-year-old. They are built to run on an old iPad (iOS 12 Safari) and use short English prompts and spoken explanations.

| Game | Folder | What it teaches |
|---|---|---|
| 🏗️ Build a House | `house-builder/` | How a building goes up: plan, dig, foundation, columns and beams, brick walls, roof, door and windows, paint |
| 🌍 Sun, Moon & Earth | `sun-moon-earth/` | Day and night (Earth spins), a year (orbit around the Sun), the Moon's monthly trip, and why the Moon changes shape (new moon to full moon) |
| ☀️ Shadow Detective | `shadow-detective/` | Predict a shadow, see how sunlight changes it during the day, and use a shadow to find the Sun |
| 🍓 Teddy Bear Picnic | `teddy-bear-picnic/` | Split seven strawberries in different ways and share eight equally among four bears |
| 🧸 Teddy Seesaw | `teddy-seesaw/` | Count bears and move them along a seesaw to make it balance |
| 🎃 Teddy’s Pumpkin Patch | `pumpkin-patch/` | Grow and measure a vine, carry pollen, finish a pattern and make a picture book |
| 📏 When I Was Small | `when-i-was-small/` | Mark one child’s height over time and explore cell division |
| 🌳 The Family Tree Detective | `family-tree-detective/` | Trace common ancestry, explore generations and follow footprints |
| 🌸 Teddy’s Rangoli | `teddy-rangoli/` | Invent a repeating border, find a copying error and repair it |
| 💧 Teddy’s Water Play | `teddy-water-play/` | Compare scoops of two sizes in one jug |
| 🍓 The Missing Strawberry | `missing-strawberry/` | Find clues, sequence pictures and retell the picnic mystery |
| 🎭 Jisha’s Puppet Show | `puppet-show/` | Cast, move and caption three scenes, then replay the show |
| 🌟 Star Dust | `star-dust/` | Space stretches, gas pulls together and lights a star, stars squash tiny balls into bigger ones (sums up to 6 and 8), star dust gathers into Earth |
| 🌊 First Tiny Life | `first-life/` | Bits stick together in the early sea, tiny blobs double 1-2-4-8, each kind grows best in its own home, and the family tree of living things |
| 🎈 Tiny Builder | `atom-builder/` | Atoms without the words: everything is made of tiny balls, and counting the red balls (1, 2, 6, 8) makes a different thing |
| 📸 Peekaboo Dot | `electron-peekaboo/` | Quantum surprises without the words: a tiny dot pops up somewhere new each peek but likes the middle, and its stripes through two doors vanish when watched |
| ✨ Magic Twins | `magic-twins/` | Entanglement without the words: linked twins always match, nobody knows the colour until a box opens, and a flipped box makes them always different |

## How it's put together
- The whole site is plain static files. Each game lives in its own folder, and `index.html` at the root is the menu.
- `sw.js` caches every game on the iPad, so once loaded the games work offline. **Run `python3 build-sw.py` after any change**, otherwise the iPad keeps the old version.
- `shared/three.min.js` is shared by all games. Games use Three.js r128, the last release that supports WebGL 1 (iOS 12). Write ES2017 JavaScript (no `?.` or `??`), and use touch events rather than pointer events.

## Narration (per game)
- All the words are in `<game>/text.js` (`en`).
- To record them, run `pip install edge-tts`, then `python3 <game>/make-voice.py`. It uses Microsoft's free neural voices and saves the clips in `<game>/voice/`.
- For every other game, run `python3 sun-moon-earth/make-voice.py --game <folder>`. On this Mac, edge-tts lives in a private environment: use `~/.venvs/little-learners/bin/python` instead of `python3`.

## Adding a game
1. Copy the most similar game folder as a starting point. The newest games (`atom-builder/` and the four after it) are full-screen canvas toys built on `shared/toy.js`, which provides the sentence card, 🔊 word-by-word reading, the 👆 hand, explanations that never get cut off, stars and the test hook; `atom-builder/` is the reference. In `sun-moon-earth/`, children can explore first, follow short English prompts and hear an explanation after each action. See [the design principles](DESIGN.md).
2. Add a card for it in the root `index.html`.
3. Run `python3 build-sw.py`, then upload.

## Testing on the Mac
Double-click `start-server.command`, then open the address it prints on the iPad.

## Testing
Run the audio tests before every push: `cd tests && npm install && node audio.cjs && node smoke.cjs`. The criteria are in [DESIGN.md](DESIGN.md#audio-test-criteria).
