# Little Learners: design principles

Children can start exploring as soon as they see something they want to touch.

## Goal order
1. **She understands the concept** (how a house is built, why it's night, why shadows move, fair sharing).
2. **Reading is a bonus woven in.** It must never block the fun or turn the game into homework.

## How a step works
- **Touch drives the concept.** Every step is something she does to the scene that shows the idea: spin the Earth and the town gets dark, move the torch and the shadow moves. Let her touch freely; things react when touched even when it isn't their turn.
- **Reading steers.** Use familiar English words. Each step shows one short sentence (3–6 easy words, large school-style print) saying what to touch: "Spin the Earth." When there is a choice, the sentence names which one, so reading helps her succeed. A wrong touch is never a dead end: it gets a playful reaction and the sentence card flashes.
- **Voice explains *after* the action, not before.** The "why" comes as a reward once she has done the step, in English. The instruction itself is not read aloud at first.
- **Help steps in when she's stuck.** After 2 wrong tries or about 10 seconds idle, the 🔊 button on the card glows and reads the sentence word by word. After 3 wrong tries or about 20 seconds, a 👆 hand points to the answer.
- **Things stay obvious without words.** One thing glows or pulses when it's her turn. Buttons are big. Progress is shown as dots or stars, not text.

## Reference
`design-lab/` is a prototype of the interaction patterns (A: read & find, B: read-OK-do, C: play first). It is not linked from the hub menu. Planned direction: C then A, with the B-style OK card only for longer instructions.

## Audio test criteria
Run before every push that touches a game: `cd tests && npm install && node audio.cjs`. The test browser is muted. Add `ONLY=sun|teddy|shadow|house|seesaw|growth|picnic-games|toy` (or a toolkit game's folder name) to test one game, and `V=1` to print every clip. Then run `node smoke.cjs`: it plays all seventeen games to the end with real taps, checks the help button and hand, and checks the site works offline.

The test plays each game the way an impatient 6-year-old would. It taps the target the moment it appears, touches other things while the voice is explaining, and presses Next as soon as it shows. It logs every voice clip that starts, gets cut short, or falls back to the device's robot voice. Each game must pass all six checks:

1. **Every success / "why" line is spoken.** Examples: "Great job!" stage endings, "Three ways! Now share eight.", the finale line.
2. **Success / "why" lines always play to the end.** Nothing she does, and nothing the game does, cuts them off. Anything said meanwhile waits until they finish. The Next button only appears once the line is done.
3. **The voice never goes silent mid-line.** Everyday feedback, like each new equation as she moves a berry, may be replaced by a *newer* line from her next action, so the voice keeps up with her hand. Tapping something to hear its name never talks over an explanation; the name is shown silently instead.
4. **Recorded voice only.** No robot voice, no missing clips, no page errors.
5. **Instructions are not read aloud** unless she taps the speaker button (see "How a step works").
6. **Sound still works at the end.** The audio engine is still running. On iOS it can also be paused or "interrupted", so every tap tries to wake it.

These checks run in Chrome on a Mac. After a change to how sound works, also play one game through on the iOS 12 iPad.

When you add a game, add an impatient-child run for it to `tests/audio.cjs`, and list its success lines under `must`. A game built on `shared/toy.js` only needs its folder name added to `tests/toy-games.cjs`: the generic driver plays it through the same hint the 👆 hand uses, and every narration line not listed under `optional` in its `text.js` is a `must` line.

## Science games
For the atom, quantum, space and first-life games, keep every line true at a simplified level: say "maybe" and "nobody knows yet" where that is the honest answer, and avoid pictures that plant a wrong idea (electrons as planets, the Big Bang as an explosion into empty space, evolution as a ladder ending in humans, entangled twins sending each other messages).

No science words in anything she sees or hears (no atom, proton, electron, cell, element names, "scientists call it"). Use words a 6-year-old already uses: tiny balls, red balls, tiny dot, tiny blob, balloon gas, pencil stuff. Each game teaches two or three plain ideas, each step is one tap or one simple drag, rounds are short (about 3 to 5 repeats), and nothing needs reading to continue. A parent found the first versions of these five games too difficult for this reason.
