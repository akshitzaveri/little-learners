/* Peekaboo Dot: she "peeks" with a camera and a tiny dot pops up somewhere new every time. Lots of peeks pile
 * up into a fuzzy ball around the middle. Then she throws berries and tiny dots at two doors, and wakes an eye.
 * Built on shared/toy.js (read its header first). All words are in text.js.
 *
 * WORDS: this game is for a six-year-old who has never heard a science word. Nothing she sees or hears names
 * the science; the thing is always "the tiny dot". (The code still calls it an electron.) Every step is a tap.
 *
 * Science notes (keep these true when changing anything):
 *   - Every peek looks at a FRESH atom (the middle ball is swapped with a shimmer). The dots are many peeks, not a track.
 *   - The dot is never drawn before it is found, and never drawn going round. Positions are the hydrogen ground
 *     state seen from one side, so the picture really is thickest in the middle.
 *   - Two doors: the screen is always on. Unwatched dots go like a wave through both doors and land one dot
 *     at a time in cos^2 stripes. With the eye open at the doors each one is seen at ONE door, and the dots make
 *     one smooth wide mound (two overlapping humps), not two neat piles. Berries make two neat piles.
 *
 * Two coordinate layers sit on top of the toolkit's logical space:
 *   scene = the iPad layout, shrunk by F.k to fit between the top bar and the card on small screens;
 *   beam  = the two-doors toy, x along the flight and y across it. Upright it is turned so the launcher is at
 *           the bottom; stamp() draws things that must stay the right way up.
 */
