/* Magic Twins: quantum entanglement as a toy. A twin maker in the sky sends one sparkling twin to her
 * colour box on Earth and one to Teddy's box on the Moon. Built on shared/toy.js (read its header first).
 * All words are in text.js.
 *
 * The model is an ideal polarisation-entangled photon pair (state Phi+). With her dial at angle a and
 * Teddy's at angle b: her lamp is red or blue, 50/50; Teddy's lamp MATCHES hers with probability
 * cos^2(a - b). Dials snap to 0 (straight up), 45 (half way), 90 (sideways) and, by dragging, 135.
 *
 * Science honesty (keep it this way): a twin shows "?" until its box is opened; nothing is ever drawn
 * travelling between the boxes when one is opened; the words never say one box tells or changes the other.
 * Two things are tidied so a six-year-old can read the result; free play uses plain random numbers:
 *   stage 4: the ten pairs are a shuffled set with 4 to 6 matches, so "about half" shows;
 *   stage 2: once she has guessed her own colour right four times, the next guesses miss
 *            (a lucky 5 or 6 out of 6 would contradict "nobody can guess their own colour").
 */
(function () {
  'use strict';

  var T = window.GAME_TEXT.en, UI = T.ui, SAY = T.narration, PROMPTS = T.stages;
  var toy = window.createToy({ title: UI.title, emoji: '✨', stars: 4, sky: drawSky, portrait: true });

  var LAMP = { r: '#ff4a3d', b: '#2f8dff' };
  var ROUNDS = [3, 6, 5, 10];                  // pairs to make in each stage
  var LINE = ['same', 'own', 'cross', 'half'];
  var CYCLE = [0, 45, 90];                     // a tap on a dial goes to the next of these
  var DIAL_R = 54, RIM = 46, LAMP_UP = 124, LAMP_R = 34, BTN_R = 46, PANEL_W = 184, PANEL_H = 128;
  var TEDDY_S = 0.6, PILE = 16;
  var GOLD = '#ffd84d';

  var P_MAKE = PROMPTS[0].prompts[0], P_OPEN = PROMPTS[0].prompts[1], P_TED = PROMPTS[0].prompts[2];
  var P_MORE = PROMPTS[0].prompts[3], P_OWN = PROMPTS[1].prompts[1];
  var P_SIDE = PROMPTS[2].prompts[0], P_WILL = PROMPTS[2].prompts[1];
  var P_HALF = PROMPTS[3].prompts[0], P_TEN = PROMPTS[3].prompts[1], P_FREE = PROMPTS[4].prompts[0];

  // ---------- state ----------
  var L = {};                        // layout, filled in by layout()
  var mode = 'learn';                // 'learn' | 'free'
  var stage = 0, round = 0;
  // 'idle' make twins | 'fly' | 'guessOwn' | 'open' | 'guessTed' | 'show' (our animation) | 'turn' | 'predict' | 'done'
  var phase = 'idle';
  var me = newBox(), ted = newBox();
  var mine = null, guess = null, predict = null;
  var script = [];                   // stage 4: which of the ten pairs match
  var tally = { m: 0, d: 0, ok: 0, no: 0 };
  var bump = { m: 0, d: 0, ok: 0, no: 0 };
  var results = [];                  // this stage's pairs, for the frame: { a: 'r', b: 'b' }
  var pairs = [], flying = [];
  var choice = null;                 // the buttons on show: { kind, k, picked, btns: [{ x, y, val, pop }] }
  var turning = null;                // a dial under her finger
  var slip = { x: 0, y: 0 };         // where a finger that slid went down
  var maker = { squash: 0 }, teddy = { wave: 0, cheer: 0, press: 0, wig: 0, next: 3 };
  var earthPop = 0, moonPop = 0, broom = 0;
  var now = 0, lastSpawn = -1;
  var specks = [], twinkles = [];

  function newBox() {
    return { dial: { pos: 0, show: 0, wob: 0, pop: 0 }, lamp: 'off', pop: 0, hop: 0, shake: 0 };
  }
  (function () {
    var i;
    for (i = 0; i < 60; i++) specks.push({ x: Math.random(), y: Math.random(), s: 1 + Math.random() * 2, a: Math.random() * 6 });
    for (i = 0; i < 9; i++) twinkles.push({ x: Math.random(), y: Math.random() * 0.8, s: 5 + Math.random() * 6, a: Math.random() * 6 });
  }());

  function layout() {
    var s = toy.safe(), bottom = Math.min(s.y + s.h, toy.H - 110), py;
    if (toy.portrait) {
      L.me = { x: 170, y: 720 }; L.ted = { x: 540, y: 420 };
      L.earth = { x: 120, y: 1035, r: 250 }; L.moon = { x: 620, y: 668, r: 175 };
      L.teddy = { x: 688, y: 509 };
      L.maker = { x: 300, y: 472 };
      L.bowls = [{ x: 190, y: 165 }, { x: 578, y: 165 }]; L.frame = { x: 384, y: 165 };
      L.tedBtn = [{ x: 565, y: 625 }, { x: 680, y: 625 }];
      L.ownBtn = [{ x: 318, y: 748 }, { x: 420, y: 748 }];
      L.pred = [{ x: 118, y: 318 }, { x: 318, y: 318 }];
      L.rw = { x: 18, y: 262 };
      L.house = { x: 290, y: 858, a: 0.72 };
    } else {
      py = Math.min(565, bottom - PANEL_H / 2 - 8);
      L.me = { x: 200, y: 420 }; L.ted = { x: 790, y: 240 };
      L.earth = { x: 150, y: 715, r: 240 }; L.moon = { x: 860, y: 490, r: 172 };
      L.teddy = { x: 940, y: 336 };
      L.maker = { x: 480, y: 335 };
      L.bowls = [{ x: 300, y: 165 }, { x: 605, y: 165 }]; L.frame = { x: 452, y: 165 };
      L.tedBtn = [{ x: 800, y: 445 }, { x: 910, y: 445 }];
      L.ownBtn = [{ x: 350, y: 470 }, { x: 455, y: 470 }];
      L.pred = [{ x: 420, y: py }, { x: 620, y: py }];
      L.rw = { x: 18, y: 84 };
      L.house = { x: 322, y: 548, a: 0.76 };
    }
    L.broom = { x: L.frame.x, y: L.frame.y - 8 };
  }
  toy.onResize(layout);

  function drop(list, item) {
    var at = list.indexOf(item);
    if (at >= 0) list.splice(at, 1);
  }
  function dist(x, y, p) { return Math.sqrt((x - p.x) * (x - p.x) + (y - p.y) * (y - p.y)); }
  function other(c) { return c === 'r' ? 'b' : 'r'; }
  function centre(box) { return box === me ? L.me : L.ted; }
  function lampAt(box) { var c = centre(box); return { x: c.x, y: c.y - LAMP_UP }; }
  function inBox(c, x, y) { return Math.abs(x - c.x) < 92 && y > c.y - LAMP_UP - LAMP_R - 12 && y < c.y + 96; }
  function angleAt(c, x, y) { return Math.atan2(x - c.x, c.y - y) * 180 / Math.PI; }
  function rim(c, deg) {
    var a = deg * Math.PI / 180;
    return { x: c.x + Math.sin(a) * RIM, y: c.y - Math.cos(a) * RIM };
  }
  function bounceOut(k) {
    if (k < 0.6) return (k / 0.6) * (k / 0.6);
    var u = (k - 0.8) / 0.2;
    return 1 - 0.14 * (1 - u * u);
  }
  // she is expected to do something now (a wrong touch counts as a miss only then)
  function herTurn() {
    return mode === 'learn' && !toy.busy() && (phase === 'idle' || phase === 'open' || phase === 'guessOwn' ||
      phase === 'guessTed' || phase === 'turn' || phase === 'predict');
  }
  function wrong() { if (herTurn()) toy.miss(); }
  function unlocked(box) {
    if (mode === 'free') return true;
    return box === me && phase === 'turn' && !toy.busy();
  }

  // ---------- the twins ----------
  function matchChance() {
    var c = Math.cos((me.dial.pos - ted.dial.pos) * Math.PI / 180);
    return Math.round(c * c * 1e6) / 1e6;
  }
  function decide() {
    if (mode === 'learn' && stage === 3) return script[round];
    return Math.random() < matchChance();
  }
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
  function slot(kind, i) {
    var b, row, col;
    if (kind === 'ok' || kind === 'no') return { x: L.rw.x + 30 + Math.min(i, 5) * 27, y: L.rw.y + (kind === 'ok' ? 54 : 124) };
    b = L.bowls[kind === 'm' ? 0 : 1];
    i = Math.min(i, PILE - 1);
    row = Math.floor(i / 4); col = i % 4;
    return { x: b.x + (col - 1.5) * 27 + (row % 2 ? 5 : -5), y: b.y - 9 - row * 20 };
  }
  function dropToken(kind, done) {
    var from = lampAt(me), ahead = 0, i;
    for (i = 0; i < flying.length; i++) if (flying[i].kind === kind) ahead++;
    var tk = { kind: kind, k: 0, x0: from.x, y0: from.y, at: tally[kind] + ahead };     // the place it will land in
    flying.push(tk);
    toy.tween(kind === 'ok' || kind === 'no' ? 380 : 300, function (k) { tk.k = k; }, function () {
      if (flying.indexOf(tk) < 0) return;                // the broom got it first
      drop(flying, tk);
      tally[kind]++;
      bump[kind] = 1;
      if (done) done();
    }, toy.ease.linear);
  }
  function scoreMatch(same, a, b, done) {
    dropToken(same ? 'm' : 'd', function () {
      var n = same ? tally.m : tally.d, to = L.bowls[same ? 0 : 1];
      results.push({ a: a, b: b });
      toy.burst(to.x, to.y - 20, { count: 5, size: 7, speed: 150, colors: same ? ['#ff7aa8', '#ffffff'] : ['#8fe06a', '#ffffff'] });
      // counting out loud, except in stage 2 where the voice is busy with her own guess
      if (!(mode === 'learn' && stage === 1)) toy.say(SAY[(same ? 'm' : 'd') + n] || SAY[same ? 'match' : 'differ']);
      if (done) done();
    });
  }
  // one whole quick round: fly, both lamps come on together, a token drops
  function fastRound() {
    if (mode === 'learn') me.lamp = ted.lamp = 'off';
    spawnPair(340, function () {
      var a = Math.random() < 0.5 ? 'r' : 'b', same = decide(), b = same ? a : other(a);
      light(me, a); light(ted, b);
      if (mode === 'learn') endRound(same, a, b);
      else scoreMatch(same, a, b, null);
    });
  }

  // ---------- the lesson ----------
  function startRound() {
    me.lamp = ted.lamp = 'off';
    mine = guess = null;
    choice = null;
    if (stage === 3) { phase = 'show'; fastRound(); return; }
    phase = 'fly';
    spawnPair(450, function () {
      me.lamp = ted.lamp = 'wait';
      me.pop = ted.pop = 1;
      if (stage === 1) { phase = 'guessOwn'; toy.prompt(P_OWN); showChoice('own'); }
      else { phase = 'open'; toy.prompt(P_OPEN); }
    });
  }
  function openMine() {
    var ok, at = lampAt(me);
    mine = Math.random() < 0.5 ? 'r' : 'b';
    if (stage === 1 && tally.ok >= 4) mine = other(guess);        // see the note at the top of this file
    light(me, mine);
    if (stage === 0) { phase = 'guessTed'; toy.prompt(P_TED); showChoice('ted'); return; }
    phase = 'show';
    if (stage === 1) {
      ok = guess === mine;
      dropToken(ok ? 'ok' : 'no');
      toy.say(ok ? SAY.right : SAY.wrong);
      if (ok) toy.burst(at.x, at.y, { count: 12, size: 10 });
      else me.shake = 0.6;
    }
    toy.after(300, openTed);
  }
  function openTed() {
    var same = decide(), his = same ? mine : other(mine), at = lampAt(ted);
    light(ted, his);
    if (stage === 0) {
      if (guess === his) { teddy.cheer = 1; toy.burst(at.x, at.y, { count: 14, size: 11 }); }
      else teddy.wig = 1;
    }
    endRound(same, mine, his);
  }
  // Both lamps are lit. She may make the next pair straight away while this one's token drops;
  // only the last pair of a stage waits for its token, so the count is complete before the "why".
  function endRound(same, a, b) {
    round++;
    if (round >= ROUNDS[stage]) {
      phase = 'show';
      toy.after(150, function () { scoreMatch(same, a, b, complete); });
      return;
    }
    scoreMatch(same, a, b, null);
    phase = 'idle';
    if (stage === 3) toy.progress();
    else toy.prompt(P_MORE);
  }
  function complete() {
    var b = L.bowls[stage === 2 ? 1 : 0];
    phase = 'done';
    choice = null;
    toy.star(stage);
    toy.burst(L.maker.x, L.maker.y, { count: 24, speed: 420, size: 13 });
    toy.burst(b.x, b.y - 20, { count: 12, speed: 300, size: 10 });
    if (stage !== 2 || predict === 'd') teddy.cheer = 1;
    if (stage === 3) {
      toy.explain(SAY.half);
      toy.explain(SAY.linked, function () { toy.next(UI.next, nextStage); });
    } else {
      toy.explain(SAY[LINE[stage]], function () { toy.next(UI.next, nextStage); });
    }
  }
  function clearTally() {
    tally = { m: 0, d: 0, ok: 0, no: 0 };
    results = [];
    flying = [];
  }
  function startStage(n) {
    var i, j, swap, hits;
    stage = n; round = 0;
    mine = guess = predict = null;
    choice = null;
    me.lamp = ted.lamp = 'off';
    clearTally();
    toy.stage(n);
    if (n === 3) {
      hits = 4 + Math.floor(Math.random() * 3);          // 4, 5 or 6 of the ten match
      script = [];
      for (i = 0; i < 10; i++) script.push(i < hits);
      for (i = 9; i > 0; i--) {
        j = Math.floor(Math.random() * (i + 1));
        swap = script[i]; script[i] = script[j]; script[j] = swap;
      }
    }
    if (n < 2) { phase = 'idle'; toy.prompt(n ? P_MORE : P_MAKE); return; }
    phase = 'turn';
    toy.prompt(n === 2 ? P_SIDE : P_HALF);
    turned();                                            // she may have it there already
  }
  function nextStage() {
    if (stage < 3) { startStage(stage + 1); return; }
    toy.finale(UI.finaleTitle, UI.finaleText, { again: restart, play: startFree });
  }
  function restart() {
    mode = 'learn';
    pairs = [];
    me.dial.pos = ted.dial.pos = 0;
    startStage(0);
  }
  function startFree() {
    mode = 'free'; phase = 'free';
    choice = null; predict = null;
    me.lamp = ted.lamp = 'off';
    clearTally();
    toy.stage(4);
    toy.prompt(P_FREE);
  }
  function sweep() {
    var i;
    broom = 1;
    for (i = 0; i < 2; i++) toy.burst(L.bowls[i].x, L.bowls[i].y - 20, { count: 8, size: 8, speed: 220 });
    if (tally.m + tally.d > 0) toy.say(SAY.clean);
    clearTally();
    toy.progress();
  }

  // ---------- dials ----------
  // In the lesson her dial only turns when the card asks for it; the step is done when it points the right way.
  function turned() {
    var pos = me.dial.pos, at = L.me;
    if (mode !== 'learn' || phase !== 'turn') return;
    if (stage === 2 ? pos !== 90 : (pos !== 45 && pos !== 135)) { toy.progress(); return; }
    toy.burst(at.x, at.y, { count: 12, size: 10, speed: 260 });
    if (stage === 2) { phase = 'predict'; toy.prompt(P_WILL); showChoice('pred'); }
    else { phase = 'idle'; toy.prompt(P_TEN); }
  }
  function setDial(box, pos) {
    box.dial.pos = pos;
    box.dial.pop = 1;
    if (mode === 'free') toy.progress();
    else turned();
  }

  // ---------- choices: red or blue, match or no match ----------
  function showChoice(kind) {
    var at = kind === 'ted' ? L.tedBtn : kind === 'own' ? L.ownBtn : L.pred;
    var vals = kind === 'pred' ? ['m', 'd'] : ['r', 'b'];
    choice = { kind: kind, k: 0, picked: -1, btns: [
      { x: at[0].x, y: at[0].y, val: vals[0], pop: 0 }, { x: at[1].x, y: at[1].y, val: vals[1], pop: 0 }] };
  }
  function buttonAt(x, y) {
    var i, b;
    if (!choice || choice.k < 0.5) return -1;
    for (i = 0; i < 2; i++) {
      b = choice.btns[i];
      if (choice.kind === 'pred' ? (Math.abs(x - b.x) < PANEL_W / 2 + 6 && Math.abs(y - b.y) < PANEL_H / 2 + 6) : dist(x, y, b) < BTN_R + 10) return i;
    }
    return -1;
  }
  function pick(i) {
    var b = choice.btns[i], made = choice;
    b.pop = 1;
    if (toy.busy() || choice.picked >= 0) return;
    if (choice.kind === 'ted' && phase === 'guessTed') {
      choice.picked = i; guess = b.val; phase = 'show';
      teddy.press = 1;
      toy.after(300, openTed);
    } else if (choice.kind === 'own' && phase === 'guessOwn') {
      choice.picked = i; guess = b.val; phase = 'open';
      toy.prompt(P_OPEN);
    } else if (choice.kind === 'pred' && phase === 'predict') {
      choice.picked = i; predict = b.val; phase = 'show';
      bump[b.val] = 1;
      toy.after(400, function () {
        if (choice === made) choice = null;
        phase = 'idle';
        toy.prompt(P_MORE);
      });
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
  function tapBox(box, x, y) {
    var c = centre(box), onDial = dist(x, y, c) < DIAL_R + 10, at;
    if (onDial && unlocked(box)) {
      at = CYCLE.indexOf(box.dial.pos);
      setDial(box, CYCLE[(at + 1) % CYCLE.length]);
      return;
    }
    if (box === me && phase === 'open' && mode === 'learn' && !toy.busy()) { openMine(); return; }
    box.hop = 1;
    if (onDial) box.dial.wob = 1;
    if (box === ted) teddy.wig = 1;
    if (herTurn()) { box.shake = 1; toy.miss(); }
  }
  function tap(x, y) {
    var i = buttonAt(x, y), b;
    if (i >= 0) { pick(i); return; }
    if (mode === 'free' && dist(x, y, L.broom) < 52) { sweep(); return; }
    if (dist(x, y, L.maker) < 84) { tapMaker(); return; }
    if (inBox(L.me, x, y)) { tapBox(me, x, y); return; }
    if (inBox(L.ted, x, y)) { tapBox(ted, x, y); return; }
    if (Math.abs(x - L.teddy.x) < 56 && y < L.teddy.y + 10 && y > L.teddy.y - 170) { teddy.wave = 1; teddy.cheer = 1; return; }
    for (i = 0; i < 2; i++) {
      b = L.bowls[i];
      if (Math.abs(x - b.x) < 80 && y > b.y - 84 && y < b.y + 78) {
        bump[i ? 'd' : 'm'] = 1;
        if (tally[i ? 'd' : 'm'] > 0) toy.say(SAY[(i ? 'd' : 'm') + tally[i ? 'd' : 'm']] || SAY[i ? 'differ' : 'match']);
        return;
      }
    }
    if (dist(x, y, L.moon) < L.moon.r) { moonPop = 1; toy.burst(x, y, { count: 5, size: 7, colors: ['#e9e6d8', '#ffffff'] }); return; }
    if (dist(x, y, L.earth) < L.earth.r) { earthPop = 1; toy.burst(x, y, { count: 5, size: 7, colors: ['#7fd4ff', '#8fe06a'] }); return; }
    toy.burst(x, y, { count: 4, size: 7 });
  }
  toy.onTap(tap);
  toy.onDrag({
    start: function (x, y) {
      var box = dist(x, y, L.me) < DIAL_R + 18 ? me : dist(x, y, L.ted) < DIAL_R + 18 ? ted : null;
      turning = null;
      slip = { x: x, y: y };
      // a dial that may turn follows her finger; a locked one gives a little; anything else is a wobbly tap
      if (box && (unlocked(box) || !(box === me && phase === 'open'))) {
        turning = { box: box, c: centre(box), grab: angleAt(centre(box), x, y), base: box.dial.show, free: unlocked(box) };
      }
      return true;
    },
    move: function (x, y) {
      if (!turning) return;
      var d = angleAt(turning.c, x, y) - turning.grab;
      while (d > 180) d -= 360;
      while (d < -180) d += 360;
      if (!turning.free) d = Math.max(-22, Math.min(22, d * 0.4));     // locked: it gives a little, then springs back
      turning.box.dial.show = turning.base + d;
    },
    end: function (x, y) {
      var tr = turning, a, pos;
      turning = null;
      if (!tr) {
        if (dist(x, y, slip) < 70) tap(slip.x, slip.y);          // her finger slid a little: still a tap
        return;
      }
      if (!tr.free || !unlocked(tr.box)) {
        tr.box.dial.wob = 1;
        if (herTurn()) { tr.box.shake = 1; toy.miss(); }
        return;
      }
      a = ((tr.box.dial.show % 180) + 180) % 180;
      pos = Math.round(a / 45) * 45;
      if (pos === 180) pos = 0;
      if (pos === tr.box.dial.pos && dist(x, y, slip) < 40) tap(slip.x, slip.y);     // hardly moved: a tap on the dial
      else setDial(tr.box, pos);
    }
  });

  // Where the hand should point.
  toy.hint(function () {
    var i, from, to, at;
    if (mode !== 'learn') return null;
    if (phase === 'idle') return { x: L.maker.x, y: L.maker.y };
    if (phase === 'open') { at = lampAt(me); return { x: at.x, y: at.y }; }
    if (phase === 'turn') {
      if (turning) return null;
      from = rim(L.me, me.dial.pos); to = rim(L.me, stage === 2 ? 90 : 45);
      return { x: from.x, y: from.y, toX: to.x, toY: to.y };
    }
    if (!choice || choice.k < 1 || choice.picked >= 0) return null;
    if (phase === 'guessTed') i = choice.btns[0].val === mine ? 0 : 1;      // Teddy's will match hers
    else if (phase === 'guessOwn') i = round % 2;                           // nobody knows: either one
    else if (phase === 'predict') i = 1;
    else return null;
    return { x: choice.btns[i].x, y: choice.btns[i].y };
  });
  toy.debug(function () {
    return { mode: mode, stage: stage, phase: phase, round: round, me: me.dial.pos, ted: ted.dial.pos,
      lamps: me.lamp + ted.lamp, m: tally.m, d: tally.d, ok: tally.ok, no: tally.no, predict: predict };
  });

  // ---------- simulation ----------
  function settle(box, dt) {
    var d = box.dial, diff;
    if (!(turning && turning.box === box)) {
      diff = ((d.pos - d.show) % 180 + 270) % 180 - 90;          // the short way round: stripes look the same every 180
      d.show += diff * Math.min(1, dt * 14);
    }
    d.wob = Math.max(0, d.wob - dt * 2.5);
    d.pop = Math.max(0, d.pop - dt * 4);
    box.pop = Math.max(0, box.pop - dt * 3.5);
    box.hop = Math.max(0, box.hop - dt * 3);
    box.shake = Math.max(0, box.shake - dt * 3);
  }
  function update(t, dt) {
    var key, i;
    now = t;
    settle(me, dt); settle(ted, dt);
    for (key in bump) if (bump.hasOwnProperty(key)) bump[key] = Math.max(0, bump[key] - dt * 3);
    maker.squash = Math.max(0, maker.squash - dt * 3);
    teddy.cheer = Math.max(0, teddy.cheer - dt * 0.9);
    teddy.press = Math.max(0, teddy.press - dt * 1.6);
    teddy.wig = Math.max(0, teddy.wig - dt * 1.6);
    teddy.wave = Math.max(0, teddy.wave - dt * 0.6);
    if (t > teddy.next) { teddy.next = t + 5 + Math.random() * 3; teddy.wave = 1; }      // he waves now and then
    earthPop = Math.max(0, earthPop - dt * 2.5);
    moonPop = Math.max(0, moonPop - dt * 2.5);
    broom = Math.max(0, broom - dt * 2.2);
    if (choice) {
      choice.k = Math.min(1, choice.k + dt * 6);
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
  function berry(ctx, x, y, r) {
    toy.ball(ctx, x, y + r * 0.1, r, '#f03e7a');
    poly(ctx, [x - r * 0.75, y - r * 0.75, x, y - r * 0.5, x + r * 0.75, y - r * 0.75, x + r * 0.3, y - r * 1.05, x, y - r * 1.3, x - r * 0.3, y - r * 1.05], '#4bbf5a');
  }
  function leaf(ctx, x, y, r) {
    oval(ctx, x, y, r * 1.2, r * 0.7, '#8be35a', -1.05);
    ctx.strokeStyle = '#3f9e3a'; ctx.lineWidth = Math.max(1.5, r * 0.16); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - r * 0.55, y + r * 0.95); ctx.lineTo(x + r * 0.5, y - r * 0.9); ctx.stroke();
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
  function token(ctx, kind, x, y, r) {
    if (kind === 'm') berry(ctx, x, y, r);
    else if (kind === 'd') leaf(ctx, x, y, r);
    else mark(ctx, x, y, r * 0.85, kind === 'ok');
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
      g.fillStyle = '#2c1f6b';
      g.beginPath(); g.arc(90, 112, 63, 0, Math.PI * 2); g.fill();          // the plate behind the dial
      g.fillStyle = '#ffe17d';
      g.beginPath(); g.arc(26, 174, 5, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(154, 174, 5, 0, Math.PI * 2); g.fill();
    });
  }
  function dialSprite() {
    return toy.sprite('dial', 116, 116, function (g) {
      var n;
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(58, 58, 56, 0, Math.PI * 2); g.fill();
      g.save();
      g.beginPath(); g.arc(58, 58, 49, 0, Math.PI * 2); g.clip();
      g.fillStyle = '#fff3c4'; g.fillRect(0, 0, 116, 116);
      g.fillStyle = '#27358f';
      for (n = -1; n <= 1; n++) g.fillRect(58 + n * 30 - 8, 0, 16, 116);     // three bold stripes: straight up at 0
      g.restore();
    });
  }
  function turnArrows(ctx, c, t) {
    var n, a0, a1, r = DIAL_R + 20, hx, hy;
    ctx.strokeStyle = GOLD; ctx.fillStyle = GOLD; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (n = 0; n < 2; n++) {
      a0 = t * 1.3 + n * Math.PI; a1 = a0 + 0.95;
      ctx.beginPath(); ctx.arc(c.x, c.y, r, a0, a1); ctx.stroke();
      hx = c.x + Math.cos(a1) * r; hy = c.y + Math.sin(a1) * r;
      ctx.save();
      ctx.translate(hx, hy); ctx.rotate(a1 + Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-5, -11); ctx.lineTo(-5, 11); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  function drawBox(ctx, box, t) {
    var c = centre(box), d = box.dial, can = unlocked(box);
    var ask = box === me && herTurn() && (phase === 'open' || phase === 'turn');
    var hop = Math.abs(Math.sin(box.hop * Math.PI * 2)) * 12 * box.hop + (ask && phase === 'open' ? Math.abs(Math.sin(t * 4)) * 6 : 0);
    var x = c.x + Math.sin(t * 42) * 6 * box.shake, y = c.y - hop;
    var lx = x, ly = y - LAMP_UP, lr = LAMP_R * (1 + box.pop * 0.3), s = box.lamp, n, a, k;
    if (ask && phase === 'turn') toy.glow(ctx, x, y, 118 + 8 * Math.sin(t * 5), GOLD, 0.6);
    ctx.drawImage(boxSprite(), x - 90, y - 112, 180, 204);
    // the dial
    k = 1 + d.pop * 0.14;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((d.show + Math.sin(d.wob * 20) * 14 * d.wob) * Math.PI / 180);
    ctx.scale(k, k);
    ctx.drawImage(dialSprite(), -58, -58, 116, 116);
    ctx.restore();
    if (can && !(turning && turning.box === box)) {
      ctx.globalAlpha = mode === 'free' ? 0.8 : 1;
      turnArrows(ctx, { x: x, y: y }, box === me ? t : -t);
      ctx.globalAlpha = 1;
    }
    // the lamp
    if (s === 'off') {
      toy.ball(ctx, lx, ly, lr, '#4c5788');
    } else if (s === 'wait') {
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

  // ---------- drawing: bowls, the frame, right and wrong ----------
  function pairIcon(ctx, x, y, same) {
    disc(ctx, x - 9, y, 8, '#fff');
    if (same) disc(ctx, x + 9, y, 8, '#fff');
    else {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x + 9, y, 7, 0, Math.PI * 2); ctx.stroke();
    }
  }
  function drawBowl(ctx, i, t) {
    var kind = i ? 'd' : 'm', b = L.bowls[i], n = tally[kind], shown = Math.min(n, PILE), j, p;
    var color = i ? '#a78bfa' : '#ffb14a', label = i ? UI.noMatch : UI.match, chosen = predict === kind;
    var lift = Math.abs(Math.sin(bump[kind] * Math.PI * 2)) * 8 * bump[kind], y = b.y - lift, w, tx;
    if (chosen) toy.glow(ctx, b.x, b.y + 10, 120, GOLD, 0.45 + 0.15 * Math.sin(t * 4));
    oval(ctx, b.x, y, 70, 12, toy.shade(color, -0.45));
    for (j = 0; j < shown; j++) {
      p = slot(kind, j);
      token(ctx, kind, p.x, p.y - lift * (1 + (j % 3) * 0.5), 13);
    }
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(b.x - 70, y);
    ctx.bezierCurveTo(b.x - 64, y + 62, b.x + 64, y + 62, b.x + 70, y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = toy.shade(color, 0.45); ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(b.x - 68, y + 1); ctx.lineTo(b.x + 68, y + 1); ctx.stroke();
    toy.text(ctx, String(n), b.x, y + 23, 34 * (1 + bump[kind] * 0.25), '#fff');
    ctx.font = '800 23px "Avenir Next", "Helvetica Neue", Arial, sans-serif';
    w = ctx.measureText(label).width; tx = b.x + 16;
    pairIcon(ctx, tx - w / 2 - 24, b.y + 66, !i);
    toy.text(ctx, label, tx, b.y + 67, 23, chosen ? GOLD : '#fff');
  }
  // one cell for every pair still to make in this stage
  function drawFrame(ctx) {
    var total = ROUNDS[stage], cols = total <= 5 ? total : total / 2, rows = total / cols, i, x, y, r;
    var x0 = L.frame.x - (cols - 1) * 15, y0 = L.frame.y - (rows - 1) * 15 + (rows === 1 ? 0 : -2);
    toy.rrect(ctx, x0 - 22, y0 - 22, (cols - 1) * 30 + 44, (rows - 1) * 30 + 44, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill();
    for (i = 0; i < total; i++) {
      x = x0 + (i % cols) * 30; y = y0 + Math.floor(i / cols) * 30;
      r = results[i];
      if (r) pairDisc(ctx, x, y, 11, r.a, r.b);
      else {
        ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }
  function drawRightWrong(ctx) {
    var x = L.rw.x, y = L.rw.y, i, j, kind, n, p, yy;
    toy.rrect(ctx, x, y, 196, 150, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill();
    for (i = 0; i < 2; i++) {
      kind = i ? 'no' : 'ok'; n = tally[kind]; yy = y + 26 + i * 70;
      mark(ctx, x + 30, yy, 14 * (1 + bump[kind] * 0.3), !i);
      toy.text(ctx, i ? UI.wrong : UI.right, x + 54, yy + 1, 24, '#fff', { align: 'left' });
      toy.text(ctx, String(n), x + 172, yy + 1, 30 * (1 + bump[kind] * 0.25), '#fff');
      for (j = 0; j < 6; j++) {
        p = slot(kind, j);
        if (j < n) disc(ctx, p.x, p.y, 9, i ? '#ff9a3c' : '#3ccf6e');
        else {
          ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
  }
  function drawFlying(ctx) {
    var i, tk, to, k, x, y;
    for (i = 0; i < flying.length; i++) {
      tk = flying[i]; to = slot(tk.kind, tk.at);
      if (tk.kind === 'ok' || tk.kind === 'no') {
        k = toy.ease.inOut(tk.k);
        x = tk.x0 + (to.x - tk.x0) * k; y = tk.y0 + (to.y - tk.y0) * k - Math.sin(k * Math.PI) * 40;
        token(ctx, tk.kind, x, y, 14);
      } else {
        // match and no-match tokens drop in from above their bowl, with a bounce
        token(ctx, tk.kind, to.x, to.y - 150 * (1 - bounceOut(tk.k)), 13);
      }
    }
  }
  function drawBroom(ctx, t) {
    var b = L.broom, swing = Math.sin(broom * 12) * 0.5 * broom + Math.sin(t * 2) * 0.05;
    disc(ctx, b.x, b.y, 44, 'rgba(255,255,255,0.14)');
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(b.x, b.y, 44, 0, Math.PI * 2); ctx.stroke();
    ctx.save();
    ctx.translate(b.x, b.y); ctx.rotate(0.6 + swing);
    ctx.fillStyle = '#c98b4a'; ctx.fillRect(-4, -34, 8, 40);
    poly(ctx, [-9, 4, 9, 4, 19, 32, -19, 32], '#ffd84d');
    ctx.fillStyle = '#e0563f'; ctx.fillRect(-10, 2, 20, 7);
    ctx.strokeStyle = '#d9a520'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-5, 12); ctx.lineTo(-9, 30); ctx.moveTo(0, 12); ctx.lineTo(0, 30); ctx.moveTo(5, 12); ctx.lineTo(9, 30); ctx.stroke();
    ctx.restore();
  }

  // ---------- drawing: the choice buttons ----------
  function drawChoice(ctx, t) {
    var i, b, k, dim, r, x, y, w = PANEL_W, h = PANEL_H, live = choice.picked < 0 && !toy.busy();
    for (i = 0; i < 2; i++) {
      b = choice.btns[i];
      dim = choice.picked >= 0 && choice.picked !== i;
      k = toy.ease.outBack(choice.k) * (1 + b.pop * 0.15) * (live ? 1 + 0.05 * Math.sin(t * 5 + i * 1.5) : 1);
      ctx.save();
      ctx.translate(b.x, b.y); ctx.scale(k, k);
      ctx.globalAlpha = dim ? 0.3 : 1;
      if (choice.kind === 'pred') {
        if (live) toy.glow(ctx, 0, 0, 130, GOLD, 0.35);
        toy.rrect(ctx, -w / 2, -h / 2, w, h, 26);
        ctx.fillStyle = b.val === 'm' ? '#ffb14a' : '#a78bfa'; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = choice.picked === i ? 7 : 4; ctx.stroke();
        toy.ball(ctx, -30, -20, 24, LAMP.r); toy.ball(ctx, 30, -20, 24, b.val === 'm' ? LAMP.r : LAMP.b);
        x = -w / 2 + 22; y = -h / 2 + 20;
        token(ctx, b.val, x, y, 11);
        toy.text(ctx, b.val === 'm' ? UI.match : UI.noMatch, 0, 36, 27, '#fff');
      } else {
        r = BTN_R;
        if (live) toy.glow(ctx, 0, 0, r * 1.9, LAMP[b.val], 0.7);
        disc(ctx, 0, 0, r + 6, '#fff');
        toy.ball(ctx, 0, 0, r, LAMP[b.val]);
        if (choice.picked === i) {
          ctx.strokeStyle = GOLD; ctx.lineWidth = 7;
          ctx.beginPath(); ctx.arc(0, 0, r + 12, 0, Math.PI * 2); ctx.stroke();
        }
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
    drawBowl(ctx, 0, t);
    drawBowl(ctx, 1, t);
    if (mode === 'free') drawBroom(ctx, t);
    else drawFrame(ctx);
    if (mode === 'learn' && stage === 1) drawRightWrong(ctx);
    drawPairs(ctx, t);
    if (choice) drawChoice(ctx, t);
    drawFlying(ctx);
  });

  toy.onStart(restart);
}());
