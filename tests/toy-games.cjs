// Plays any game built on shared/toy.js the way an impatient 6-year-old would, through window.__toy:
// press Next the moment it shows, otherwise do what the hand would show (a tap or a drag, with real touches),
// and poke at the scene while the voice explains or an animation runs.
// Add a new toolkit game's folder name to `games`.
const games = ['atom-builder','electron-peekaboo','magic-twins','star-dust','first-life']
  .filter(g => require('fs').existsSync(require('path').join(__dirname, '..', g, 'game.js')));
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function play(p, game, opts = {}) {
  const timeout = opts.timeout || 240000, stuckAfter = opts.stuckAfter || 45000;
  await p.waitForFunction(() => !!window.__toy);
  await p.tap('#startEn');
  const client = await p.createCDPSession();
  const size = await p.evaluate(() => [innerWidth, innerHeight]);
  const began = Date.now();
  let where = '', since = Date.now();
  for (;;) {
    const s = await p.evaluate(() => ({ done: __toy.done(), next: __toy.nextVisible(), hint: __toy.hint(),
      stage: __toy.stage(), state: __toy.state() }));
    if (s.done) break;
    const key = s.stage + '|' + s.state.prompt + '|' + JSON.stringify(s.state.game);
    if (key !== where) { where = key; since = Date.now(); }
    if (Date.now() - began > timeout || Date.now() - since > stuckAfter) {
      throw new Error(game + ': stuck at stage ' + s.stage + ', prompt "' + s.state.prompt + '", hint ' +
        JSON.stringify(s.hint) + ', state ' + JSON.stringify(s.state));
    }
    if (s.next) { await p.tap('#nextBtn'); await sleep(250); continue; }
    const h = s.hint;
    if (h && h.toX != null) {
      const point = k => [{ x: h.x + (h.toX - h.x) * k, y: h.y + (h.toY - h.y) * k }];
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(0) });
      for (let i = 1; i <= 6; i++) {
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(i / 6) });
        await sleep(30);
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(250);
    } else if (h) {
      await p.touchscreen.tap(h.x, h.y);
      await sleep(250);
    } else {
      // nothing to do yet: an impatient poke somewhere on the scene (this must never cut the voice)
      await p.touchscreen.tap(Math.round(size[0] / 2 + (Math.random() - 0.5) * 300), Math.round(size[1] * 0.45 + (Math.random() - 0.5) * 200));
      await sleep(400);
    }
  }
  // the ending line is spoken before the buttons appear
  await p.waitForSelector('#againBtn', { visible: true, timeout: 30000 });
}
module.exports = { games, play };
