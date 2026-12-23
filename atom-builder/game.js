/* Atom Builder: she builds hydrogen, helium, carbon and oxygen out of protons, neutrons and electrons.
 * Built on shared/toy.js (read its header first). All words are in text.js.
 *
 * How the lesson is written: each step is a GOAL (how many of each piece), not a required order of taps.
 * Any touch changes the atom; the step is done when the counts match. Wrong pieces are never a dead end:
 * the card flashes and she can tap the piece to take it back out.
 */
(function () {
  'use strict';

  var T = window.GAME_TEXT.en, UI = T.ui, SAY = T.narration, PROMPTS = T.stages;
  var toy = window.createToy({ title: UI.title, emoji: '⚛️', stars: 5, sky: drawSky, portrait: true });

  var KINDS = [
    { type: 'p', color: '#ef4a3c', sign: '+', max: 10 },
    { type: 'n', color: '#93a7c4', sign: '', max: 12 },
    { type: 'e', color: '#35dcff', sign: '-', max: 10 }
  ];
  var KIND = { p: KINDS[0], n: KINDS[1], e: KINDS[2] };
  var TYPES = ['p', 'n', 'e'];
  // fewest and most neutrons that sit calmly with 1..10 protons
  var STABLE = [null, [0, 1], [1, 2], [3, 4], [5, 5], [5, 6], [6, 7], [7, 8], [8, 10], [10, 10], [10, 12]];
  var FREE_STARTS = [[1, 0, 1], [1, 1, 1], [2, 2, 2], [3, 4, 3], [4, 5, 4], [5, 6, 5], [2, 1, 1], [3, 3, 2]];
  var RING = [118, 192], RING_SPEED = [1.5, -0.95];
  var BIN_W = 250, BIN_H = 165;

  // Stage 0 is the zoom from a balloon down to one atom. Stages 1..4 are goals.
  var STAGES = [
    null,
    { steps: [
      { prompt: PROMPTS[1].prompts[0], goal: { p: 1 } },
      { prompt: PROMPTS[1].prompts[1], goal: { p: 1, n: 0, e: 1 }, line: 'hydrogen' }] },
    { steps: [
      { prompt: PROMPTS[2].prompts[0], goal: { p: 2 }, pushLine: 'push' },   // the second proton is pushed out
      { prompt: PROMPTS[2].prompts[1], goal: { n: 2 } },
      { prompt: PROMPTS[2].prompts[2], goal: { p: 2, n: 2 }, line: 'hold' },
      { prompt: PROMPTS[2].prompts[3], goal: { p: 2, n: 2, e: 2 }, line: 'helium' }] },
    { target: 6, steps: [{ prompt: PROMPTS[3].prompts[0], goal: { p: 6, n: 6, e: 6 }, line: 'carbon' }] },
    { target: 8, steps: [{ prompt: PROMPTS[4].prompts[0], goal: { p: 8, n: 8, e: 8 }, line: 'oxygen' }] }
  ];
  var FREE_PROMPT = PROMPTS[5].prompts[0];

  // ---------- state ----------
  var L = {};                        // layout, filled in by layout()
  var mode = 'zoom';                 // 'zoom' | 'build' | 'free'
  var stage = 0, step = 0, target = 0;
  var stageDone = false;             // goal reached: the atom is locked until Next
  var scripted = false;              // a little scene is playing: touches only make things wiggle
  var pushTold = false, heavierTold = false;
  var cnt = { p: 0, n: 0, e: 0 };
  var nuc = [], els = [], ghosts = [];
  var yaw = 0.4, pitch = 0.3, vyaw = 0.35, vpitch = 0, spinning = null;
  var ballSize = 30, wobble = 0, pushing = null;
  var ringPhase = [0, 0];
  var trayK = 0, bins = [{ bounce: 0, nope: 0 }, { bounce: 0, nope: 0 }, { bounce: 0, nope: 0 }];
  var drag = null;                   // a piece being dragged out of a bin
  var badge = null, balloonUp = null, tilt = 0;
  var zoom = { phase: 0, k: 0, balls: [], focus: null, pop: 0, teddy: 0 };
  var specks = [];

  (function () {
    for (var i = 0; i < 46; i++) specks.push({ x: Math.random(), y: Math.random(), s: 1 + Math.random() * 2, a: Math.random() * 6 });
  }());

  function layout() {
    var i;
    L.bins = [];
    if (toy.portrait) {
      L.cx = 384; L.cy = 405;
      for (i = 0; i < 3; i++) L.bins.push({ x: 4 + i * 255, y: 668 });
      L.badge = { x: 104, y: 150 }; L.note = { x: 384, y: 636 }; L.bal = { x: 655, y: 150 };
    } else {
      L.cx = 375; L.cy = 345;
      for (i = 0; i < 3; i++) L.bins.push({ x: 756, y: 80 + i * 176 });
      L.badge = { x: 100, y: 160 }; L.note = { x: 400, y: 104 }; L.bal = { x: 118, y: 560 };
    }
    L.balloon = { x: L.cx + 95, y: L.cy - 95 };
    L.teddy = { x: L.cx - 95, y: L.cy + 150 };
  }
  toy.onResize(layout);

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function curStep() { return STAGES[stage].steps[step]; }
  function locked() { return scripted || stageDone || toy.busy() || trayK < 1; }
  function met(goal) {
    for (var i = 0; i < 3; i++) if (goal[TYPES[i]] != null && cnt[TYPES[i]] !== goal[TYPES[i]]) return false;
    return true;
  }
  function binBall(type) {
    var b = L.bins[TYPES.indexOf(type)];
    return { x: b.x + 62, y: b.y + 60 };
  }
  function binAt(x, y) {
    if (trayK < 1) return -1;
    for (var i = 0; i < 3; i++) {
      if (x >= L.bins[i].x && x <= L.bins[i].x + BIN_W && y >= L.bins[i].y && y <= L.bins[i].y + BIN_H) return i;
    }
    return -1;
  }
  function calm() {
    var s = STABLE[cnt.p];
    if (!s) return 0;
    if (cnt.n < s[0]) return -1;                         // too few neutrons
    if (cnt.n > s[1]) return mode === 'free' ? 1 : 0;    // too many (only pointed out in free play)
    return 0;
  }

  // ---------- pieces come and go ----------
  // A new piece flies in from (fromX, fromY); with no start point it is simply there.
  function spawn(type, fromX, fromY) {
    var obj = { type: type, pop: 0, sx: L.cx, sy: L.cy, sr: 16, sz: 0, fly: null };
    if (type === 'e') {
      obj.ang = null; obj.r = RING[els.length < 2 ? 0 : 1];
      els.push(obj);
    } else {
      var far = 0, i, a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u);
      for (i = 0; i < nuc.length; i++) far = Math.max(far, Math.sqrt(nuc[i].x * nuc[i].x + nuc[i].y * nuc[i].y + nuc[i].z * nuc[i].z));
      far = nuc.length ? far + ballSize : 0.5;
      obj.x = Math.cos(a) * s * far; obj.y = Math.sin(a) * s * far; obj.z = u * far;
      nuc.push(obj);
    }
    cnt[type]++;
    if (fromX == null) return obj;
    obj.fly = { x: fromX, y: fromY, k: 0 };
    toy.tween(380, function (k) { obj.fly.k = k; }, function () {
      obj.fly = null;
      obj.pop = 1;
      toy.burst(obj.sx, obj.sy, { count: 5, size: 7, speed: 150, colors: [KIND[type].color, '#ffffff'] });
    });
    return obj;
  }
  function unspawn(obj) {
    var list = obj.type === 'e' ? els : nuc, at = list.indexOf(obj), to = binBall(obj.type);
    if (at < 0) return;
    list.splice(at, 1);
    cnt[obj.type]--;
    var g = { type: obj.type, x0: obj.sx, y0: obj.sy, x1: to.x, y1: to.y, k: 0, r: obj.sr };
    ghosts.push(g);
    toy.tween(360, function (k) { g.k = k; }, function () {
      ghosts.splice(ghosts.indexOf(g), 1);
      bins[TYPES.indexOf(obj.type)].bounce = 1;
    });
  }
  function userAdd(type, fromX, fromY) {
    var i = TYPES.indexOf(type);
    if (locked()) { bins[i].nope = 1; return; }
    if (cnt[type] >= KIND[type].max) { bins[i].nope = 1; toy.miss(); return; }
    bins[i].bounce = 1;
    changed(type, 1, spawn(type, fromX, fromY));
  }
  function userRemove(obj) {
    if (locked()) { obj.pop = 1; return; }
    unspawn(obj);
    changed(obj.type, -1, null);
  }
  function sayCount(type) {
    if (cnt[type] > 0) toy.say(SAY[type + cnt[type]]);
  }

  // ---------- the lesson ----------
  function changed(type, delta, obj) {
    if (mode === 'free') { freeChanged(type); return; }
    // Two protons alone never stay together: with no neutron the new one is pushed straight out.
    if (delta > 0 && type === 'p' && cnt.p >= 2 && cnt.n === 0) { pushOut(obj); return; }
    var goal = curStep().goal, want = goal[type];
    if (met(goal)) { completeStep(); return; }
    var good = want == null ? delta < 0 : (delta > 0 ? cnt[type] <= want : cnt[type] >= want);
    if (good) toy.progress();
    else {
      toy.miss();
      bins[TYPES.indexOf(type)].nope = 1;
    }
    sayCount(type);
  }
  function startStep() {
    toy.prompt(curStep().prompt);
    if (met(curStep().goal)) completeStep();      // she got there already while experimenting
  }
  function nextStep() { step++; startStep(); }
  function completeStep() {
    var st = curStep();
    if (step < STAGES[stage].steps.length - 1) {
      if (st.line) toy.explain(SAY[st.line], nextStep);
      else nextStep();
      return;
    }
    stageDone = true;
    toy.star(stage);
    toy.burst(L.cx, L.cy, { count: 26, speed: 420, size: 13 });
    showBadge(cnt.p);
    if (stage === 2) floatBalloon();
    toy.explain(SAY[st.line], function () { toy.next(UI.next, nextStage); });
  }
  function pushOut(obj) {
    var other = null, i;
    for (i = 0; i < nuc.length; i++) if (nuc[i].type === 'p' && nuc[i] !== obj) other = nuc[i];
    scripted = true;
    toy.after(400, function () { pushing = { a: obj, b: other, next: 0 }; });
    toy.after(1350, function () {
      pushing = null;
      toy.burst(obj.sx, obj.sy, { count: 8, size: 8, colors: ['#ffd84d', '#ffffff'] });
      unspawn(obj);
      toy.after(450, function () {
        scripted = false;
        if (curStep().pushLine && !pushTold) {
          pushTold = true;
          toy.explain(SAY[curStep().pushLine], nextStep);
        } else {
          toy.miss();
        }
      });
    });
  }
  function startStage(n) {
    stage = n; step = 0; stageDone = false; badge = null;
    target = STAGES[n].target || 0;
    toy.stage(n);
    if (n !== 1) { startStep(); return; }
    // The atom she zoomed into comes apart: its pieces fly to the tray, ready to build with.
    scripted = true;
    toy.tween(500, function (k) { trayK = k; }, function () {
      var all = nuc.concat(els);
      all.forEach(function (obj, i) { toy.after(i * 130, function () { unspawn(obj); }); });
      toy.after(all.length * 130 + 450, function () { scripted = false; startStep(); });
    }, toy.ease.out);
  }
  function nextStage() {
    if (stage < 4) { startStage(stage + 1); return; }
    toy.finale(UI.finaleTitle, UI.finaleText, { again: restart, play: startFree });
  }
  function restart() {
    mode = 'zoom'; stage = 0; step = 0; target = 0;
    stageDone = scripted = pushTold = false;
    nuc = []; els = []; ghosts = []; cnt = { p: 0, n: 0, e: 0 };
    badge = null; trayK = 0; pushing = null; drag = null;
    zoom.phase = 0; zoom.k = 0;
    toy.stage(0);
    toy.prompt(PROMPTS[0].prompts[0]);
  }

  // ---------- free play ----------
  function setAtom(want, done) {
    scripted = true;
    var old = nuc.concat(els), n = 0;
    old.forEach(function (obj) { unspawn(obj); });
    TYPES.forEach(function (type, t) {
      for (var i = 0; i < want[t]; i++) {
        (function (delay) {
          toy.after(delay, function () { var from = binBall(type); spawn(type, from.x, from.y); });
        }(400 + n * 110));
        n++;
      }
    });
    toy.after(400 + n * 110 + 420, function () { scripted = false; if (done) done(); });
  }
  function startFree() {
    var pick;
    mode = 'free'; stageDone = false; target = 0; heavierTold = false;
    toy.stage(5);
    toy.prompt(FREE_PROMPT);
    do { pick = FREE_STARTS[Math.floor(Math.random() * FREE_STARTS.length)]; } while (pick[0] === cnt.p);
    badge = null;
    setAtom(pick, function () { showBadge(cnt.p); });
  }
  function freeChanged(type) {
    showBadge(cnt.p);
    if (cnt.p === 1 && cnt.n === 1 && type === 'n' && !heavierTold) {
      heavierTold = true;
      toy.say(SAY.heavier);
    } else {
      sayCount(type);
    }
  }

  // ---------- rewards ----------
  function showBadge(el) {
    if (el < 1 || el > 10) { badge = null; return; }
    if (badge && badge.el === el) return;
    var b = badge = { el: el, k: 0 };
    toy.tween(450, function (k) { b.k = k; }, null, toy.ease.outBack);
  }
  function floatBalloon() {
    var b = balloonUp = { k: 0 };
    toy.tween(3600, function (k) { b.k = k; }, function () { if (balloonUp === b) balloonUp = null; }, toy.ease.linear);
  }

  // ---------- stage 0: balloon -> tiny balls -> one atom ----------
  function zoomTap(x, y) {
    var dx, dy, i, best = null, bd = 1e9, d;
    if (scripted) return;
    if (zoom.phase === 0) {
      dx = x - L.balloon.x; dy = (y - L.balloon.y) / 1.18;
      if (dx * dx + dy * dy > 110 * 110) {
        dx = x - L.teddy.x; dy = y - (L.teddy.y - 60);
        if (dx * dx + dy * dy < 120 * 120) zoom.teddy = 1;
        else toy.burst(x, y, { count: 4, size: 7 });
        toy.miss();
        return;
      }
      scripted = true;
      zoom.pop = 1;
      zoom.balls = [];
      for (i = 0; i < 26; i++) {
        d = Math.random() * Math.PI * 2;
        zoom.balls.push({ x: 60 + Math.random() * (toy.W - 120), y: 110 + Math.random() * (toy.H - 330),
          vx: Math.cos(d) * (40 + Math.random() * 50), vy: Math.sin(d) * (40 + Math.random() * 50),
          r: 15 + Math.random() * 9, pop: 0 });
      }
      zoom.phase = 'to1';
      toy.tween(1100, function (k) { zoom.k = k; }, function () {
        zoom.phase = 1; scripted = false;
        toy.prompt(PROMPTS[0].prompts[1]);
      });
      return;
    }
    if (zoom.phase !== 1) return;
    for (i = 0; i < zoom.balls.length; i++) {
      dx = zoom.balls[i].x - x; dy = zoom.balls[i].y - y; d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = zoom.balls[i]; }
    }
    scripted = true;
    best.pop = 1;
    zoom.focus = best;
    // this is a helium atom, like the ones inside the balloon
    nuc = []; els = []; cnt = { p: 0, n: 0, e: 0 };
    [['p', 2], ['n', 2], ['e', 2]].forEach(function (pair) {
      for (var j = 0; j < pair[1]; j++) spawn(pair[0]);
    });
    zoom.phase = 'to2';
    toy.tween(1300, function (k) { zoom.k = k; }, function () {
      mode = 'build'; stageDone = true; scripted = false;
      toy.star(0);
      toy.burst(L.cx, L.cy, { count: 22, speed: 400, size: 13 });
      toy.explain(SAY.atoms, function () { toy.next(UI.next, nextStage); });
    });
  }
  function zoomHint() {
    if (zoom.phase === 0) return { x: L.balloon.x, y: L.balloon.y };
    if (zoom.phase === 1 && zoom.balls.length) return { x: zoom.balls[0].x, y: zoom.balls[0].y };
    return null;
  }

  // ---------- touches ----------
  function particleAt(x, y) {
    var i, b, dx, dy, best = null, bd = 42 * 42, d;
    var order = nuc.slice().sort(function (a, c) { return c.sz - a.sz; });   // front first
    for (i = 0; i < order.length; i++) {
      b = order[i];
      if (b.fly) continue;
      dx = b.sx - x; dy = b.sy - y;
      if (dx * dx + dy * dy < (b.sr + 8) * (b.sr + 8)) return b;
    }
    for (i = 0; i < els.length; i++) {
      b = els[i];
      if (b.fly) continue;
      dx = b.sx - x; dy = b.sy - y; d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  toy.onTap(function (x, y) {
    if (mode === 'zoom') { zoomTap(x, y); return; }
    var i = binAt(x, y), from, hit;
    if (i >= 0) {
      from = binBall(TYPES[i]);
      userAdd(TYPES[i], from.x, from.y);
      return;
    }
    hit = particleAt(x, y);
    if (hit) userRemove(hit);
    else toy.burst(x, y, { count: 4, size: 7 });
  });
  toy.onDrag({
    start: function (x, y) {
      if (mode === 'zoom') return false;
      var i = binAt(x, y), dx = x - L.cx, dy = y - L.cy;
      if (i >= 0) {
        if (locked()) { bins[i].nope = 1; return false; }
        drag = { type: TYPES[i], x: x, y: y };
        return true;
      }
      if (dx * dx + dy * dy < (RING[1] + 40) * (RING[1] + 40)) {
        spinning = { x: x, y: y };
        return true;
      }
      return false;
    },
    move: function (x, y) {
      if (drag) { drag.x = x; drag.y = y; return; }
      if (!spinning) return;
      vyaw = (x - spinning.x) * 0.6; vpitch = (y - spinning.y) * 0.6;
      yaw += (x - spinning.x) * 0.012; pitch += (y - spinning.y) * 0.012;
      spinning.x = x; spinning.y = y;
    },
    end: function (x, y) {
      spinning = null;
      if (!drag) return;
      var type = drag.type, from = binBall(type);
      drag = null;
      // wherever she lets go, the piece goes in (a wobbly tap on a bin still counts)
      if (binAt(x, y) >= 0) userAdd(type, from.x, from.y);
      else userAdd(type, x, y - 34);
    }
  });

  // Where the hand should point: the first count that does not match the goal.
  toy.hint(function () {
    var i, type, want, from, k, b;
    if (mode === 'zoom') return scripted ? null : zoomHint();
    if (mode === 'free' || locked()) return null;
    var goal = curStep().goal;
    for (i = 0; i < 3; i++) {
      type = TYPES[i]; want = goal[type];
      if (want == null || cnt[type] === want) continue;
      if (cnt[type] < want) { from = binBall(type); return { x: from.x, y: from.y }; }
      var list = type === 'e' ? els : nuc;
      for (k = list.length - 1; k >= 0; k--) {
        b = list[k];
        if (b.type === type && !b.fly && particleAt(b.sx, b.sy) === b) return { x: b.sx, y: b.sy };
      }
      // the one to take out is hidden behind the others: spin the middle to find it
      return { x: L.cx - 70, y: L.cy, toX: L.cx + 70, toY: L.cy };
    }
    return null;
  });
  toy.debug(function () {
    return { mode: mode, stage: stage, step: step, p: cnt.p, n: cnt.n, e: cnt.e, scripted: scripted,
      stageDone: stageDone, zoom: zoom.phase, badge: badge ? badge.el : 0 };
  });

  // ---------- simulation ----------
  function update(t, dt) {
    var i, j, a, b, dx, dy, dz, d, D, push, iter, n = nuc.length;
    var size = n <= 4 ? 30 : Math.max(20, 30 - (n - 4) * 0.6);
    ballSize += (size - ballSize) * Math.min(1, dt * 8);
    wobble += ((calm() !== 0 ? 1 : 0) - wobble) * Math.min(1, dt * 5);

    // nucleus: every ball is pulled to the middle and the balls push each other apart
    D = ballSize * 1.8;
    for (i = 0; i < n; i++) {
      a = nuc[i];
      push = Math.min(1, dt * 5);
      a.x -= a.x * push; a.y -= a.y * push; a.z -= a.z * push;
      if (wobble > 0.02) {
        a.x += (Math.random() - 0.5) * wobble * 5; a.y += (Math.random() - 0.5) * wobble * 5;
      }
      a.pop = Math.max(0, a.pop - dt * 4);
    }
    if (pushing && pushing.b) {
      a = pushing.a; b = pushing.b;
      dx = a.x - b.x; dy = a.y - b.y; dz = a.z - b.z;
      d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      push = 200 * dt / d;
      a.x += dx * push + (Math.random() - 0.5) * 7; a.y += dy * push + (Math.random() - 0.5) * 7; a.z += dz * push;
      b.x -= dx * push + (Math.random() - 0.5) * 7; b.y -= dy * push + (Math.random() - 0.5) * 7; b.z -= dz * push;
      if (t > pushing.next) {
        pushing.next = t + 0.16;
        toy.burst((a.sx + b.sx) / 2, (a.sy + b.sy) / 2, { count: 3, size: 7, speed: 170, colors: ['#ffd84d', '#ffffff'] });
      }
    }
    for (iter = 0; iter < 2; iter++) {
      for (i = 0; i < n; i++) {
        for (j = i + 1; j < n; j++) {
          a = nuc[i]; b = nuc[j];
          dx = b.x - a.x; dy = b.y - a.y; dz = b.z - a.z;
          d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d >= D) continue;
          if (d < 0.01) { dx = 0.5 - Math.random(); dy = 0.5 - Math.random(); dz = 0.5 - Math.random(); d = 1; }
          push = (D - d) * 0.3 / d;
          a.x -= dx * push; a.y -= dy * push; a.z -= dz * push;
          b.x += dx * push; b.y += dy * push; b.z += dz * push;
        }
      }
    }

    // spin: she can throw it round; it drifts back to a slow turn
    if (!spinning) {
      vyaw += (0.35 - vyaw) * Math.min(1, dt * 1.5);
      vpitch += (0 - vpitch) * Math.min(1, dt * 1.5);
      yaw += vyaw * dt; pitch += vpitch * dt;
    }
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var sway = Math.sin(t * 19) * 3 * wobble, X, Y, Z, z1, persp;
    for (i = 0; i < n; i++) {
      a = nuc[i];
      X = a.x * cy + a.z * sy; z1 = -a.x * sy + a.z * cy;
      Y = a.y * cp - z1 * sp; Z = a.y * sp + z1 * cp;
      persp = 1 + Z / 700;
      a.sx = L.cx + X * persp + sway; a.sy = L.cy + Y * persp; a.sz = Z;
      a.sr = ballSize * persp * (1 + a.pop * 0.3);
    }

    // electrons: spread evenly round their cloud ring, two on the inner ring and the rest outside
    ringPhase[0] += RING_SPEED[0] * dt; ringPhase[1] += RING_SPEED[1] * dt;
    var outer = Math.max(0, els.length - 2), inner = els.length - outer, ring, want, rr;
    for (i = 0; i < els.length; i++) {
      a = els[i];
      ring = i < 2 ? 0 : 1;
      want = ringPhase[ring] + (ring ? i - 2 : i) * Math.PI * 2 / (ring ? outer : inner);
      if (a.ang === null) a.ang = want;
      d = (want - a.ang) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      a.ang += d * Math.min(1, dt * 4);
      a.r += (RING[ring] - a.r) * Math.min(1, dt * 4);
      a.dir = RING_SPEED[ring] > 0 ? 1 : -1;
      rr = a.r + Math.sin(t * 2.1 + i * 1.7) * 6;
      a.sx = L.cx + Math.cos(a.ang) * rr; a.sy = L.cy + Math.sin(a.ang) * rr * 0.97;
      a.sr = 16 * (1 + a.pop * 0.5);
      a.pop = Math.max(0, a.pop - dt * 4);
    }
    for (i = 0; i < 3; i++) {
      bins[i].bounce = Math.max(0, bins[i].bounce - dt * 4);
      bins[i].nope = Math.max(0, bins[i].nope - dt * 3);
    }
    tilt += (Math.max(-0.4, Math.min(0.4, (cnt.p - cnt.e) * 0.1)) - tilt) * Math.min(1, dt * 5);
  }

  // ---------- drawing: small things ----------
  function sign(ctx, x, y, r, s) {
    if (!s) return;
    var w = r * 0.95, h = r * 0.26;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - w / 2, y - h / 2, w, h);
    if (s === '+') ctx.fillRect(x - h / 2, y - w / 2, h, w);
  }
  function piece(ctx, type, x, y, r) {
    if (type === 'e') toy.glow(ctx, x, y, r < 20 ? r * 2.4 : r * 1.5, KIND.e.color, 0.7);
    toy.ball(ctx, x, y, r, KIND[type].color);
    sign(ctx, x, y, r, KIND[type].sign);
  }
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
  function drawSky(ctx, t) {
    var v = toy.view(), i, s;
    var g = ctx.createLinearGradient(0, v.y, 0, v.y + v.h);
    g.addColorStop(0, '#0a0f3c'); g.addColorStop(1, '#1b2a7a');
    ctx.fillStyle = g;
    ctx.fillRect(v.x, v.y, v.w, v.h);
    ctx.fillStyle = '#fff';
    for (i = 0; i < specks.length; i++) {
      s = specks[i];
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t * 1.3 + s.a);
      ctx.fillRect(v.x + s.x * v.w, v.y + s.y * v.h, s.s, s.s);
    }
    ctx.globalAlpha = 1;
  }
  function balloon(ctx, x, y, r, color, stringTo) {
    if (stringTo) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(x, y + r * 1.2);
      ctx.quadraticCurveTo(x + r * 0.3, (y + r + stringTo.y) / 2, stringTo.x, stringTo.y);
      ctx.stroke();
    }
    poly(ctx, [x, y + r * 1.12, x - r * 0.14, y + r * 1.3, x + r * 0.14, y + r * 1.3], toy.shade(color, -0.25));
    ctx.save();
    ctx.translate(x, y); ctx.scale(1, 1.18);
    toy.ball(ctx, 0, 0, r, color);
    ctx.restore();
  }
  function teddy(ctx, x, y, wiggle) {
    var fur = '#b8793d', pale = '#e6b77f', dark = '#4a2c12';
    ctx.save();
    ctx.translate(x, y); ctx.rotate(Math.sin(wiggle * 14) * 0.12 * wiggle);
    disc(ctx, -46, 56, 27, '#a66a31'); disc(ctx, 46, 56, 27, '#a66a31');
    disc(ctx, -46, 60, 13, pale); disc(ctx, 46, 60, 13, pale);
    oval(ctx, -60, -22, 18, 36, fur, 0.5);
    oval(ctx, 60, -52, 18, 40, fur, 0.75);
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
    ctx.restore();
  }
  function gem(ctx, x, y, s, color) {
    poly(ctx, [x - s * 0.6, y - s * 0.6, x + s * 0.6, y - s * 0.6, x + s, y - s * 0.15, x, y + s * 0.85, x - s, y - s * 0.15], color);
    poly(ctx, [x - s * 0.6, y - s * 0.6, x + s * 0.6, y - s * 0.6, x + s * 0.35, y - s * 0.15, x - s * 0.35, y - s * 0.15], toy.shade(color, 0.45));
    poly(ctx, [x - s * 0.35, y - s * 0.15, x + s * 0.35, y - s * 0.15, x, y + s * 0.85], toy.shade(color, -0.2));
  }
  function cloud(ctx, x, y, s, color) {
    disc(ctx, x - 20 * s, y + 6 * s, 15 * s, color); disc(ctx, x, y - 6 * s, 21 * s, color);
    disc(ctx, x + 22 * s, y + 4 * s, 16 * s, color); oval(ctx, x, y + 12 * s, 34 * s, 11 * s, color);
  }
  // one tiny picture for each of the first ten elements
  function idea(ctx, el, x, y, t) {
    var i, a;
    if (el === 1) {
      toy.glow(ctx, x, y, 56, '#ffd84d', 0.9);
      ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (i = 0; i < 8; i++) {
        a = t * 0.6 + i * Math.PI / 4;
        ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 31, y + Math.sin(a) * 31);
        ctx.lineTo(x + Math.cos(a) * 42, y + Math.sin(a) * 42); ctx.stroke();
      }
      toy.ball(ctx, x, y, 25, '#ffc21f');
    } else if (el === 2) {
      balloon(ctx, x + Math.sin(t * 1.5) * 3, y - 10 + Math.sin(t * 2) * 3, 24, '#ef4a3c', { x: x, y: y + 44 });
    } else if (el === 3) {
      toy.text(ctx, '🔋', x, y + 2, 56, '#fff');
    } else if (el === 4) {
      gem(ctx, x, y, 32, '#35c878');
    } else if (el === 5) {
      oval(ctx, x, y + 2, 34, 26, '#86e04a');
      disc(ctx, x - 22, y + 22, 9, '#86e04a'); disc(ctx, x + 4, y + 28, 11, '#86e04a'); disc(ctx, x + 26, y + 20, 8, '#86e04a');
      disc(ctx, x - 11, y - 3, 7, '#fff'); disc(ctx, x + 11, y - 3, 7, '#fff');
      disc(ctx, x - 10, y - 2, 3.5, '#22301a'); disc(ctx, x + 12, y - 2, 3.5, '#22301a');
    } else if (el === 6) {
      ctx.save();
      ctx.translate(x - 10, y - 2); ctx.rotate(-0.8);
      ctx.fillStyle = '#ffcf33'; ctx.fillRect(-9, -30, 18, 46);
      ctx.fillStyle = '#ff8fa8'; ctx.fillRect(-9, -40, 18, 10);
      poly(ctx, [-9, 16, 9, 16, 0, 36], '#f3d5a8'); poly(ctx, [-4, 27, 4, 27, 0, 36], '#333');
      ctx.restore();
      gem(ctx, x + 22, y + 16, 17, '#8fe3ff');
    } else if (el === 7) {
      cloud(ctx, x, y - 6, 1, '#ffffff');
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (i = 0; i < 2; i++) {
        ctx.beginPath(); ctx.moveTo(x - 30 + i * 14, y + 24 + i * 11); ctx.lineTo(x + 14 + i * 14, y + 24 + i * 11); ctx.stroke();
      }
    } else if (el === 8) {
      for (i = 0; i < 3; i++) {
        a = (t * 0.5 + i / 3) % 1;
        ctx.globalAlpha *= 1 - a * 0.8;
        cloud(ctx, x - 26 + a * 52, y + 12 - a * 26, 0.35 + a * 0.6, '#dff6ff');
        ctx.globalAlpha /= 1 - a * 0.8;
      }
    } else if (el === 9) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(x - 24, y - 12);
      ctx.bezierCurveTo(x - 24, y - 36, x - 4, y - 28, x, y - 23);
      ctx.bezierCurveTo(x + 4, y - 28, x + 24, y - 36, x + 24, y - 12);
      ctx.bezierCurveTo(x + 24, y + 8, x + 17, y + 34, x + 11, y + 34);
      ctx.bezierCurveTo(x + 5, y + 34, x + 7, y + 10, x, y + 10);
      ctx.bezierCurveTo(x - 7, y + 10, x - 5, y + 34, x - 11, y + 34);
      ctx.bezierCurveTo(x - 17, y + 34, x - 24, y + 8, x - 24, y - 12);
      ctx.fill();
      disc(ctx, x - 8, y - 8, 3, '#273952'); disc(ctx, x + 8, y - 8, 3, '#273952');
    } else if (el === 10) {
      toy.glow(ctx, x, y, 54, '#ff7ad9', 0.6 + 0.3 * Math.sin(t * 5));
      toy.text(ctx, '💡', x, y + 2, 54, '#fff');
    }
  }

  // ---------- drawing: the atom ----------
  function ringSprite(R) {
    var S = R + 34;
    return toy.sprite('ring|' + R, S * 2, S * 2, function (g) {
      var grad = g.createRadialGradient(S, S, R - 32, S, S, R + 32);
      grad.addColorStop(0, toy.rgba(KIND.e.color, 0));
      grad.addColorStop(0.5, toy.rgba(KIND.e.color, 0.2));
      grad.addColorStop(1, toy.rgba(KIND.e.color, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, S * 2, S * 2);
    });
  }
  function drawAtom(ctx, t) {
    var i, k, S, b, x, y, ga = ctx.globalAlpha, order;
    for (i = 0; i < 2; i++) {
      k = 1 + 0.014 * Math.sin(t * 1.3 + i * 2);
      S = (RING[i] + 34) * k;
      ctx.globalAlpha = ga * ((i ? els.length > 2 : els.length > 0) ? 1 : 0.45);
      ctx.drawImage(ringSprite(RING[i]), L.cx - S, L.cy - S * 0.97, S * 2, S * 2 * 0.97);
    }
    ctx.globalAlpha = ga;
    toy.glow(ctx, L.cx, L.cy, 70 + nuc.length * 4, '#ffd0b0', 0.28);
    order = nuc.slice().sort(function (a, c) { return a.sz - c.sz; });
    for (i = 0; i < order.length; i++) {
      b = order[i];
      if (!b.fly) piece(ctx, b.type, b.sx, b.sy, b.sr);
    }
    for (i = 0; i < els.length; i++) {
      b = els[i];
      if (b.fly) continue;
      for (k = 3; k >= 1; k--) {             // a short tail, so it looks like it zips
        x = L.cx + Math.cos(b.ang - b.dir * k * 0.075) * b.r; y = L.cy + Math.sin(b.ang - b.dir * k * 0.075) * b.r * 0.97;
        toy.glow(ctx, x, y, 16 - k * 2, KIND.e.color, 0.5 - k * 0.12);
      }
      piece(ctx, 'e', b.sx, b.sy, b.sr);
    }
  }
  function drawFlying(ctx) {
    var i, b, g, k, all = nuc.concat(els);
    for (i = 0; i < all.length; i++) {
      b = all[i];
      if (!b.fly) continue;
      k = b.fly.k;
      piece(ctx, b.type, b.fly.x + (b.sx - b.fly.x) * k, b.fly.y + (b.sy - b.fly.y) * k - Math.sin(k * Math.PI) * 50,
        (b.type === 'e' ? 22 : 36) + (b.sr - (b.type === 'e' ? 22 : 36)) * k);
    }
    for (i = 0; i < ghosts.length; i++) {
      g = ghosts[i]; k = g.k;
      piece(ctx, g.type, g.x0 + (g.x1 - g.x0) * k, g.y0 + (g.y1 - g.y0) * k - Math.sin(k * Math.PI) * 50, g.r * (1 - k * 0.3));
    }
    if (drag) piece(ctx, drag.type, drag.x, drag.y - 34, drag.type === 'e' ? 24 : 36);
  }
  function drawBins(ctx, t) {
    var i, b, kind, c, x, y, sc, over, n, d, dx, dy, shake;
    for (i = 0; i < 3; i++) {
      b = L.bins[i]; kind = KINDS[i]; c = cnt[kind.type];
      x = b.x + (toy.portrait ? 0 : (1 - trayK) * 320);
      y = b.y + (toy.portrait ? (1 - trayK) * 420 : 0);
      shake = Math.sin(t * 40) * 6 * bins[i].nope;
      over = target > 0 && c > target;
      toy.rrect(ctx, x, y, BIN_W, BIN_H, 26);
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2.5; ctx.stroke();
      sc = 1 + bins[i].bounce * 0.22;
      piece(ctx, kind.type, x + 62 + shake, y + 60 + Math.sin(t * 2 + i * 2) * 3, 40 * sc);
      toy.text(ctx, UI.bins[kind.type], x + 62, y + 136, 23, '#fff');
      toy.text(ctx, String(c), x + 168 + (over ? Math.sin(t * 30) * 3 : 0), y + 64, 74, over ? '#ffb347' : '#fff');
      if (over) toy.text(ctx, UI.tooMany, x + BIN_W - 12, y + 16, 17, '#ffb347', { align: 'right' });
      else if (target) toy.text(ctx, UI.of + ' ' + target, x + BIN_W - 12, y + 22, 22, 'rgba(255,255,255,0.8)', { align: 'right' });
      n = Math.max(target, c);
      for (d = 0; d < n; d++) {
        dx = x + 130 + (d % 6) * 20; dy = y + 116 + Math.floor(d / 6) * 21;
        if (d < c) disc(ctx, dx, dy, 7.5, target && d >= target ? '#ffb347' : kind.color);
        else {
          ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(dx, dy, 6.5, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
  }
  function drawBadge(ctx, t) {
    if (!badge) return;
    var e = UI.elements[badge.el - 1], x = L.badge.x, y = L.badge.y, k = badge.k;
    ctx.save();
    ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y);
    disc(ctx, x, y, 60, 'rgba(255,255,255,0.14)');
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, 60, 0, Math.PI * 2); ctx.stroke();
    idea(ctx, badge.el, x, y, t);
    toy.rrect(ctx, x + 30, y - 70, 48, 40, 10);
    ctx.fillStyle = '#fff'; ctx.fill();
    toy.text(ctx, e.symbol, x + 54, y - 49, 24, '#273952');
    ctx.restore();
    toy.text(ctx, e.name, x, y + 84, 27, '#fff');
    toy.text(ctx, e.idea, x, y + 112, 18, 'rgba(255,255,255,0.85)', { weight: '700' });
  }
  function drawFreeInfo(ctx) {
    var x = L.badge.x, y = L.badge.y + (badge ? 146 : 0), bx = L.bal.x, by = L.bal.y, c = calm();
    // how heavy: the pieces in the middle
    toy.rrect(ctx, x - 78, y - 20, 156, 40, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
    toy.text(ctx, UI.weighs + ' ' + (cnt.p + cnt.n), x, y + 1, 24, '#ffe9a8');
    if (c) toy.text(ctx, c < 0 ? UI.more : UI.fewer, L.note.x, L.note.y, 26, '#ffd84d');
    // protons against electrons
    poly(ctx, [bx, by, bx - 16, by + 30, bx + 16, by + 30], 'rgba(255,255,255,0.5)');
    ctx.save();
    ctx.translate(bx, by); ctx.rotate(-tilt);
    toy.rrect(ctx, -78, -5, 156, 10, 5);
    ctx.fillStyle = '#fff'; ctx.fill();
    piece(ctx, 'p', -64, -22, 15); piece(ctx, 'e', 64, -22, 15);
    toy.text(ctx, String(cnt.p), -28, -22, 21, '#fff'); toy.text(ctx, String(cnt.e), 28, -22, 21, '#fff');
    ctx.restore();
    if (cnt.p === cnt.e && cnt.p > 0) toy.text(ctx, UI.balanced, bx, by + 48, 20, '#8dffb0');
  }

  // ---------- drawing: the zoom ----------
  function drawTeddyScene(ctx, t) {
    var v = toy.view(), b = L.balloon, bob = Math.sin(t * 1.6) * 5, r = 92 * (1 + 0.18 * Math.sin(zoom.pop * 9) * zoom.pop);
    oval(ctx, toy.W / 2, L.teddy.y + 330, v.w * 0.8, 300, '#16215c');
    balloon(ctx, b.x, b.y + bob, r, '#ef4a3c', { x: L.teddy.x + 84, y: L.teddy.y - 84 });
    teddy(ctx, L.teddy.x, L.teddy.y, zoom.teddy);
  }
  function drawInside(ctx, dt) {
    var v = toy.view(), i, b;
    ctx.fillStyle = '#b72c3b';
    ctx.fillRect(v.x, v.y, v.w, v.h);
    toy.glow(ctx, toy.W / 2, toy.H / 2, 620, '#ff8a8a', 0.55);
    for (i = 0; i < zoom.balls.length; i++) {
      b = zoom.balls[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if ((b.x < 40 && b.vx < 0) || (b.x > toy.W - 40 && b.vx > 0)) b.vx = -b.vx;
      if ((b.y < 90 && b.vy < 0) || (b.y > toy.H - 190 && b.vy > 0)) b.vy = -b.vy;
      b.pop = Math.max(0, b.pop - dt * 3);
      toy.glow(ctx, b.x, b.y, b.r * 2.2, '#ffffff', 0.35);
      toy.ball(ctx, b.x, b.y, b.r * (1 + b.pop * 0.4), '#ffe3c2');
    }
  }
  function zoomed(ctx, x, y, s, alpha, fn) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.translate(x, y); ctx.scale(s, s); ctx.translate(-x, -y);
    ctx.globalAlpha = alpha;
    fn();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  function drawZoom(ctx, t, dt) {
    var k = zoom.k, f = zoom.focus;
    zoom.pop = Math.max(0, zoom.pop - dt * 2);
    zoom.teddy = Math.max(0, zoom.teddy - dt * 1.5);
    if (zoom.phase === 0) drawTeddyScene(ctx, t);
    else if (zoom.phase === 'to1') {
      zoomed(ctx, L.balloon.x, L.balloon.y, 1 + k * k * 9, 1 - clamp01((k - 0.45) / 0.4), function () { drawTeddyScene(ctx, t); });
      zoomed(ctx, toy.W / 2, toy.H / 2, 0.6 + 0.4 * k, clamp01((k - 0.4) / 0.5), function () { drawInside(ctx, dt); });
    } else if (zoom.phase === 1) drawInside(ctx, dt);
    else {
      zoomed(ctx, L.cx, L.cy, 0.25 + 0.75 * k, clamp01((k - 0.45) / 0.5), function () { drawAtom(ctx, t); });
      zoomed(ctx, f.x, f.y, 1 + k * k * 12, 1 - clamp01((k - 0.35) / 0.45), function () { drawInside(ctx, 0); });
    }
  }

  toy.draw(function (ctx, t, dt) {
    update(t, dt);
    if (mode === 'zoom') { drawZoom(ctx, t, dt); return; }
    drawAtom(ctx, t);
    drawBins(ctx, t);
    drawBadge(ctx, t);
    if (mode === 'free') drawFreeInfo(ctx);
    if (balloonUp) {
      balloon(ctx, L.cx - 250 + Math.sin(balloonUp.k * 9) * 22, toy.H + 90 - balloonUp.k * (toy.H + 300), 50, '#ef4a3c',
        { x: L.cx - 250, y: toy.H + 200 - balloonUp.k * (toy.H + 300) });
    }
    drawFlying(ctx);
  });

  toy.onStart(restart);
}());