(function () {
  'use strict';

  var T = window.GAME_TEXT.en, UI = T.ui, SAY = T.narration, PROMPTS = T.stages;
  var toy = window.createToy({ title: UI.title, emoji: '📸', stars: 4, sky: drawSky, portrait: true });

  var CYAN = '#35dcff', RED = '#ef4a3c', INK = '#273952';
  // the middle picture: BOHR sets the size, RF is the edge of the picture
  var BOHR = 75, RF = 265, PAD = 20, ASIZE = (RF + PAD) * 2;
  var PEEKS = 5, CLOUD_GOAL = 160, ATOM_CAP = 420;
  // the doors, in beam coordinates
  var GUN = 178, WALL = 432, DOOR = 66, GAP = 18, PX = 700, PW = 190, HALF = 265;
  var LAMBDA = 104, ENV = 135, HUMP = 115, HUMP_AT = 30;
  var SHOTS = 240, BERRIES = 5, DOOR_CAP = 480;
  var BURST = 80;                    // one tap in a "lots" step makes this many, one after another

  // ---------- state ----------
  var F = { k: 1, top: 66 };         // scene -> logical
  var A = {}, B = {};                // layouts, filled in by layout()
  var playing = false, now = 0;
  var mode = 'atom';                 // 'atom' | 'doors'
  var free = false, stage = 0, sub = '', stageDone = false, fade = 1;
  var queue = 0, queueT = 0;
  var teddy = { hop: 0, wig: 0, bang: 0 };
  var btn = { tab: 0, broom: 0, sw: 0 };

  // the camera toy
  var aLayer = makeLayer('adots', ASIZE, ASIZE, paintAtomDot);
  var count = 0;
  var cam = { bounce: 0, nope: 0, flash: 0 }, flash = 0, lastFlash = -9, swap = 0, protonPop = 0;
  var ping = { x: 0, y: 0, k: 0 };   // a ring round the newest dot
  var marks = [], specks = [];

  // the doors toy
  var dLayer = makeLayer('ddots', PW, HALF * 2, paintDoorDot);
  var kind = 'berry', watching = false, eyeK = 0, eyeOpen = 0, eyeB = 0, look = 0;
  var gen = 0, dirty = false, cur = 0, fired = 0, landed = 0, berryDoor = 1;
  var flights = [], doorFlash = [0, 0], gun = { bounce: 0, nope: 0 }, sweep = 0;

  (function () {
    var i;
    for (i = 0; i < 46; i++) specks.push({ x: Math.random(), y: Math.random(), s: 1 + Math.random() * 2, a: Math.random() * 6 });
    for (i = 0; i < 6; i++) marks.push({ x: 0, y: 0, ph: i * 1.05, cyc: -1 });
  }());

  function layout() {
    var S = toy.safe(), bot = Math.min(S.y + S.h, toy.H - 128);
    F.top = S.y;
    F.k = Math.max(0.4, Math.min(1, (bot - S.y) / (toy.H - 128 - 66)));
    if (toy.portrait) {
      A = { cx: 384, cy: 372, cam: { x: 520, y: 774, r: 92 },
        teddy: { x: 250, y: 836 }, tab: { x: 64, y: 124 }, broom: { x: 148, y: 124 } };
      B = { rot: true, k: 0.8, ox: 384, oy: 890 };
    } else {
      A = { cx: 370, cy: 352, cam: { x: 846, y: 360, r: 104 },
        teddy: { x: 62, y: 566 }, tab: { x: 64, y: 124 }, broom: { x: 148, y: 124 } };
      B = { rot: false, k: 1, ox: 0, oy: 352 };
    }
  }
  toy.onResize(layout);

  // ---------- coordinates ----------
  function toScene(x, y) { return { x: toy.W / 2 + (x - toy.W / 2) / F.k, y: 66 + (y - F.top) / F.k }; }
  function toLogical(p) { return { x: toy.W / 2 + (p.x - toy.W / 2) * F.k, y: F.top + (p.y - 66) * F.k }; }
  function fromBeam(x, y) {
    return B.rot ? { x: B.ox + y * B.k, y: B.oy - x * B.k } : { x: B.ox + x * B.k, y: B.oy + y * B.k };
  }
  function toBeam(p) {
    return B.rot ? { x: (B.oy - p.y) / B.k, y: (p.x - B.ox) / B.k } : { x: (p.x - B.ox) / B.k, y: (p.y - B.oy) / B.k };
  }
  // a beam point as seen from a stamp at (x0, y0): x to the right, y down
  function local(p, x0, y0) {
    return B.rot ? { x: p.y - y0, y: x0 - p.x } : { x: p.x - x0, y: p.y - y0 };
  }
  function stamp(ctx, x, y, fn) {
    ctx.save();
    ctx.translate(x, y);
    if (B.rot) ctx.rotate(Math.PI / 2);
    fn();
    ctx.restore();
  }
  function near2(p, x, y, r) { var dx = p.x - x, dy = p.y - y; return dx * dx + dy * dy < r * r; }
  function burst(p, opts) { var q = toLogical(p); toy.burst(q.x, q.y, opts); }
  function burstB(x, y, opts) { burst(fromBeam(x, y), opts); }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function decay(v, by) { return v > by ? v - by : 0; }

  // ---------- chance ----------
  function gauss() {
    return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  }
  // Hydrogen ground state: the distance has a gamma-like spread (most likely a middling distance, rarely far);
  // the direction is anywhere on a ball, and we see the ball from one side.
  function sampleAtom() {
    var r, c, rho, a;
    do {
      r = -(BOHR / 2) * Math.log((1 - Math.random()) * (1 - Math.random()) * (1 - Math.random()));
      c = Math.random() * 2 - 1;
      rho = r * Math.sqrt(1 - c * c);
    } while (rho > RF - 6);
    a = Math.random() * Math.PI * 2;
    return { x: Math.cos(a) * rho, y: Math.sin(a) * rho, rho: rho };
  }
  // two doors, nobody watching: cos^2 stripes under one wide hump
  function sampleStripes() {
    var y, p;
    do {
      y = (Math.random() * 2 - 1) * (HALF - 6);
      p = Math.cos(Math.PI * y / LAMBDA);
      p = p * p * Math.exp(-y * y / (2 * ENV * ENV));
    } while (Math.random() > p);
    return y;
  }
  // seen at one door: that door's own wide hump, no stripes
  function sampleHump(door) {
    var y;
    do { y = door * HUMP_AT + gauss() * HUMP; } while (Math.abs(y) > HALF - 6);
    return y;
  }

  // ---------- dots that pile up: painted once into an offscreen picture ----------
  function makeLayer(key, w, h, paint) {
    var self = { dots: [], painted: 0, stale: false };
    function catchUp(g) {
      while (self.painted < self.dots.length && self.dots[self.painted].pop >= 1) {
        paint(g, self.dots[self.painted], true);
        self.painted++;
      }
    }
    self.image = function () {
      var s = toy.sprite(key, w, h, function (g) { self.painted = 0; self.stale = false; catchUp(g); });
      var g = s.getContext('2d');
      if (self.stale) { self.stale = false; self.painted = 0; g.clearRect(0, 0, w, h); }
      catchUp(g);
      return s;
    };
    self.add = function (d) { d.pop = 0; self.dots.push(d); return d; };
    self.clear = function () { self.dots = []; self.stale = true; };
    self.repaint = function () { self.stale = true; };
    self.tick = function (dt) {
      for (var i = self.painted; i < self.dots.length; i++) self.dots[i].pop += dt * 3.5;
    };
    self.live = function (ctx) {
      for (var i = self.painted; i < self.dots.length; i++) paint(ctx, self.dots[i], false);
    };
    return self;
  }
  function paintAtomDot(g, d, settled) {
    var s = (settled ? 1 : 1 + (1 - clamp01(d.pop)) * 1.8) * (d.big ? 1.9 : 1);    // her first few peeks are big
    toy.glow(g, d.x, d.y, 17 * s, CYAN, settled ? 0.6 : 0.9);
    disc(g, d.x, d.y, 4.6 * s, '#dcfbff');
  }
  function paintDoorDot(g, d, settled) {
    var s = settled ? 1 : 1 + (1 - clamp01(d.pop)) * 1.6, old = d.gen < gen;
    if (d.kind === 'berry') {
      g.save();
      g.translate(d.x, d.y);
      if (B.rot) g.rotate(Math.PI / 2);
      if (old) g.globalAlpha = 0.3;
      berry(g, 0, 0, 15 * s);
      g.restore();
      return;
    }
    if (old) { disc(g, d.x, d.y, 3, 'rgba(150,165,215,0.42)'); return; }
    toy.glow(g, d.x, d.y, 20 * s, CYAN, settled ? 0.5 : 0.9);       // wide glows, so crowded places shine
    disc(g, d.x, d.y, 3.6 * s, '#dcfbff');
  }

  // ---------- the camera and the launcher: every step is a tap ----------
  // how many one tap makes right now: 0 (not now), 1, or a burst that runs by itself
  function allow() {
    if (toy.busy() || fade < 1) return 0;
    if (mode === 'atom') {
      if (free) return aLayer.dots.length < ATOM_CAP ? BURST : 0;
      if (stageDone) return 0;
      return stage === 0 ? 1 : BURST;
    }
    if (free) return dLayer.dots.length + flights.length < DOOR_CAP ? (kind === 'berry' ? 1 : BURST) : 0;
    if (sub === 'berries') return fired < BERRIES ? 1 : 0;
    if (sub === 'dots' || sub === 'watched') return fired < SHOTS ? BURST : 0;
    return 0;
  }
  function shoot() {
    if (mode === 'atom') peek(); else fire();
  }
  // a tap on the camera or the launcher
  function trigger() {
    var n = allow(), it = mode === 'atom' ? cam : gun;
    if (!n) {
      it.nope = 1;
      if (free) btn.broom = 1;                                  // full: time to sweep
      else if (!toy.busy() && sub === 'eye') toy.miss();
      return;
    }
    it.bounce = 1;
    if (n === 1) shoot();
    else queue = Math.min(queue + n, n * 3);                    // quick taps stack up
  }
  function runTrigger(dt) {
    if (!allow() || queue <= 0) { queue = 0; queueT = 0; return; }
    queueT -= dt;
    while (queue > 0 && queueT <= 0 && allow()) { shoot(); queue--; queueT += mode === 'atom' ? 0.03 : 0.04; }
  }
  // how far through the step she is: drawn as a ring round the camera or the launcher
  function part() {
    if (free || stageDone) return 0;
    if (mode === 'atom') return count / (stage === 0 ? PEEKS : CLOUD_GOAL);
    if (sub === 'berries') return fired / BERRIES;
    if (sub === 'dots' || sub === 'watched') return fired / SHOTS;
    return 0;
  }

  // ---------- the camera lesson ----------
  function peek() {
    var p = sampleAtom(), one = allow() === 1;
    aLayer.add({ x: RF + PAD + p.x, y: RF + PAD + p.y, big: one });
    cam.bounce = 1; cam.flash = 1; swap = 1;
    if (one) {
      ping.x = p.x; ping.y = p.y; ping.k = 1;
      if (now - lastFlash > 0.25) { flash = 1; lastFlash = now; }
    }
    toy.progress();
    if (free) return;
    count++;
    if (stage === 0) {
      if (count === 1) toy.say(SAY.hello);
      if (count >= PEEKS) finishPeek();
    } else if (count >= CLOUD_GOAL) {
      finishCloud();
    }
  }
  function finishPeek() {
    stageDone = true;
    toy.star(0);
    teddy.hop = 1;
    burst({ x: A.cx, y: A.cy }, { count: 22, speed: 400, size: 13 });
    toy.explain(SAY.never, function () { toy.next(UI.next, nextStage); });
  }
  function finishCloud() {
    stageDone = true;
    queue = 0;
    toy.star(1);
    teddy.hop = 1;
    burst({ x: A.cx, y: A.cy }, { count: 28, speed: 460, size: 14 });
    toy.explain(SAY.middle, function () { toy.next(UI.next, nextStage); });
  }

  // ---------- the doors lesson ----------
  function wipe() {
    dLayer.clear();
    cur = 0; dirty = false; sweep = 1;
  }
  // free play: she changed something and throws again; the old picture stays, dimmed, to compare with
  function newPicture() {
    gen++;
    dLayer.dots = dLayer.dots.filter(function (d) { return d.gen >= gen - 1; });
    dLayer.repaint();
    cur = 0;
  }
  function fire() {
    var door = Math.random() < 0.5 ? -1 : 1, x = PX + 12 + Math.random() * (PW - 24), y;
    if (dirty) { dirty = false; if (cur > 0) newPicture(); }
    if (kind === 'berry') {
      // in the lesson the few berries take turns at the doors, so five always make two piles
      if (!free) { berryDoor = -berryDoor; door = berryDoor; }
      y = door * DOOR * (x - GUN) / (WALL - GUN) + gauss() * 11;    // straight on through its door
      y = Math.max(-HALF + 10, Math.min(HALF - 10, y));
    } else {
      y = watching ? sampleHump(door) : sampleStripes();
    }
    flights.push({ kind: kind, seen: watching, door: door, x: x, y: y, k: 0, dur: kind === 'berry' ? 0.5 : 0.62,
      spin: Math.random() * 6, found: false });
    fired++;
    gun.bounce = 1;
  }
  function land(f) {
    dLayer.add({ x: f.x - PX, y: f.y + HALF, kind: f.kind, gen: gen });
    cur++; landed++;
    toy.progress();
    if (free) return;
    if (sub === 'berries' && landed >= BERRIES) {
      sub = 'wait';
      teddy.hop = 1;
      toy.after(450, function () { toy.explain(SAY.piles, toDots); });
    } else if (sub === 'dots' && landed >= SHOTS) {
      sub = 'done';
      stageDone = true;
      toy.star(2);
      teddy.hop = 1; teddy.bang = 1;
      burstB(PX + PW / 2, 0, { count: 22, speed: 400, size: 13 });
      toy.explain(SAY.stripes, function () { toy.next(UI.next, nextStage); });
    } else if (sub === 'watched' && landed >= SHOTS) {
      sub = 'done';
      stageDone = true;
      toy.star(3);
      teddy.hop = 1;
      burstB(PX + PW / 2, 0, { count: 28, speed: 460, size: 14 });
      toy.explain(SAY.watch, function () { toy.next(UI.next, nextStage); });
    }
  }
  function toDots() {
    wipe();
    kind = 'electron'; gun.bounce = 1;
    fired = 0; landed = 0; queue = 0;
    sub = 'dots';
    toy.prompt(PROMPTS[2].prompts[1]);
  }
  function tapEye() {
    eyeB = 1;
    if (free) { watching = !watching; dirty = true; return; }
    if (sub !== 'eye' || toy.busy()) return;
    watching = true;
    wipe();
    fired = 0; landed = 0; queue = 0;
    burstB(WALL, 0, { count: 8, size: 9, speed: 200 });
    sub = 'watched';
    toy.prompt(PROMPTS[3].prompts[1]);
  }

  // ---------- stages ----------
  function fadeIn() {
    fade = 0;
    toy.tween(450, function (k) { fade = k; }, function () { fade = 1; }, toy.ease.linear);
  }
  function clearAtom() {
    aLayer.clear();
    count = 0; swap = 1; ping.k = 0;
  }
  // 0: a few peeks.  1: lots of peeks.  2: berries, then tiny dots, at two doors.  3: the same with the eye open.
  function startStage(n) {
    stage = n; stageDone = false; queue = 0;
    toy.stage(n);
    if (n === 0) {
      mode = 'atom'; sub = 'peek';
      clearAtom();
      fadeIn();
    } else if (n === 1) {
      sub = 'cloud'; count = 0;                // her first dots stay; the new ones pile up round them
    } else if (n === 2) {
      mode = 'doors'; sub = 'berries';
      kind = 'berry'; watching = false; eyeK = 0; eyeOpen = 0;
      flights = []; fired = 0; landed = 0;
      wipe();
      fadeIn();
    } else {
      // her stripes stay on the screen until she wakes the eye
      mode = 'doors'; sub = 'eyeIn';
      kind = 'electron'; watching = false;
      toy.tween(450, function (k) { eyeK = k; }, function () { sub = 'eye'; }, toy.ease.outBack);
    }
    toy.prompt(PROMPTS[n].prompts[0]);
  }
  function nextStage() {
    if (stage < 3) { startStage(stage + 1); return; }
    toy.finale(UI.finaleTitle, UI.finaleText, { again: restart, play: startFree });
  }
  function restart() {
    free = false;
    startStage(0);
  }
  function startFree() {
    free = true; stageDone = false; queue = 0;
    mode = 'doors'; sub = 'free';
    eyeK = 1;
    dirty = true;                    // her last picture stays until she sweeps it away
    toy.stage(4);
    toy.prompt(PROMPTS[4].prompts[0]);
  }
  function swapToy() {
    mode = mode === 'atom' ? 'doors' : 'atom';
    queue = 0;
    fadeIn();
    toy.prompt(PROMPTS[4].prompts[mode === 'atom' ? 1 : 0]);
  }

  // ---------- touches ----------
  function wrong() {
    if (!free && !stageDone && !toy.busy() && sub !== 'wait') toy.miss();
  }
  function tapAtom(p) {
    if (free && near2(p, A.tab.x, A.tab.y, 44)) { btn.tab = 1; swapToy(); return; }
    if (free && near2(p, A.broom.x, A.broom.y, 44)) { btn.broom = 1; clearAtom(); return; }
    if (near2(p, A.cam.x, A.cam.y, A.cam.r + 24)) { trigger(); return; }
    if (near2(p, A.teddy.x, A.teddy.y - 50, 70)) teddy.wig = 1;
    else if (near2(p, A.cx, A.cy, 46)) { protonPop = 1; burst(p, { count: 5, size: 7, colors: [RED, '#ffffff'] }); }
    else burst(p, { count: 4, size: 7 });
    wrong();
  }
  function tapDoors(p) {
    var b = toBeam(p), q;
    if (free) {
      if (near2(b, 64, -228, 44)) { btn.tab = 1; swapToy(); return; }
      if (near2(b, 148, -228, 44)) { btn.broom = 1; wipe(); flights = []; return; }
      q = local(b, 120, 190);
      if (Math.abs(q.x) < 96 && Math.abs(q.y) < 44) {
        btn.sw = 1;
        if ((q.x < 0) !== (kind === 'berry')) { kind = q.x < 0 ? 'berry' : 'electron'; dirty = true; gun.bounce = 1; }
        return;
      }
    }
    if (eyeK > 0.5 && near2(b, WALL, 0, 62)) {
      tapEye();
      if (!free && sub !== 'watched') wrong();
      return;
    }
    if (near2(b, GUN - 50, 0, 100)) { trigger(); return; }
    q = local(b, 50, -110);
    if (Math.abs(q.x) < 45 && q.y > -85 && q.y < 45) teddy.wig = 1;
    else burst(p, { count: 4, size: 7 });
    wrong();
  }
  toy.onTap(function (x, y) {
    var p = toScene(x, y);
    if (mode === 'atom') tapAtom(p); else tapDoors(p);
  });

  // Where the hand should point: always one thing to tap.
  toy.hint(function () {
    var p = null;
    if (free || fade < 1) return null;
    if (mode === 'atom') return allow() ? toLogical(A.cam) : null;
    if (sub === 'eye') p = fromBeam(WALL, 0);
    else if (allow()) p = fromBeam(GUN - 50, 0);
    return p ? toLogical(p) : null;
  });
  toy.debug(function () {
    return { mode: mode, free: free, stage: stage, sub: sub, done: stageDone, dots: aLayer.dots.length, count: count,
      kind: kind, watching: watching, fired: fired, landed: landed, queue: queue, screen: dLayer.dots.length };
  });

  // ---------- every frame ----------
  function update(t, dt) {
    var i, f, m;
    now = t;
    runTrigger(dt);
    aLayer.tick(dt);
    dLayer.tick(dt);
    cam.bounce = decay(cam.bounce, dt * 5); cam.nope = decay(cam.nope, dt * 3); cam.flash = decay(cam.flash, dt * 5);
    gun.bounce = decay(gun.bounce, dt * 6); gun.nope = decay(gun.nope, dt * 3);
    flash = decay(flash, dt * 6); swap = decay(swap, dt * 4); protonPop = decay(protonPop, dt * 3);
    teddy.hop = decay(teddy.hop, dt * 1.6); teddy.wig = decay(teddy.wig, dt * 1.5); teddy.bang = decay(teddy.bang, dt * 0.6);
    btn.tab = decay(btn.tab, dt * 4); btn.broom = decay(btn.broom, dt * 4); btn.sw = decay(btn.sw, dt * 4);
    ping.k = decay(ping.k, dt * 1.1);
    eyeB = decay(eyeB, dt * 4); sweep = decay(sweep, dt * 2.5); look *= 1 - Math.min(1, dt * 2.5);
    doorFlash[0] = decay(doorFlash[0], dt * 4); doorFlash[1] = decay(doorFlash[1], dt * 4);
    eyeOpen += ((watching ? 1 : 0) - eyeOpen) * Math.min(1, dt * 10);
    for (i = 0; i < marks.length; i++) {
      m = marks[i];
      f = Math.floor((t * 1.4 + m.ph) / (Math.PI * 2));
      if (f !== m.cyc) { m.cyc = f; f = sampleAtom(); m.x = f.x * 0.85; m.y = f.y * 0.85; }
    }
    for (i = 0; i < flights.length; i++) {
      f = flights[i];
      f.k += dt / f.dur;
      if (f.kind !== 'berry' && f.seen && !f.found && f.k >= 0.42) {
        f.found = true;
        doorFlash[f.door < 0 ? 0 : 1] = 1;
        look = f.door;
      }
      if (f.k >= 1) land(f);
    }
    flights = flights.filter(function (x) { return x.k < 1; });
  }

  // ---------- drawing: small things ----------
  function disc(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  function oval(ctx, x, y, rx, ry, color, rot) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); ctx.fill();
  }
  function ring(ctx, x, y, r, color, width) {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  }
  function drawSky(ctx, t) {
    var v = toy.view(), i, s;
    var g = ctx.createLinearGradient(0, v.y, 0, v.y + v.h);
    g.addColorStop(0, '#070b2e'); g.addColorStop(1, '#172266');
    ctx.fillStyle = g;
    ctx.fillRect(v.x, v.y, v.w, v.h);
    ctx.fillStyle = '#fff';
    for (i = 0; i < specks.length; i++) {
      s = specks[i];
      ctx.globalAlpha = 0.2 + 0.2 * Math.sin(t * 1.3 + s.a);
      ctx.fillRect(v.x + s.x * v.w, v.y + s.y * v.h, s.s, s.s);
    }
    ctx.globalAlpha = 1;
  }
  function berry(ctx, x, y, r) {
    ctx.fillStyle = '#ff3b4e';
    ctx.beginPath();
    ctx.moveTo(x, y + r * 1.2);
    ctx.bezierCurveTo(x - r * 1.5, y + r * 0.1, x - r * 1.0, y - r * 1.0, x, y - r * 0.6);
    ctx.bezierCurveTo(x + r * 1.0, y - r * 1.0, x + r * 1.5, y + r * 0.1, x, y + r * 1.2);
    ctx.fill();
    oval(ctx, x - r * 0.4, y - r * 0.75, r * 0.5, r * 0.24, '#3fbf5a', -0.5);
    oval(ctx, x + r * 0.4, y - r * 0.75, r * 0.5, r * 0.24, '#3fbf5a', 0.5);
    if (r < 12) return;
    disc(ctx, x - r * 0.35, y - r * 0.05, r * 0.09, '#ffe08a');
    disc(ctx, x + r * 0.35, y - r * 0.05, r * 0.09, '#ffe08a');
    disc(ctx, x, y + r * 0.4, r * 0.09, '#ffe08a');
  }
  // the same Teddy as in Atom Builder; (x, y) is his tummy and s his size
  function drawTeddy(ctx, x, y, s, t) {
    var fur = '#b8793d', pale = '#e6b77f', darkFur = '#4a2c12';
    var hop = Math.abs(Math.sin(teddy.hop * Math.PI * 3)) * 34 * teddy.hop;
    ctx.save();
    ctx.translate(x, y - hop * s); ctx.scale(s, s);
    ctx.rotate(Math.sin(teddy.wig * 14) * 0.12 * teddy.wig);
    disc(ctx, -46, 56, 27, '#a66a31'); disc(ctx, 46, 56, 27, '#a66a31');
    disc(ctx, -46, 60, 13, pale); disc(ctx, 46, 60, 13, pale);
    oval(ctx, -60, teddy.hop > 0 ? -52 : -22, 18, 38, fur, teddy.hop > 0 ? -0.75 : 0.5);
    oval(ctx, 60, -52, 18, 40, fur, 0.75);
    oval(ctx, 0, -6, 62, 72, fur); oval(ctx, 0, 4, 38, 46, pale);
    disc(ctx, -40, -152, 21, fur); disc(ctx, 40, -152, 21, fur);
    disc(ctx, -40, -152, 10, pale); disc(ctx, 40, -152, 10, pale);
    disc(ctx, 0, -112, 54, fur);
    oval(ctx, 0, -96, 25, 19, '#f3d5a8');
    oval(ctx, 0, -104, 9, 6, darkFur);
    if (Math.sin(t * 0.9) > 0.985) {                    // a blink now and then
      ctx.fillStyle = darkFur; ctx.fillRect(-27, -123, 14, 3); ctx.fillRect(13, -123, 14, 3);
    } else {
      disc(ctx, -20, -122, 6.5, darkFur); disc(ctx, 20, -122, 6.5, darkFur);
      disc(ctx, -18, -124, 2, '#fff'); disc(ctx, 22, -124, 2, '#fff');
    }
    ctx.strokeStyle = darkFur; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath();
    if (teddy.bang > 0) ctx.arc(0, -88, 6, 0, Math.PI * 2);          // "oh!"
    else ctx.arc(0, -98, 10, 0.25, Math.PI - 0.25);
    ctx.stroke();
    if (teddy.bang > 0) toy.text(ctx, '!', 62, -176, 70, '#ffd84d');
    ctx.restore();
  }
  function roundBtn(ctx, x, y, pop, glow, icon) {
    var s = 1 + pop * 0.2;
    ctx.save();
    ctx.translate(x, y); ctx.scale(s, s);
    if (glow) toy.glow(ctx, 0, 0, 70, '#ffd84d', 0.5 + 0.3 * Math.sin(now * 6));
    disc(ctx, 0, 0, 36, 'rgba(255,255,255,0.16)');
    ring(ctx, 0, 0, 36, 'rgba(255,255,255,0.45)', 2.5);
    icon();
    ctx.restore();
  }
  function broomIcon(ctx) {
    ctx.save();
    ctx.rotate(0.6);
    ctx.fillStyle = '#c98a4b'; ctx.fillRect(-3, -26, 6, 30);
    ctx.fillStyle = '#ffd84d';
    ctx.beginPath(); ctx.moveTo(-9, 2); ctx.lineTo(9, 2); ctx.lineTo(15, 24); ctx.lineTo(-15, 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e94b3c'; ctx.fillRect(-10, 1, 20, 5);
    ctx.restore();
  }
  function atomIcon(ctx) {
    disc(ctx, 0, 0, 8, RED);
    disc(ctx, -15, -9, 4, CYAN); disc(ctx, 13, -14, 4, CYAN); disc(ctx, 16, 10, 4, CYAN); disc(ctx, -9, 16, 4, CYAN);
    disc(ctx, 3, -20, 3, CYAN);
  }
  function doorsIcon(ctx) {
    ctx.fillStyle = '#8fa3ff';
    ctx.fillRect(-5, -24, 6, 13); ctx.fillRect(-5, -6, 6, 12); ctx.fillRect(-5, 11, 6, 13);
    ctx.fillStyle = CYAN;
    ctx.fillRect(13, -20, 5, 5); ctx.fillRect(13, -9, 5, 5); ctx.fillRect(13, 2, 5, 5); ctx.fillRect(13, 13, 5, 5);
    disc(ctx, -18, 0, 5, '#ffd84d');
  }

  // ---------- drawing: the atom toy ----------
  function drawCamera(ctx, t) {
    var c = A.cam, r = c.r, on = allow() > 0, done = part();
    var s = 1 + (on ? 0.035 * Math.sin(t * 5) : 0) + cam.bounce * 0.1;
    ctx.save();
    ctx.translate(c.x + Math.sin(t * 40) * 7 * cam.nope, c.y); ctx.scale(s, s);
    if (on) toy.glow(ctx, 0, 0, r * 1.75, '#ffd84d', 0.4 + 0.15 * Math.sin(t * 5));
    if (done > 0) {
      ring(ctx, 0, 0, r * 1.2, 'rgba(255,255,255,0.16)', 10);
      ctx.strokeStyle = CYAN; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, r * 1.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(done)); ctx.stroke();
    }
    ctx.globalAlpha = on ? 1 : 0.6;
    toy.rrect(ctx, -r * 0.5, -r * 0.76, r * 0.56, r * 0.34, 9);
    ctx.fillStyle = '#e2a925'; ctx.fill();
    toy.rrect(ctx, -r * 0.92, -r * 0.56, r * 1.84, r * 1.22, r * 0.24);
    ctx.fillStyle = '#ffd84d'; ctx.fill();
    ctx.fillStyle = '#fff3b8'; ctx.fillRect(-r * 0.92, -r * 0.3, r * 1.84, r * 0.09);
    disc(ctx, 0, r * 0.08, r * 0.5, INK);
    toy.ball(ctx, 0, r * 0.08, r * 0.38, '#3a86ff');
    disc(ctx, r * 0.64, -r * 0.4, r * 0.1, '#ffffff');
    ctx.globalAlpha = 1;
    if (cam.flash > 0) toy.glow(ctx, r * 0.64, -r * 0.4, r * (0.5 + cam.flash * 0.9), '#ffffff', cam.flash);
    ctx.restore();
  }
  function drawAtom(ctx, t) {
    var cx = A.cx, cy = A.cy, i, m, a, s;
    for (i = 0; i < marks.length; i++) {
      m = marks[i];
      a = Math.sin(t * 1.4 + m.ph);
      if (a > 0) toy.text(ctx, '?', cx + m.x, cy + m.y, 34, toy.rgba('#9fefff', 0.5 * a));
    }
    ctx.drawImage(aLayer.image(), cx - RF - PAD, cy - RF - PAD, ASIZE, ASIZE);
    ctx.save();
    ctx.translate(cx - RF - PAD, cy - RF - PAD);
    aLayer.live(ctx);
    ctx.restore();

    if (ping.k > 0) {                                   // "here!": a ring closes in on the dot she just found
      ring(ctx, cx + ping.x, cy + ping.y, 18 + ping.k * 46, toy.rgba('#ffffff', Math.min(1, ping.k * 1.6)), 4);
    }

    // the ball in the middle; after every peek it is swapped for a brand new one
    s = swap > 0.5 ? (swap - 0.5) * 2 : 1 - swap * 2;
    toy.glow(ctx, cx, cy, 54 + 8 * Math.sin(t * 3), RED, 0.5);
    toy.ball(ctx, cx, cy, 23 * (0.35 + 0.65 * s) * (1 + protonPop * 0.5), RED);
    if (swap > 0) {
      ring(ctx, cx, cy, 28 + swap * 44, toy.rgba('#ffffff', (1 - swap) * 0.9 + 0.1), 3);
      for (i = 0; i < 4; i++) {
        a = i * Math.PI / 2 + swap * 3;
        disc(ctx, cx + Math.cos(a) * (28 + swap * 44), cy + Math.sin(a) * (28 + swap * 44), 3.5, '#ffffff');
      }
    }
    drawTeddy(ctx, A.teddy.x, A.teddy.y, 0.46, t);
    drawCamera(ctx, t);
    if (free) {
      roundBtn(ctx, A.tab.x, A.tab.y, btn.tab, false, function () { doorsIcon(ctx); });
      roundBtn(ctx, A.broom.x, A.broom.y, btn.broom, aLayer.dots.length >= ATOM_CAP, function () { broomIcon(ctx); });
    }
  }

  // ---------- drawing: the doors toy (beam coordinates) ----------
  function drawWall(ctx) {
    var parts = [[-320, -DOOR - GAP], [-DOOR + GAP, DOOR - GAP], [DOOR + GAP, 320]], i, a, b;
    for (i = 0; i < 3; i++) {
      a = parts[i][0]; b = parts[i][1];
      ctx.fillStyle = '#5263b8'; ctx.fillRect(WALL - 13, a, 26, b - a);
      ctx.fillStyle = '#7f90e0'; ctx.fillRect(WALL - 13, a, 6, b - a);
    }
    ctx.fillStyle = '#ffd84d';
    for (i = -1; i <= 1; i += 2) {
      ctx.fillRect(WALL - 17, i * DOOR - GAP - 5, 34, 5);
      ctx.fillRect(WALL - 17, i * DOOR + GAP, 34, 5);
    }
    for (i = 0; i < 2; i++) {
      if (doorFlash[i] > 0) toy.glow(ctx, WALL, (i ? 1 : -1) * DOOR, 30 + 50 * doorFlash[i], '#fff6c0', doorFlash[i]);
    }
  }
  function drawScreen(ctx, t) {
    toy.rrect(ctx, PX - 7, -HALF - 7, PW + 14, HALF * 2 + 14, 12);
    ctx.fillStyle = '#050824'; ctx.fill();
    ctx.strokeStyle = 'rgba(150,175,255,0.7)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = toy.rgba(CYAN, 0.05 + 0.02 * Math.sin(t * 2));        // the screen is always on
    ctx.fillRect(PX, -HALF, PW, HALF * 2);
    ctx.drawImage(dLayer.image(), PX, -HALF, PW, HALF * 2);
    ctx.save();
    ctx.translate(PX, -HALF);
    dLayer.live(ctx);
    ctx.restore();
    if (sweep > 0) {
      ctx.fillStyle = toy.rgba('#ffffff', sweep);
      ctx.fillRect(PX, -HALF + (1 - sweep) * (HALF * 2 - 8), PW, 8);
    }
  }
  function waves(ctx, x, y, R, alpha, spread) {
    var j, r;
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (j = 0; j < 2; j++) {
      r = R - j * 24;
      if (r < 6) continue;
      ctx.strokeStyle = toy.rgba(CYAN, alpha * (j ? 0.5 : 1));
      ctx.beginPath(); ctx.arc(x, y, r, -spread, spread); ctx.stroke();
    }
  }
  function drawFlights(ctx) {
    var i, f, k, u, x, y;
    for (i = 0; i < flights.length; i++) {
      f = flights[i]; k = f.k;
      if (f.kind === 'berry') {
        x = GUN + (f.x - GUN) * k; y = f.y * k;
        (function (spin) {
          stamp(ctx, x, y, function () { ctx.rotate(spin); berry(ctx, 0, 0, 13); });
        }(f.spin + k * 7));
        continue;
      }
      if (k < 0.42) {
        // out of the launcher as a dot that at once spreads into a wave: nobody knows where it is
        u = k / 0.42;
        if (u < 0.3) toy.glow(ctx, GUN + u * (WALL - GUN), 0, 22, CYAN, 1 - u / 0.3);
        waves(ctx, GUN - 40, 0, 40 + u * (WALL - GUN - 14), 0.25 + 0.4 * u, 0.2 + 0.22 * u);
        continue;
      }
      u = (k - 0.42) / 0.58;
      if (f.seen) {
        // the watcher saw it at one door, so the wave goes on from that door alone
        if (u < 0.35) toy.ball(ctx, WALL, f.door * DOOR, 9, CYAN, 1 - u / 0.35);
        waves(ctx, WALL + 12, f.door * DOOR, u * (PX - WALL - 6), (1 - u) * 0.6, 1.05);
      } else {
        waves(ctx, WALL + 12, -DOOR, u * (PX - WALL - 6), (1 - u) * 0.55, 1.05);
        waves(ctx, WALL + 12, DOOR, u * (PX - WALL - 6), (1 - u) * 0.55, 1.05);
      }
    }
  }
  function drawGun(ctx, t) {
    var on = allow() > 0, s = 1 + gun.bounce * 0.08 + (on ? 0.03 * Math.sin(t * 5) : 0), back = gun.bounce * 10;
    var done = part();
    ctx.save();
    ctx.translate(GUN - 50 + Math.sin(t * 40) * 6 * gun.nope, 0); ctx.scale(s, s);
    if (on) toy.glow(ctx, 0, 0, 130, '#ffd84d', 0.38 + 0.15 * Math.sin(t * 5));
    toy.rrect(ctx, -24 - back, -25, 78, 50, 12);
    ctx.fillStyle = '#8fa3ff'; ctx.fill();
    toy.rrect(ctx, 38 - back, -31, 16, 62, 6);
    ctx.fillStyle = '#d5dcff'; ctx.fill();
    toy.ball(ctx, -22, 0, 48, '#4f63d8');
    if (done > 0) {
      ring(ctx, -22, 0, 60, 'rgba(255,255,255,0.16)', 9);
      ctx.strokeStyle = CYAN; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-22, 0, 60, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(done)); ctx.stroke();
    }
    stamp(ctx, -22, 0, function () {
      disc(ctx, 0, 0, 27, 'rgba(255,255,255,0.92)');
      if (kind === 'berry') berry(ctx, 0, 0, 16);
      else { toy.glow(ctx, 0, 0, 26, CYAN, 0.8); toy.ball(ctx, 0, 0, 12, CYAN); }
    });
    ctx.restore();
  }
  function drawEye(ctx, t) {
    if (eyeK <= 0) return;
    var open = eyeOpen, s = eyeK * (1 + eyeB * 0.18), turn = !free && sub === 'eye';
    stamp(ctx, WALL, 0, function () {
      var lx = B.rot ? look * 9 : 0, ly = B.rot ? 0 : look * 9, i;
      ctx.scale(s, s);
      if (turn) toy.glow(ctx, 0, 0, 96, '#ffd84d', 0.55 + 0.25 * Math.sin(t * 5));
      disc(ctx, 0, 0, 40, '#33428c');
      ring(ctx, 0, 0, 40, turn ? '#ffd84d' : '#8fa3ff', 4);
      oval(ctx, 0, 0, 29, 3 + 23 * open, '#ffffff');
      if (open > 0.35) {
        disc(ctx, lx, ly, 14, '#3a86ff');
        disc(ctx, lx, ly, 7, '#10183f');
        disc(ctx, lx + 4, ly - 5, 3, '#ffffff');
      }
      if (open < 0.5) {                                 // asleep: a closed lid with lashes
        ctx.strokeStyle = '#10183f'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, -16, 30, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
        for (i = -1; i <= 1; i++) {
          ctx.beginPath(); ctx.moveTo(i * 13, 13 - Math.abs(i) * 3); ctx.lineTo(i * 17, 22 - Math.abs(i) * 3); ctx.stroke();
        }
        toy.text(ctx, 'z', 34, -40 - 4 * Math.sin(t * 2), 24, 'rgba(255,255,255,0.8)');
        toy.text(ctx, 'z', 50, -58 - 4 * Math.sin(t * 2 + 1), 18, 'rgba(255,255,255,0.6)');
      }
    });
  }
  function drawSwitch(ctx) {
    stamp(ctx, 120, 190, function () {
      var s = 1 + btn.sw * 0.08, x = kind === 'berry' ? -45 : 45;
      ctx.scale(s, s);
      toy.rrect(ctx, -92, -38, 184, 76, 38);
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2.5; ctx.stroke();
      toy.rrect(ctx, x - 41, -32, 82, 64, 32);
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
      ctx.globalAlpha = kind === 'berry' ? 1 : 0.55;
      berry(ctx, -45, 0, 18);
      ctx.globalAlpha = kind === 'berry' ? 0.55 : 1;
      toy.glow(ctx, 45, 0, 28, CYAN, 0.8); toy.ball(ctx, 45, 0, 13, CYAN);
      ctx.globalAlpha = 1;
    });
  }
  function drawDoors(ctx, t) {
    ctx.save();
    if (B.rot) ctx.transform(0, -B.k, B.k, 0, B.ox, B.oy);
    else ctx.transform(B.k, 0, 0, B.k, B.ox, B.oy);
    drawScreen(ctx, t);
    drawFlights(ctx);
    drawWall(ctx);
    drawEye(ctx, t);
    drawGun(ctx, t);
    stamp(ctx, 50, -110, function () { drawTeddy(ctx, 0, 0, 0.42, t); });
    if (free) {
      stamp(ctx, 64, -228, function () { roundBtn(ctx, 0, 0, btn.tab, false, function () { atomIcon(ctx); }); });
      stamp(ctx, 148, -228, function () {
        roundBtn(ctx, 0, 0, btn.broom, dLayer.dots.length >= DOOR_CAP, function () { broomIcon(ctx); });
      });
      drawSwitch(ctx);
    }
    ctx.restore();
  }
  toy.draw(function (ctx, t, dt) {
    var v;
    update(t, dt);
    ctx.save();
    ctx.translate(toy.W / 2, F.top); ctx.scale(F.k, F.k); ctx.translate(-toy.W / 2, -66);
    if (mode === 'atom') drawAtom(ctx, t); else drawDoors(ctx, t);
    ctx.restore();
    v = toy.view();
    if (flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (flash * 0.24) + ')';
      ctx.fillRect(v.x, v.y, v.w, v.h);
    }
    if (fade < 1) {
      ctx.fillStyle = 'rgba(7,11,46,' + (1 - fade) + ')';
      ctx.fillRect(v.x, v.y, v.w, v.h);
    }
  });

  toy.onStart(function () { playing = true; restart(); });
}());
