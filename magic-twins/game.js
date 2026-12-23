/* Magic Twins: linked twins as a toy. A magic star in the sky sends one sparkling twin to her colour box
 * on Earth and one to Teddy's box on the Moon. Built on shared/toy.js (read its header first).
 * All words are in text.js, and every one of them is a word a six-year-old uses.
 *
 * What she should walk away with:
 *   1. Magic twins always match, even when one is far away on the Moon.
 *   2. Nobody knows the colour until a box is opened. It is a surprise every time.
 *   3. Flip your box, and now they are always different.
 *
 * The model is an ideal linked pair. Her lamp is red or blue, 50/50, by plain chance (nothing is rigged).
 * Teddy's lamp matches hers when both boxes are the same way up, and is the other colour when just one
 * of them is flipped. (A flipped box stands for a measuring direction turned a quarter turn.)
 *
 * Honesty (keep it this way): a twin shows "?" until its box is opened; nothing is ever drawn travelling
 * between the boxes when one is opened; the words never say one box tells or changes the other.
 */
(function () {
  'use strict';

  var T = window.GAME_TEXT.en, UI = T.ui, SAY = T.narration, PROMPTS = T.stages;
  var toy = window.createToy({ title: UI.title, emoji: '✨', stars: 3, sky: drawSky, portrait: true });

  var LAMP = { r: '#ff4a3d', b: '#2f8dff' };
  var ROUNDS = 3;                              // pairs to make in each stage
  var LINE = ['same', 'own', 'flip'];
  var LAMP_UP = 124, LAMP_R = 34, BTN_R = 46, CELL = 58;
  var TEDDY_S = 0.6;
  var GOLD = '#ffd84d';

  var P_STAR = PROMPTS[0].prompts[0], P_OPEN = PROMPTS[0].prompts[1], P_TED = PROMPTS[0].prompts[2];
  var P_OWN = PROMPTS[1].prompts[1], P_FLIP = PROMPTS[2].prompts[0], P_FREE = PROMPTS[3].prompts[0];

  // ---------- state ----------
  var L = {};                        // layout, filled in by layout()
  var mode = 'learn';                // 'learn' | 'free'
  var stage = 0, round = 0;
  // 'idle' tap the star | 'fly' | 'guessOwn' | 'open' | 'guessTed' | 'show' (our animation) | 'flip' | 'done' | 'free'
  var phase = 'idle';
  var me = newBox(), ted = newBox();
  var mine = null, guess = null;
  var results = [];                  // this stage's pairs, for the frame: { a: 'r', b: 'b', ok: true | false | null, pop }
  var pairs = [];
  var choice = null;                 // the buttons on show: { kind, k, picked, mark, markPop, btns: [{ x, y, val, pop }] }
  var slip = { x: 0, y: 0 };         // where a finger that slid went down
  var maker = { squash: 0 }, teddy = { wave: 0, cheer: 0, press: 0, wig: 0, next: 3 };
  var earthPop = 0, moonPop = 0;
  var now = 0, lastSpawn = -1;
  var specks = [], twinkles = [];

  function newBox() {
    return { flip: false, turn: 0, lamp: 'off', pop: 0, hop: 0, shake: 0 };
  }
  (function () {
    var i;
    for (i = 0; i < 60; i++) specks.push({ x: Math.random(), y: Math.random(), s: 1 + Math.random() * 2, a: Math.random() * 6 });
    for (i = 0; i < 9; i++) twinkles.push({ x: Math.random(), y: Math.random() * 0.8, s: 5 + Math.random() * 6, a: Math.random() * 6 });
  }());

  function layout() {
    if (toy.portrait) {
      L.me = { x: 170, y: 690 }; L.ted = { x: 540, y: 420 };
      L.earth = { x: 120, y: 1035, r: 250 }; L.moon = { x: 620, y: 668, r: 175 };
      L.teddy = { x: 688, y: 509 };
      L.maker = { x: 300, y: 440 };
      L.frame = { x: 384, y: 150 };
      L.tedBtn = [{ x: 565, y: 625 }, { x: 680, y: 625 }];
      L.ownBtn = [{ x: 318, y: 718 }, { x: 420, y: 718 }];
      L.house = { x: 290, y: 858, a: 0.72 };
    } else {
      L.me = { x: 200, y: 400 }; L.ted = { x: 790, y: 240 };
      L.earth = { x: 150, y: 715, r: 240 }; L.moon = { x: 860, y: 490, r: 172 };
      L.teddy = { x: 940, y: 336 };
      L.maker = { x: 480, y: 335 };
      L.frame = { x: 480, y: 130 };
      L.tedBtn = [{ x: 800, y: 445 }, { x: 910, y: 445 }];
      L.ownBtn = [{ x: 350, y: 450 }, { x: 455, y: 450 }];
      L.house = { x: 322, y: 548, a: 0.76 };
    }
  }
  toy.onResize(layout);

  function drop(list, item) {
    var at = list.indexOf(item);
    if (at >= 0) list.splice(at, 1);
  }
  function dist(x, y, p) { return Math.sqrt((x - p.x) * (x - p.x) + (y - p.y) * (y - p.y)); }
  function other(c) { return c === 'r' ? 'b' : 'r'; }
  function coin() { return Math.random() < 0.5 ? 'r' : 'b'; }
  function centre(box) { return box === me ? L.me : L.ted; }
  // the lamp sits on top of the box, so it swings round underneath when the box is flipped
  function lampAt(box) {
    var c = centre(box);
    return { x: c.x + Math.sin(box.turn) * LAMP_UP, y: c.y - Math.cos(box.turn) * LAMP_UP };
  }
  function inBox(c, x, y) { return Math.abs(x - c.x) < 92 && Math.abs(y - c.y) < LAMP_UP + LAMP_R + 12; }
  // she is expected to do something now (a wrong touch counts as a miss only then)
  function herTurn() {
    return mode === 'learn' && !toy.busy() && (phase === 'idle' || phase === 'open' || phase === 'guessOwn' ||
      phase === 'guessTed' || phase === 'flip');
  }
  function wrong() { if (herTurn()) toy.miss(); }
  function canFlip(box) {
    if (mode === 'free') return true;
    return box === me && phase === 'flip' && !toy.busy();
  }

  // ---------- the twins ----------
  // same way up: they match. Just one box flipped: they are different.
  function decide() { return me.flip === ted.flip; }
  function spawnPair(ms, arrive) {
    var p = { k: 0 };
    pairs.push(p);
    maker.squash = 1;
    lastSpawn = now;
    toy.burst(L.maker.x, L.maker.y, { count: 8, size: 8, speed: 210, colors: ['#ffffff', '#fff3a0'] });
    toy.tween(ms, function (k) { p.k = k; }, function () {
      if (pairs.indexOf(p) < 0) return;                  // swept away by "Play again"
      drop(pairs, p);
      arrive();
    });
  }
  function light(box, color) {
    var at = lampAt(box);
    box.lamp = color;
    box.pop = 1;
    toy.burst(at.x, at.y, { count: 9, size: 9, speed: 230, colors: [LAMP[color], '#ffffff'] });
  }
  // just play: one whole quick round, both lamps come on together
  function fastRound() {
    spawnPair(340, function () {
      var a = coin(), same = decide(), b = same ? a : other(a);
      light(me, a); light(ted, b);
      if (same) teddy.cheer = Math.max(teddy.cheer, 0.5);
      toy.say(same ? SAY.match : SAY.differ);
      toy.progress();
    });
  }

  // ---------- the lesson ----------
  function startRound() {
    me.lamp = ted.lamp = 'off';
    mine = guess = null;
    choice = null;
    phase = 'fly';
    spawnPair(450, function () {
      me.lamp = ted.lamp = 'wait';
      me.pop = ted.pop = 1;
      if (stage === 1) { phase = 'guessOwn'; toy.prompt(P_OWN); showChoice('own'); }
      else { phase = 'open'; toy.prompt(P_OPEN); }
    });
  }
  function setMark(ok) {
    if (!choice) return;
    choice.mark = ok ? 'ok' : 'no';
    choice.markPop = 1;
  }
  function openMine() {
    var ok = null, at = lampAt(me);
    mine = coin();                                       // plain chance, every time
    light(me, mine);
    if (stage === 0) { phase = 'guessTed'; toy.prompt(P_TED); showChoice('ted'); return; }
    phase = 'show';
    if (stage === 1) {
      ok = guess === mine;
      setMark(ok);
      toy.say(ok ? SAY.right : SAY.wrong);
      if (ok) toy.burst(at.x, at.y, { count: 12, size: 10 });
      else me.shake = 0.6;
    }
    toy.after(stage === 1 ? 700 : 350, function () { openTed(ok); });
  }
  function openTed(ok) {
    var same = decide(), his = same ? mine : other(mine), at = lampAt(ted);
    light(ted, his);
    if (stage === 0) {
      ok = guess === his;
      setMark(ok);
      if (ok) { teddy.cheer = 1; toy.burst(at.x, at.y, { count: 14, size: 11 }); }
      else teddy.wig = 1;
    }
    // said out loud, except in stage 2 where the voice is busy with her own guess
    if (stage !== 1) toy.say(same ? SAY.match : SAY.differ);
    results.push({ a: mine, b: his, ok: ok, pop: 1 });
    round++;
    if (round >= ROUNDS) {
      phase = 'show';
      toy.after(900, complete);
      return;
    }
    phase = 'idle';
    toy.prompt(P_STAR);
  }
  function complete() {
    phase = 'done';
    choice = null;
    toy.star(stage);
    toy.burst(L.maker.x, L.maker.y, { count: 24, speed: 420, size: 13 });
    toy.burst(L.frame.x, L.frame.y, { count: 12, speed: 300, size: 10 });
    teddy.cheer = 1;
    toy.explain(SAY[LINE[stage]], function () { toy.next(UI.next, nextStage); });
  }
  function startStage(n) {
    stage = n; round = 0;
    mine = guess = null;
    choice = null;
    results = [];
    me.lamp = ted.lamp = 'off';
    toy.stage(n);
    if (n === 2) { phase = 'flip'; toy.prompt(P_FLIP); return; }
    phase = 'idle';
    toy.prompt(P_STAR);
  }
  function nextStage() {
    if (stage < 2) { startStage(stage + 1); return; }
    toy.finale(UI.finaleTitle, UI.finaleText, { again: restart, play: startFree });
  }
  function restart() {
    mode = 'learn';
    pairs = [];
    me.flip = ted.flip = false;
    startStage(0);
  }
  function startFree() {
    mode = 'free'; phase = 'free';
    choice = null;
    results = [];
    me.lamp = ted.lamp = 'off';
    toy.stage(3);
    toy.prompt(P_FREE);
  }
  // A tap turns the box upside down, or the right way up again.
  function flipBox(box) {
    var c = centre(box);
    box.flip = !box.flip;
    box.pop = 1;
    toy.burst(c.x, c.y, { count: 12, size: 10, speed: 260 });
    if (mode === 'free') { me.lamp = ted.lamp = 'off'; toy.progress(); return; }
    phase = 'idle';
    toy.prompt(P_STAR);
  }

  // ---------- choices: red or blue ----------
  function showChoice(kind) {
    var at = kind === 'ted' ? L.tedBtn : L.ownBtn;
    choice = { kind: kind, k: 0, picked: -1, mark: null, markPop: 0, btns: [
      { x: at[0].x, y: at[0].y, val: 'r', pop: 0 }, { x: at[1].x, y: at[1].y, val: 'b', pop: 0 }] };
  }
  function buttonAt(x, y) {
    var i;
    if (!choice || choice.k < 0.5) return -1;
    for (i = 0; i < 2; i++) if (dist(x, y, choice.btns[i]) < BTN_R + 10) return i;
    return -1;
  }
  function pick(i) {
    var b = choice.btns[i];
    b.pop = 1;
    if (toy.busy() || choice.picked >= 0) return;
    if (choice.kind === 'ted' && phase === 'guessTed') {
      choice.picked = i; guess = b.val; phase = 'show';
      teddy.press = 1;
      toy.after(300, function () { openTed(null); });
    } else if (choice.kind === 'own' && phase === 'guessOwn') {
      choice.picked = i; guess = b.val; phase = 'open';
      toy.prompt(P_OPEN);
    }
  }

  // ---------- touches ----------
  function tapMaker() {
    maker.squash = 1;
    if (toy.busy()) return;
    if (mode === 'free') {
      if (now - lastSpawn > 0.22 && pairs.length < 4) fastRound();
      return;
    }
    if (phase !== 'idle') { wrong(); return; }
    startRound();
  }
  function tapBox(box) {
    if (canFlip(box)) { flipBox(box); return; }
    if (box === me && phase === 'open' && mode === 'learn' && !toy.busy()) { openMine(); return; }
    box.hop = 1;
    if (box === ted) teddy.wig = 1;
    if (herTurn()) { box.shake = 1; toy.miss(); }
  }
  function tap(x, y) {
    var i = buttonAt(x, y);
    if (i >= 0) { pick(i); return; }
    if (dist(x, y, L.maker) < 84) { tapMaker(); return; }
    if (inBox(L.me, x, y)) { tapBox(me); return; }
    if (inBox(L.ted, x, y)) { tapBox(ted); return; }
    if (Math.abs(x - L.teddy.x) < 56 && y < L.teddy.y + 10 && y > L.teddy.y - 170) { teddy.wave = 1; teddy.cheer = 1; return; }
    if (dist(x, y, L.moon) < L.moon.r) { moonPop = 1; toy.burst(x, y, { count: 5, size: 7, colors: ['#e9e6d8', '#ffffff'] }); return; }
    if (dist(x, y, L.earth) < L.earth.r) { earthPop = 1; toy.burst(x, y, { count: 5, size: 7, colors: ['#7fd4ff', '#8fe06a'] }); return; }
    toy.burst(x, y, { count: 4, size: 7 });
  }
  toy.onTap(tap);
  // her finger slid a little: still a tap
  toy.onDrag({
    start: function (x, y) { slip = { x: x, y: y }; return true; },
    end: function (x, y) { if (dist(x, y, slip) < 70) tap(slip.x, slip.y); }
  });

  // Where the hand should point.
  toy.hint(function () {
    var i, at;
    if (mode !== 'learn') return null;
    if (phase === 'idle') return { x: L.maker.x, y: L.maker.y };
    if (phase === 'flip') return { x: L.me.x, y: L.me.y };
    if (phase === 'open') { at = me.flip ? L.me : lampAt(me); return { x: at.x, y: at.y }; }
    if (!choice || choice.k < 1 || choice.picked >= 0) return null;
    if (phase === 'guessTed') i = choice.btns[0].val === mine ? 0 : 1;      // Teddy's will match hers
    else if (phase === 'guessOwn') i = round % 2;                           // nobody knows: either one
    else return null;
    return { x: choice.btns[i].x, y: choice.btns[i].y };
  });
  toy.debug(function () {
    return { mode: mode, stage: stage, phase: phase, round: round, flip: (me.flip ? 1 : 0) + '' + (ted.flip ? 1 : 0),
      lamps: me.lamp + ted.lamp, picked: choice ? choice.picked : null };
  });

  // ---------- simulation ----------
  function settle(box, dt) {
    box.turn += ((box.flip ? Math.PI : 0) - box.turn) * Math.min(1, dt * 9);
    box.pop = Math.max(0, box.pop - dt * 3.5);
    box.hop = Math.max(0, box.hop - dt * 3);
    box.shake = Math.max(0, box.shake - dt * 3);
  }
  function update(t, dt) {
    var i;
    now = t;
    settle(me, dt); settle(ted, dt);
    for (i = 0; i < results.length; i++) results[i].pop = Math.max(0, results[i].pop - dt * 3);
    maker.squash = Math.max(0, maker.squash - dt * 3);
    teddy.cheer = Math.max(0, teddy.cheer - dt * 0.9);
    teddy.press = Math.max(0, teddy.press - dt * 1.6);
    teddy.wig = Math.max(0, teddy.wig - dt * 1.6);
    teddy.wave = Math.max(0, teddy.wave - dt * 0.6);
    if (t > teddy.next) { teddy.next = t + 5 + Math.random() * 3; teddy.wave = 1; }      // he waves now and then
    earthPop = Math.max(0, earthPop - dt * 2.5);
    moonPop = Math.max(0, moonPop - dt * 2.5);
    if (choice) {
      choice.k = Math.min(1, choice.k + dt * 6);
      choice.markPop = Math.max(0, choice.markPop - dt * 3);
      for (i = 0; i < 2; i++) choice.btns[i].pop = Math.max(0, choice.btns[i].pop - dt * 4);
    }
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
  function poly(ctx, pts, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath(); ctx.fill();
  }
  function sparkle(ctx, x, y, s, color) {
    var w = s * 0.26;
    poly(ctx, [x, y - s, x + w, y - w, x + s, y, x + w, y + w, x, y + s, x - w, y + w, x - s, y, x - w, y - w], color);
  }
  function mark(ctx, x, y, r, ok) {
    disc(ctx, x, y, r, ok ? '#3ccf6e' : '#ff9a3c');
    ctx.strokeStyle = '#fff'; ctx.lineWidth = r * 0.3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (ok) {
      ctx.moveTo(x - r * 0.45, y + r * 0.05); ctx.lineTo(x - r * 0.1, y + r * 0.4); ctx.lineTo(x + r * 0.5, y - r * 0.35);
    } else {
      ctx.moveTo(x - r * 0.38, y - r * 0.38); ctx.lineTo(x + r * 0.38, y + r * 0.38);
      ctx.moveTo(x + r * 0.38, y - r * 0.38); ctx.lineTo(x - r * 0.38, y + r * 0.38);
    }
    ctx.stroke();
  }
  // her lamp on the left half, Teddy's on the right: one colour means they matched
  function pairDisc(ctx, x, y, r, a, b) {
    ctx.fillStyle = LAMP[a];
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI / 2, Math.PI * 1.5); ctx.fill();
    ctx.fillStyle = LAMP[b];
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, Math.PI / 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  }
  function drawSky(ctx, t) {
    var v = toy.view(), i, s, g = ctx.createLinearGradient(0, v.y, 0, v.y + v.h);
    g.addColorStop(0, '#060a2c'); g.addColorStop(1, '#1b2670');
    ctx.fillStyle = g;
    ctx.fillRect(v.x, v.y, v.w, v.h);
    ctx.fillStyle = '#fff';
    for (i = 0; i < specks.length; i++) {
      s = specks[i];
      ctx.globalAlpha = 0.3 + 0.3 * Math.sin(t * 1.4 + s.a);
      ctx.fillRect(v.x + s.x * v.w, v.y + s.y * v.h, s.s, s.s);
    }
    for (i = 0; i < twinkles.length; i++) {
      s = twinkles[i];
      ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.9 + s.a));
      sparkle(ctx, v.x + s.x * v.w, v.y + s.y * v.h, s.s * (0.7 + 0.3 * Math.sin(t * 2 + s.a)), '#fff');
    }
    ctx.globalAlpha = 1;
  }

  // ---------- drawing: Earth, Moon, Teddy ----------
  function drawEarth(ctx, t) {
    var e = L.earth, r = e.r, k = 1 + 0.03 * Math.sin(earthPop * 9) * earthPop, h = L.house, i, cx;
    var s = toy.sprite('earth|' + r, r * 2, r * 2, function (g) {
      var grad = g.createRadialGradient(r * 0.8, r * 0.5, r * 0.1, r, r, r), n, a, d;
      grad.addColorStop(0, '#6cc9ff'); grad.addColorStop(0.6, '#2f7fe0'); grad.addColorStop(1, '#1848a8');
      g.save();
      g.beginPath(); g.arc(r, r, r, 0, Math.PI * 2); g.clip();
      g.fillStyle = grad; g.fillRect(0, 0, r * 2, r * 2);
      for (n = 0; n < 9; n++) {
        a = -Math.PI / 2 + (n - 4) * 0.36 + (n % 2) * 0.1; d = r * (0.66 + (n % 3) * 0.12);
        g.fillStyle = n % 2 ? '#58c96c' : '#43b35a';
        g.beginPath(); g.ellipse(r + Math.cos(a) * d, r + Math.sin(a) * d, r * (0.16 + (n % 3) * 0.04), r * 0.1, a + 1.2 + n, 0, Math.PI * 2); g.fill();
      }
      g.restore();
      g.strokeStyle = 'rgba(170,225,255,0.55)'; g.lineWidth = 6;
      g.beginPath(); g.arc(r, r, r - 3, 0, Math.PI * 2); g.stroke();
    });
    toy.glow(ctx, e.x, e.y, r * 1.22, '#6fc3ff', 0.35);
    ctx.drawImage(s, e.x - r * k, e.y - r * k, r * 2 * k, r * 2 * k);
    // a little house, so it is clearly home
    ctx.save();
    ctx.translate(h.x, h.y); ctx.rotate(h.a);
    ctx.fillStyle = '#ffe9b8'; ctx.fillRect(-15, -26, 30, 28);
    poly(ctx, [-21, -26, 0, -47, 21, -26], '#ff7a59');
    ctx.fillStyle = '#ffd84d'; ctx.fillRect(-6, -18, 12, 12);
    ctx.restore();
    // two slow clouds
    for (i = 0; i < 2; i++) {
      cx = (t * 9 + i * r * 0.6) % (r * 1.2);
      ctx.globalAlpha = 0.8 * Math.max(0, Math.min(1, cx / 40, (r * 1.2 - cx) / 40));
      cx += e.x - r * 0.75;
      oval(ctx, cx, e.y - r * 0.88 + i * 34, 30, 10, '#fff'); disc(ctx, cx - 6, e.y - r * 0.88 + i * 34 - 7, 11, '#fff');
      ctx.globalAlpha = 1;
    }
  }
  function drawMoon(ctx) {
    var m = L.moon, r = m.r, k = 1 + 0.03 * Math.sin(moonPop * 9) * moonPop;
    var s = toy.sprite('moon|' + r, r * 2, r * 2, function (g) {
      var grad = g.createRadialGradient(r * 0.7, r * 0.6, r * 0.1, r, r, r), n;
      var craters = [0.55, 0.42, 0.13, 1.42, 0.58, 0.1, 0.78, 1.25, 0.16, 1.3, 1.25, 0.12, 0.42, 0.98, 0.08, 1.05, 1.62, 0.1, 1.6, 0.95, 0.07];
      grad.addColorStop(0, '#fbf8ea'); grad.addColorStop(0.7, '#d9d5c4'); grad.addColorStop(1, '#a9a696');
      g.fillStyle = grad;
      g.beginPath(); g.arc(r, r, r, 0, Math.PI * 2); g.fill();
      for (n = 0; n < craters.length; n += 3) {
        g.fillStyle = 'rgba(120,116,104,0.35)';
        g.beginPath(); g.arc(craters[n] * r, craters[n + 1] * r, craters[n + 2] * r, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 3;
        g.beginPath(); g.arc(craters[n] * r, craters[n + 1] * r, craters[n + 2] * r, 0.3, 2.2); g.stroke();
      }
    });
    toy.glow(ctx, m.x, m.y, r * 1.25, '#fff6c9', 0.3);
    ctx.drawImage(s, m.x - r * k, m.y - r * k, r * 2 * k, r * 2 * k);
  }
  function arm(ctx, x, y, angle, color) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle);
    oval(ctx, 0, 30, 17, 37, color);
    ctx.restore();
  }
  function drawTeddy(ctx, t) {
    var fur = '#b8793d', pale = '#e6b77f', dark = '#4a2c12';
    var jump = Math.abs(Math.sin(teddy.cheer * Math.PI * 3)) * 34 * teddy.cheer;
    var up = Math.min(1, teddy.cheer * 3), wave = Math.min(1, teddy.wave * 3);
    var right = -(0.4 + Math.max(up, wave) * 2.0) + Math.sin(t * 9) * 0.3 * wave;
    var left = 0.4 + Math.max(up * 2.0, Math.min(1, teddy.press * 2) * 1.5);
    ctx.save();
    ctx.translate(L.teddy.x, L.teddy.y - jump);
    ctx.scale(TEDDY_S, TEDDY_S);
    ctx.rotate(Math.sin(teddy.wig * 16) * 0.14 * teddy.wig);
    ctx.translate(0, -83);
    disc(ctx, -46, 56, 27, '#a66a31'); disc(ctx, 46, 56, 27, '#a66a31');
    disc(ctx, -46, 60, 13, pale); disc(ctx, 46, 60, 13, pale);
    arm(ctx, -44, -40, left, fur);
    arm(ctx, 44, -40, right, fur);
    oval(ctx, 0, -6, 62, 72, fur); oval(ctx, 0, 4, 38, 46, pale);
    disc(ctx, -40, -152, 21, fur); disc(ctx, 40, -152, 21, fur);
    disc(ctx, -40, -152, 10, pale); disc(ctx, 40, -152, 10, pale);
    disc(ctx, 0, -112, 54, fur);
    oval(ctx, 0, -96, 25, 19, '#f3d5a8');
    oval(ctx, 0, -104, 9, 6, dark);
    disc(ctx, -20, -122, 6.5, dark); disc(ctx, 20, -122, 6.5, dark);
    disc(ctx, -18, -124, 2, '#fff'); disc(ctx, 22, -124, 2, '#fff');
    ctx.strokeStyle = dark; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, -98, 10, 0.25, Math.PI - 0.25); ctx.stroke();
    // his space helmet
    disc(ctx, 0, -118, 82, 'rgba(190,225,255,0.13)');
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, -118, 82, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, -118, 68, -2.5, -1.9); ctx.stroke();
    ctx.restore();
  }

  // ---------- drawing: the colour boxes ----------
  // a box with a face, so it is plain to see when it is upside down
  function boxSprite() {
    return toy.sprite('box', 180, 204, function (g) {
      var grad = g.createLinearGradient(0, 34, 0, 190);
      grad.addColorStop(0, '#9a7dff'); grad.addColorStop(1, '#5a3fc4');
      g.fillStyle = '#3d2a8c';
      g.fillRect(26, 184, 34, 18); g.fillRect(120, 184, 34, 18);             // feet
      g.fillStyle = '#c9c4e6'; g.fillRect(72, 12, 36, 26);                  // neck under the lamp
      toy.rrect(g, 10, 34, 160, 156, 24);
      g.fillStyle = grad; g.fill();
      g.strokeStyle = '#3d2a8c'; g.lineWidth = 4; g.stroke();
      toy.rrect(g, 20, 42, 140, 16, 8);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fill();
      toy.rrect(g, 30, 68, 120, 100, 26);                                   // the face
      g.fillStyle = '#f1ecff'; g.fill();
      g.fillStyle = '#2c1f6b';
      g.beginPath(); g.arc(66, 104, 10, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(114, 104, 10, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(69, 100, 3.5, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(117, 100, 3.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,120,150,0.6)';
      g.beginPath(); g.arc(50, 128, 9, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(130, 128, 9, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#2c1f6b'; g.lineWidth = 6; g.lineCap = 'round';
      g.beginPath(); g.arc(90, 122, 24, 0.35, Math.PI - 0.35); g.stroke();
    });
  }
  // two arrows going round the box: "tap me and I turn over"
  function flipArrows(ctx, x, y, t) {
    var n, a0, a1, r = 104, hx, hy;
    ctx.strokeStyle = GOLD; ctx.fillStyle = GOLD; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (n = 0; n < 2; n++) {
      a0 = t * 1.3 + n * Math.PI; a1 = a0 + 0.95;
      ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.stroke();
      hx = x + Math.cos(a1) * r; hy = y + Math.sin(a1) * r;
      ctx.save();
      ctx.translate(hx, hy); ctx.rotate(a1 + Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-6, -13); ctx.lineTo(-6, 13); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  function drawBox(ctx, box, t) {
    var c = centre(box), can = canFlip(box);
    var ask = box === me && herTurn() && (phase === 'open' || phase === 'flip');
    var hop = Math.abs(Math.sin(box.hop * Math.PI * 2)) * 12 * box.hop + (ask ? Math.abs(Math.sin(t * 4)) * 6 : 0);
    var x = c.x + Math.sin(t * 42) * 6 * box.shake, y = c.y - hop, at = lampAt(box);
    var lx = at.x + x - c.x, ly = at.y - hop, lr = LAMP_R * (1 + box.pop * 0.3), s = box.lamp, n, a;
    if (ask && phase === 'flip') toy.glow(ctx, x, y, 160 + 10 * Math.sin(t * 5), GOLD, 0.7);
    ctx.save();
    ctx.translate(x, y); ctx.rotate(box.turn);
    ctx.drawImage(boxSprite(), -90, -112, 180, 204);
    ctx.restore();
    if (can) {
      ctx.globalAlpha = mode === 'free' ? 0.75 : 1;
      flipArrows(ctx, x, y, box === me ? t : -t);
      ctx.globalAlpha = 1;
    }
    // the lamp
    if (s === 'off') {
      toy.ball(ctx, lx, ly, lr, '#4c5788');
    } else if (s === 'wait') {
      ask = ask && phase === 'open';
      toy.glow(ctx, lx, ly, (ask ? 92 : 70) + 9 * Math.sin(t * 6), ask ? GOLD : '#ffffff', ask ? 0.9 : 0.6);
      if (ask) {                                   // her turn to open it: a ring that beats
        ctx.strokeStyle = GOLD; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(lx, ly, lr + 12 + 5 * Math.sin(t * 6), 0, Math.PI * 2); ctx.stroke();
      }
      toy.ball(ctx, lx, ly, lr, '#f2f4ff');
      toy.text(ctx, '?', lx, ly + 2, 40, '#39437a');
      for (n = 0; n < 3; n++) {
        a = t * 2.4 + n * 2.1;
        sparkle(ctx, lx + Math.cos(a) * 48, ly + Math.sin(a) * 40, 6 + 2 * Math.sin(t * 7 + n), '#fff');
      }
    } else {
      toy.glow(ctx, lx, ly, 104 + 8 * Math.sin(t * 5), LAMP[s], 0.9);
      toy.ball(ctx, lx, ly, lr, LAMP[s]);
    }
  }

  // ---------- drawing: the twin maker and the twins ----------
  function drawMaker(ctx, t) {
    var m = L.maker, ready = !toy.busy() && (mode === 'free' || phase === 'idle');
    var q = maker.squash, k = 1 + 0.22 * Math.sin(q * 9) * q + (ready ? 0.05 * Math.sin(t * 4.5) : 0), n, a;
    var s = toy.sprite('maker', 160, 160, function (g) {
      var grad = g.createRadialGradient(70, 62, 6, 80, 80, 78), i, ang, r;
      grad.addColorStop(0, '#fffbd0'); grad.addColorStop(0.5, '#ffd23f'); grad.addColorStop(1, '#f59a1b');
      g.beginPath();
      for (i = 0; i < 10; i++) {
        ang = -Math.PI / 2 + i * Math.PI / 5; r = i % 2 ? 40 : 70;
        g.lineTo(80 + Math.cos(ang) * r, 80 + Math.sin(ang) * r);
      }
      g.closePath();
      g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#f59a1b'; g.stroke();
      g.fillStyle = grad; g.fill();
    });
    toy.glow(ctx, m.x, m.y, ready ? 132 + 12 * Math.sin(t * 4.5) : 100, GOLD, ready ? 0.85 : 0.35);
    ctx.save();
    ctx.translate(m.x, m.y); ctx.rotate(Math.sin(t * 0.9) * 0.1); ctx.scale(k, k);
    ctx.drawImage(s, -80, -80, 160, 160);
    disc(ctx, -15, -2, 6, '#5a3410'); disc(ctx, 15, -2, 6, '#5a3410');
    disc(ctx, -13, -4, 2, '#fff'); disc(ctx, 17, -4, 2, '#fff');
    disc(ctx, -27, 10, 6, 'rgba(255,120,120,0.55)'); disc(ctx, 27, 10, 6, 'rgba(255,120,120,0.55)');
    if (q > 0.3) disc(ctx, 0, 14, 7, '#5a3410');
    else {
      ctx.strokeStyle = '#5a3410'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 8, 11, 0.3, Math.PI - 0.3); ctx.stroke();
    }
    ctx.restore();
    for (n = 0; n < 3; n++) {
      a = t * 1.1 + n * 2.09;
      sparkle(ctx, m.x + Math.cos(a) * 94, m.y + Math.sin(a) * 62, 7 + 3 * Math.sin(t * 5 + n * 2), '#fff');
    }
  }
  function along(from, to, k) {
    var mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2 - 70, u = 1 - k;
    return { x: u * u * from.x + 2 * u * k * mx + k * k * to.x, y: u * u * from.y + 2 * u * k * my + k * k * to.y };
  }
  // both twins look exactly the same: a white sparkle with "?", whichever way they go
  function drawPairs(ctx, t) {
    var i, n, j, to, p, k;
    for (i = 0; i < pairs.length; i++) {
      for (n = 0; n < 2; n++) {
        to = lampAt(n ? ted : me);
        for (j = 4; j >= 1; j--) {
          k = pairs[i].k - j * 0.045;
          if (k <= 0) continue;
          p = along(L.maker, to, k);
          toy.glow(ctx, p.x, p.y, 30 - j * 4, j % 2 ? '#ffe9a8' : '#ffffff', 0.8 - j * 0.14);
        }
        p = along(L.maker, to, pairs[i].k);
        toy.glow(ctx, p.x, p.y, 34 + 4 * Math.sin(t * 20), '#ffffff', 0.85);
        toy.ball(ctx, p.x, p.y, 14, '#f2f4ff');
        toy.text(ctx, '?', p.x, p.y + 1, 19, '#39437a');
        sparkle(ctx, p.x + Math.cos(t * 9 + n) * 22, p.y + Math.sin(t * 9 + n) * 22, 5, '#fff');
      }
    }
  }

  // ---------- drawing: the frame of pairs ----------
  // one cell for every pair still to make in this stage; in stage 2 a tick or a cross for her guess goes under it
  function drawFrame(ctx) {
    var marks = stage === 1, i, x, r, k;
    var x0 = L.frame.x - (ROUNDS - 1) * CELL / 2, y = L.frame.y;
    toy.rrect(ctx, x0 - 38, y - 34, (ROUNDS - 1) * CELL + 76, marks ? 106 : 68, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill();
    for (i = 0; i < ROUNDS; i++) {
      x = x0 + i * CELL;
      r = results[i];
      if (r) {
        k = 1 + r.pop * 0.35;
        pairDisc(ctx, x, y, 21 * k, r.a, r.b);
        if (marks && r.ok !== null) mark(ctx, x, y + 46, 13 * k, r.ok);
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.stroke();
        if (marks) { ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y + 46, 11, 0, Math.PI * 2); ctx.stroke(); }
      }
    }
  }

  // ---------- drawing: the choice buttons ----------
  function drawChoice(ctx, t) {
    var i, b, k, dim, r = BTN_R, live = choice.picked < 0 && !toy.busy();
    for (i = 0; i < 2; i++) {
      b = choice.btns[i];
      dim = choice.picked >= 0 && choice.picked !== i;
      k = toy.ease.outBack(choice.k) * (1 + b.pop * 0.15) * (live ? 1 + 0.05 * Math.sin(t * 5 + i * 1.5) : 1);
      ctx.save();
      ctx.translate(b.x, b.y); ctx.scale(k, k);
      ctx.globalAlpha = dim ? 0.3 : 1;
      if (live) toy.glow(ctx, 0, 0, r * 1.9, LAMP[b.val], 0.7);
      disc(ctx, 0, 0, r + 6, '#fff');
      toy.ball(ctx, 0, 0, r, LAMP[b.val]);
      if (choice.picked === i) {
        ctx.strokeStyle = GOLD; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(0, 0, r + 12, 0, Math.PI * 2); ctx.stroke();
        // was her guess right? a tick or a cross, no words
        if (choice.mark) mark(ctx, r * 0.8, -r * 0.8, 24 * (1 + choice.markPop * 0.5), choice.mark === 'ok');
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  toy.draw(function (ctx, t, dt) {
    update(t, dt);
    drawEarth(ctx, t);
    drawMoon(ctx);
    drawTeddy(ctx, t);
    drawBox(ctx, me, t);
    drawBox(ctx, ted, t);
    drawMaker(ctx, t);
    if (mode === 'learn') drawFrame(ctx);
    drawPairs(ctx, t);
    if (choice) drawChoice(ctx, t);
  });

  toy.onStart(restart);
}());
