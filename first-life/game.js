/* First Tiny Life: how life began and grew, as four small toys for a 6-year-old.
 * Built on shared/toy.js (read its header first). All words are in text.js, and they are everyday words:
 * a living thing here is a "tiny blob".
 *
 *   0 sea      stir the warm sea: little bits stick together, a bubble grows round them, and it wiggles:
 *              the first tiny blob. Said once, honestly: how the first life began is still a mystery.
 *   1 double   tap the blob: one makes two, two make four. One guess ("How many next?"), then eight.
 *   2 homes    try and see: green blobs grow in the sunny home, orange blobs grow in the dark home
 *   3 tree     the family tree BRANCHES (six taps); every twig ends at the same height, "today"
 *   free play  the two homes as a sandbox (two kinds of blob and a broom)
 *
 * Every position comes from layout(), which reads toy.safe(), so landscape, portrait and small screens all fit.
 */
(function () {
  'use strict';

  var T = window.GAME_TEXT.en, UI = T.ui, SAY = T.narration, PROMPTS = T.stages;
  var toy = window.createToy({ title: UI.title, emoji: '🌊', stars: 4, sky: drawSky, portrait: true });

  var PI2 = Math.PI * 2;
  var BEAD_COLORS = ['#ff6fa3', '#ffd84d', '#5fe0ff', '#9be15d', '#c59bff'];
  var BEAD_R = 14, LINK = 29, BEADS = 46, CHAIN_GOAL = 3;
  // kinds of blob: 0 the first blobs, 1 green (grows in the sun), 2 orange (grows in the dark, by the warm vent)
  var KIND_COLOR = ['#58c8e8', '#5fd66a', '#ff9a3d'];
  var GROW_TO = 4, FREE_TO = 8, FREE_MAX = 44;
  var INK = '#273952';

  // The family tree. Tips are numbered left to right and all end at the same height: today.
  var TIPS = ['blobs', 'tree', 'fish', 'bird', 'elephant', 'mouse', 'chimp', 'child'];
  var TIP_LINE = ['nBlobs', 'nTree', 'nFish', 'nBird', 'nElephant', 'nMouse', 'nChimp', 'nChild'];
  // inner forks: x in tip columns, lv from 0 (long ago) to 1 (today)
  var NODES = {
    R: { x: 1.7, lv: 0 }, E: { x: 2.9, lv: 0.2 }, V: { x: 4.1, lv: 0.4 }, AM: { x: 5, lv: 0.56 },
    MAM: { x: 5.6, lv: 0.7 }, M2: { x: 6.1, lv: 0.8 }, PR: { x: 6.5, lv: 0.9 }
  };
  var STEPS = [
    { bud: 'R', segs: [['R', 't0']], tips: [0], explain: 'stillHere' },
    { bud: 'R', segs: [['R', 'E'], ['E', 't1']], tips: [1], line: 'nTree' },
    { bud: 'E', segs: [['E', 'V'], ['V', 't2']], tips: [2], line: 'nFish' },
    { bud: 'V', segs: [['V', 'AM'], ['AM', 't3']], tips: [3], explain: 'birds', dino: true },
    { bud: 'AM', segs: [['AM', 'MAM'], ['MAM', 't4'], ['MAM', 'M2'], ['M2', 't5']], tips: [4, 5], line: 'nMammals' },
    { bud: 'M2', segs: [['M2', 'PR'], ['PR', 't6'], ['PR', 't7']], tips: [6, 7], explain: 'cousins' }
  ];
  var SEGS = [];
  function nodeLv(name) { return name.charAt(0) === 't' ? 1 : NODES[name].lv; }
  // Each step's branches grow one after another: a branch starts when the one below it is done.
  STEPS.forEach(function (st, s) {
    var ends = {}, longest = 0, mine = [];
    st.segs.forEach(function (pair) {
      var t0 = ends[pair[0]] || 0, t1 = t0 + Math.max(0.15, nodeLv(pair[1]) - nodeLv(pair[0]));
      ends[pair[1]] = t1;
      longest = Math.max(longest, t1);
      mine.push({ a: pair[0], b: pair[1], step: s, t0: t0, t1: t1 });
    });
    mine.forEach(function (seg) { seg.t0 /= longest; seg.t1 /= longest; SEGS.push(seg); });
    st.ms = 500 + longest * 700;
  });

  // ---------- state ----------
  var L = {};                        // layout, filled in by layout()
  var mode = 'sea';                  // 'sea' | 'double' | 'homes' | 'tree' | 'free'
  var stage = 0, phase = '', now = 0;
  var scripted = false;              // a little scene is playing: touches only make things wiggle
  var stageDone = false;             // the star is won: nothing changes until Next
  var ventX = 700, ripples = [], bubbles = [];
  // sea
  var beads = [], chains = [], made = 0, joins = 0, countPop = 0;
  var stir = null, stirFails = 0, trail = [], hintCache = null;
  var gathering = false, looseK = 1, bubK = 0, bubWob = 0, morphK = 0;
  // doubling
  var cells = [], leaving = [], count = 1, ask = null, sumText = '', numPop = 0, panelK = 0;
  // homes and free play
  var hcells = [], homesK = 0, trayK = 0, trayPop = [0, 0], trayNope = [0, 0], traySide = [0, 1];
  var broomPop = 0, sweepK = 0, drag = null, growing = {}, growEpoch = 0;
  // tree
  var treeK = 0, tree = { step: 0, painted: 0, k: [], tip: [], label: null, dino: 0 };

  (function () {
    for (var i = 0; i < 18; i++) bubbles.push({ x: Math.random(), y: Math.random(), r: 3 + Math.random() * 7, v: 0.03 + Math.random() * 0.05, a: Math.random() * 6 });
  }());

  function layout() {
    var S = toy.safe(), W = toy.W, mid, i;
    if (toy.portrait) S.h -= 46;                       // upright, a long sentence makes the card two lines tall
    L.top = S.y; L.bot = S.y + S.h; L.h = S.h; L.cx = W / 2; L.cy = S.y + S.h / 2;
    L.k = Math.min(1, S.h / 590);
    L.floor = L.bot - 24;
    L.pr = 100 * L.k;
    L.bub = { x: toy.portrait ? W * 0.5 : W * 0.4, y: L.cy + 24 };
    if (toy.portrait) {
      L.area = { x: 20, y: L.top + 8, w: W - 40, h: S.h * 0.62 };
      L.num = { x: W * 0.2, y: L.top + S.h * 0.76, sumY: L.top + S.h * 0.9 };
      L.btn = [{ x: W * 0.55, y: L.top + S.h * 0.83 }, { x: W * 0.82, y: L.top + S.h * 0.83 }];
    } else {
      L.area = { x: 24, y: L.top + 8, w: W * 0.6, h: S.h - 16 };
      L.num = { x: W * 0.81, y: L.top + S.h * 0.17, sumY: L.top + S.h * 0.38 };
      L.btn = [{ x: W * 0.81 - 88, y: L.top + S.h * 0.66 }, { x: W * 0.81 + 88, y: L.top + S.h * 0.66 }];
    }
    L.bw = 156 * L.k; L.bh = 144 * L.k;
    mid = 108;
    L.sun = { x: 14, y: L.top + 6, w: L.cx - mid - 14, h: S.h - 12 };
    L.dark = { x: L.cx + mid, y: L.top + 6, w: L.cx - mid - 14, h: S.h - 12 };
    L.start = [];
    for (i = 0; i < 4; i++) L.start.push({ x: L.cx + (i % 2 ? 52 : -52), y: L.top + S.h * (i < 2 ? 0.3 : 0.58) });
    L.tray = [];
    for (i = 0; i < 2; i++) L.tray.push({ x: L.cx, y: L.top + S.h * (0.2 + i * 0.24) });
    L.broom = { x: L.cx, y: L.top + S.h * 0.86, r: 42 * L.k };
    L.x0 = 118;
    L.dx = (W - 118 - 66) / 7;
    L.cr = Math.min(104, L.dx * 0.86);
    L.tipY = L.top + L.cr + 42;
    L.rootY = L.bot - 46;
  }
  toy.onResize(layout);

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function near(x, y, p, r) { var dx = x - p.x, dy = y - p.y; return dx * dx + dy * dy < r * r; }
  function locked() { return scripted || stageDone || toy.busy(); }
  function addRipple(x, y) { if (ripples.length < 8) ripples.push({ x: x, y: y, k: 0 }); }

  // =====================================================================================================
  // Stage 0: the warm sea. Stirred bits stick together; a bubble grows round them; the first tiny blob.
  // =====================================================================================================
  function newBead(x, y) {
    return { x: x, y: y, vx: rnd(-20, 20), vy: rnd(-20, 20), c: Math.floor(Math.random() * BEAD_COLORS.length),
      chain: null, hot: 0, pop: 0 };
  }
  function openEnd(b) {
    var c = b.chain;
    if (c.beads.length >= c.max) return false;
    if (c.beads.length >= 3 && c.hot <= 0) return false;      // a finished chain only grows when it is stirred too
    return c.beads[0] === b || c.beads[c.beads.length - 1] === b;
  }
  function join(a, b) {
    var c = b.chain;
    if (c) {
      if (c.beads[0] === b) c.beads.unshift(a); else c.beads.push(a);
    } else {
      if (chains.length >= 9) return;
      c = { beads: [b, a], max: 3 + Math.floor(Math.random() * 2), counted: false, gather: false, hot: 1, ph: Math.random() * 6 };
      chains.push(c);
      b.chain = c;
    }
    a.chain = c;
    a.pop = b.pop = 1;
    joins++;
    toy.burst((a.x + b.x) / 2, (a.y + b.y) / 2, { count: 4, size: 7, speed: 140 });
    if (c.counted || c.beads.length < 3) return;
    c.counted = true;
    made++;
    countPop = 1;
    toy.progress();
    if (made >= CHAIN_GOAL) finishSea();
  }
  // Enough bits have stuck together: they drift into one place and a bubble grows round them.
  function finishSea() {
    var waits = 2;
    function ready() { if (--waits === 0) wiggle(); }
    scripted = true; gathering = true; hintCache = null;
    chains.forEach(function (c) { c.gather = c.counted; });
    toy.tween(1000, function (k) { looseK = 1 - k; });
    toy.after(800, function () { toy.tween(900, function (k) { bubK = k; }, ready, toy.ease.outBack); });
    toy.explain(SAY.stuck, ready);
  }
  // The bubble wiggles and there it is: a tiny blob. Nobody knows how this really happened, and we say so.
  function wiggle() {
    toy.tween(1700, function (k) { morphK = k; bubWob = 1 - k; }, function () {
      beads = []; chains = []; trail = []; bubK = 0; bubWob = 0; morphK = 0; looseK = 1; gathering = false; stir = null;
      mode = 'double'; phase = 'intro';
      count = 1; ask = null; sumText = ''; panelK = 0;
      cells = [newCell(0, L.bub.x, L.bub.y, L.pr * 0.8)];
      cells[0].pop = 1;
      scripted = false; stageDone = true;
      toy.star(0);
      toy.burst(L.bub.x, L.bub.y, { count: 24, speed: 380, size: 13 });
      toy.explain(SAY.firstLife);
      toy.explain(SAY.mystery, function () { toy.next(UI.next, nextStage); });
    }, toy.ease.linear);
  }

  function updateSea(t, dt) {
    var W = toy.W, top = L.top + 88, bot = L.floor - 14;
    var joining = !gathering && !stageDone, reach = 170 + stirFails * 40, rr = L.pr - 26;
    var i, j, k, a, b, c, n, dx, dy, d, bd, best, p, held;
    for (i = 0; i < beads.length; i++) {
      a = beads[i];
      a.hot = Math.max(0, a.hot - dt);
      a.pop = Math.max(0, a.pop - dt * 4);
      a.vx += (Math.random() - 0.5) * 110 * dt;
      a.vy += (Math.random() - 0.5) * 110 * dt;
      if (Math.abs(a.x - ventX) < 70 && a.y > L.cy) a.vy -= 50 * dt;       // warm water rises over the vent
      a.vx -= a.vx * Math.min(1, dt * 1.6);
      a.vy -= a.vy * Math.min(1, dt * 1.6);
      if (joining && !a.chain && a.hot > 0) {
        // a stirred bit heads for the nearest stirred bit or open chain end, and sticks when they bump
        best = null; bd = reach * reach;
        for (j = 0; j < beads.length; j++) {
          b = beads[j];
          if (b === a) continue;
          if (b.chain) { if (!openEnd(b)) continue; } else if (b.hot <= 0) continue;
          dx = b.x - a.x; dy = b.y - a.y; d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = b; }
        }
        if (best) {
          d = Math.sqrt(bd) || 1;
          a.vx += (best.x - a.x) / d * 560 * dt;
          a.vy += (best.y - a.y) / d * 560 * dt;
          if (d < LINK + 5) join(a, best);
        }
      }
      a.x += a.vx * dt; a.y += a.vy * dt;
      if (a.chain && a.chain.gather) {
        // glide to the meeting place, then stay inside the bubble
        dx = L.bub.x - a.x; dy = L.bub.y - a.y; d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (d > rr) { p = (1 - rr / d) * Math.min(1, dt * 2.6); a.x += dx * p; a.y += dy * p; }
        a.vx += dx * 0.8 * dt; a.vy += dy * 0.8 * dt;
        continue;
      }
      if (a.y < top) { a.y = top; a.vy = Math.abs(a.vy); }
      if (a.y > bot) { a.y = bot; a.vy = -Math.abs(a.vy); }
      if (a.x < 16) { a.x = 16; a.vx = Math.abs(a.vx); }
      if (a.x > W - 16) { a.x = W - 16; a.vx = -Math.abs(a.vx); }
    }
    for (i = 0; i < chains.length; i++) {
      c = chains[i]; n = c.beads.length;
      c.hot = Math.max(0, c.hot - dt);
      for (k = 0; k < 2; k++) {
        for (j = 1; j < n; j++) {
          a = c.beads[j - 1]; b = c.beads[j];
          dx = b.x - a.x; dy = b.y - a.y; d = Math.sqrt(dx * dx + dy * dy) || 1;
          p = (d - LINK) / d;
          a.x += dx * p * 0.5; a.y += dy * p * 0.5; b.x -= dx * p * 0.5; b.y -= dy * p * 0.5;
        }
        for (j = 2; j < n; j++) {                        // and it does not fold up: next-but-one bits keep apart
          a = c.beads[j - 2]; b = c.beads[j];
          dx = b.x - a.x; dy = b.y - a.y; d = Math.sqrt(dx * dx + dy * dy) || 1;
          if (d >= LINK * 1.7) continue;
          p = (d - LINK * 1.7) / d * 0.5;
          a.x += dx * p * 0.5; a.y += dy * p * 0.5; b.x -= dx * p * 0.5; b.y -= dy * p * 0.5;
        }
      }
    }
    if (gathering) {
      // chains sharing the bubble make room for each other, so she can still see each one
      held = beads.filter(function (x) { return x.chain && x.chain.gather; });
      for (i = 0; i < held.length; i++) {
        a = held[i];
        for (j = i + 1; j < held.length; j++) {
          b = held[j];
          if (b.chain === a.chain) continue;
          dx = b.x - a.x; dy = b.y - a.y; d = dx * dx + dy * dy;
          if (d >= BEAD_R * BEAD_R * 4) continue;
          d = Math.sqrt(d) || 1;
          p = (BEAD_R * 2 - d) / d * 0.25;
          a.x -= dx * p; a.y -= dy * p; b.x += dx * p; b.y += dy * p;
        }
      }
    }
    for (i = 0; i < trail.length; i++) trail[i].a -= dt * 2.4;
    trail = trail.filter(function (x) { return x.a > 0; });
    countPop = Math.max(0, countPop - dt * 3);
  }

  // Her finger drags the water with it: bits nearby are carried along and get stirred up.
  function pushBeads(x, y, dx, dy, mark) {
    var R = 130 + stirFails * 30, i, a, ex, ey, d, w, v;
    for (i = 0; i < beads.length; i++) {
      a = beads[i];
      ex = a.x - x; ey = a.y - y; d = Math.sqrt(ex * ex + ey * ey);
      if (d > R) continue;
      w = 1 - d / R;
      a.vx += dx * 7 * w - ey * 0.6 * w; a.vy += dy * 7 * w + ex * 0.6 * w;      // carried along, with a little swirl
      v = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
      if (v > 430) { a.vx *= 430 / v; a.vy *= 430 / v; }
      if (mark) { a.hot = 1.9; if (a.chain) a.chain.hot = 1.9; }
    }
  }
  function seaTap(x, y) {
    var i, a, dx, dy, d;
    addRipple(x, y);
    for (i = 0; i < beads.length; i++) {
      a = beads[i];
      dx = a.x - x; dy = a.y - y; d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 110) { a.vx += dx / d * 170 * (1 - d / 110); a.vy += dy / d * 170 * (1 - d / 110); a.pop = 0.6; }
    }
    if (gathering && near(x, y, L.bub, L.pr + 10)) bubWob = Math.max(bubWob, 0.8);
    if (!locked()) toy.miss();           // a tap is not a stir
  }

  // Where to stir: the tightest little group of loose bits (or a chain of two that needs one more).
  function stirHint() {
    var h = hintCache, i, j, a, b, d, d1, d2, n1, n2, best = null, cost = 1e9, c, end, ux, uy, len, fx, fy, tx, ty;
    var loose = beads.filter(function (x) { return !x.chain; });
    if (h && now - h.at < 3 && !h.from.chain && (h.pair ? (h.to.chain && h.to.chain.beads.length === 2) : !h.to.chain)) best = h;
    if (!best) {
      for (i = 0; i < chains.length; i++) {
        c = chains[i];
        if (c.beads.length !== 2) continue;
        for (j = 0; j < 2; j++) {
          end = c.beads[j];
          for (a = 0; a < loose.length; a++) {
            d = Math.sqrt((loose[a].x - end.x) * (loose[a].x - end.x) + (loose[a].y - end.y) * (loose[a].y - end.y));
            if (d * 1.2 < cost) { cost = d * 1.2; best = { from: loose[a], to: end, pair: true }; }
          }
        }
      }
      if (chains.length < 9) {
        for (i = 0; i < loose.length; i++) {
          a = loose[i]; d1 = d2 = 1e9; n1 = n2 = null;
          for (j = 0; j < loose.length; j++) {
            if (j === i) continue;
            b = loose[j];
            d = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));
            if (d < d1) { d2 = d1; n2 = n1; d1 = d; n1 = b; } else if (d < d2) { d2 = d; n2 = b; }
          }
          if (n2 && d1 + d2 < cost) { cost = d1 + d2; best = { from: n2, to: a, pair: false }; }
        }
      }
      if (!best) return null;
      best.at = now;
      hintCache = best;
    }
    fx = best.from.x; fy = best.from.y; tx = best.to.x; ty = best.to.y;
    ux = tx - fx; uy = ty - fy; len = Math.sqrt(ux * ux + uy * uy);
    if (len < 1) { ux = 1; uy = 0; len = 1; }
    ux /= len; uy /= len;
    len = Math.max(90, len + 40);                      // go a little past, and always far enough to be a drag
    return { x: clamp(fx, 30, toy.W - 30), y: clamp(fy, L.top + 70, L.floor - 6),
      toX: clamp(fx + ux * len, 30, toy.W - 30), toY: clamp(fy + uy * len, L.top + 70, L.floor - 6) };
  }

  // =====================================================================================================
  // Stage 1: doubling. 1, 2, 4, 8.
  // =====================================================================================================
  function newCell(kind, x, y, r) {
    return { kind: kind, x: x, y: y, r: r, tx: x, ty: y, tr: r, pop: 0, ph: Math.random() * 6, split: 0, horiz: true, nextT: 0 };
  }
  // A tidy grid she can count: 1, 2 side by side, 2 x 2, 4 x 2, with a gap where the last split happened.
  function gridPos(i, n) {
    var cols = n <= 1 ? 1 : n <= 4 ? 2 : 4, rows = Math.max(1, n / cols), A = L.area;
    var gapX = (n === 2 || n === 8) ? 1 : 0, gapY = n === 4 ? 1 : 0;
    var s = Math.min(A.w / (cols + gapX * 0.35), A.h / (rows + gapY * 0.35), 210 * L.k);
    var col = i % cols, row = Math.floor(i / cols);
    return {
      x: A.x + A.w / 2 + (col - (cols - 1) / 2) * s + (gapX ? (col < cols / 2 ? -1 : 1) * s * 0.175 : 0),
      y: A.y + A.h / 2 + (row - (rows - 1) / 2) * s + (gapY ? (row < rows / 2 ? -1 : 1) * s * 0.175 : 0),
      r: n === 1 ? 84 * L.k : s * 0.37
    };
  }
  function updateCells(t, dt) {
    var n = cells.length, i, c, g, k;
    for (i = 0; i < n; i++) {
      c = cells[i];
      if (phase === 'intro') {
        if (t > c.nextT) { c.tx = L.bub.x + rnd(-0.12, 0.12) * toy.W; c.ty = L.cy + rnd(-0.16, 0.16) * L.h; c.nextT = t + 2.6; }
        c.tr = 74 * L.k;
        k = Math.min(1, dt * 1.1);
      } else {
        g = gridPos(i, n);
        c.tx = g.x; c.ty = g.y + Math.sin(t * 1.7 + c.ph) * 4; c.tr = g.r;
        k = Math.min(1, dt * 6);
      }
      c.x += (c.tx - c.x) * k; c.y += (c.ty - c.y) * k;
      c.r += (c.tr - c.r) * Math.min(1, dt * 6);
      c.pop = Math.max(0, c.pop - dt * 3);
    }
    for (i = 0; i < leaving.length; i++) {
      c = leaving[i];
      c.x += c.vx * dt; c.y += c.vy * dt;
    }
    numPop = Math.max(0, numPop - dt * 3);
    if (ask) {
      ask.k = Math.min(1, ask.k + dt * 4);
      ask.pop[0] = Math.max(0, ask.pop[0] - dt * 3); ask.pop[1] = Math.max(0, ask.pop[1] - dt * 3);
    }
  }
  // Every blob stretches and pops into two.
  function doSplit(done) {
    var n = count, horiz = (n === 1 || n === 4), cols = n <= 1 ? 1 : n <= 4 ? 2 : 4;
    scripted = true; phase = 'split';
    cells.forEach(function (c) { c.horiz = horiz; });
    toy.tween(560, function (k) { cells.forEach(function (c) { c.split = k; }); }, function () {
      var next = [];
      cells.forEach(function (c, i) {
        var col = i % cols, row = Math.floor(i / cols), off = c.r * 0.55, a, b;
        a = newCell(c.kind, c.x - (horiz ? off : 0), c.y - (horiz ? 0 : off), c.r * 0.85);
        b = newCell(c.kind, c.x + (horiz ? off : 0), c.y + (horiz ? 0 : off), c.r * 0.85);
        a.ph = c.ph; a.pop = b.pop = 1;
        if (horiz) { next[row * cols * 2 + col * 2] = a; next[row * cols * 2 + col * 2 + 1] = b; }
        else { next[row * 2 * cols + col] = a; next[(row * 2 + 1) * cols + col] = b; }
        toy.burst(c.x, c.y, { count: n > 2 ? 3 : 5, size: 8, speed: 170, colors: ['#ffffff', KIND_COLOR[c.kind], '#ffd84d'] });
      });
      cells = next;
      count = n * 2;
      numPop = 1;
      sumText = n + ' + ' + n + ' = ' + count;
      toy.after(520, function () { scripted = false; done(); });
    }, toy.ease.inOut);
  }
  function afterSplit() {
    var flip = Math.random() < 0.5;
    toy.say(SAY['sum' + count]);
    if (count >= 8) {
      stageDone = true; phase = 'done';
      toy.star(1);
      toy.burst(L.area.x + L.area.w / 2, L.cy, { count: 26, speed: 420, size: 13 });
      toy.explain(SAY.double, function () { toy.next(UI.next, nextStage); });
      return;
    }
    if (count === 4) {                                   // one guess, with nothing to lose
      ask = { right: 8, vals: flip ? [6, 8] : [8, 6], pop: [0, 0], k: 0, good: -1 };
      phase = 'ask';
      toy.prompt(PROMPTS[1].prompts[1]);
      return;
    }
    phase = 'tap';
    toy.progress();
  }
  function startDouble() {
    mode = 'double'; stage = 1; stageDone = false; scripted = true;
    toy.stage(1);
    count = 1; ask = null; sumText = '';
    if (!cells.length) cells = [newCell(0, L.cx, L.cy, 74 * L.k)];
    phase = 'gather';                                   // the first blob swims to its place
    toy.tween(700, function (k) { panelK = k; }, function () {
      scripted = false; phase = 'tap';
      toy.prompt(PROMPTS[1].prompts[0]);
    });
  }
  function cellAt(x, y) {
    for (var i = 0; i < cells.length; i++) if (near(x, y, cells[i], cells[i].r + 14)) return cells[i];
    return null;
  }
  function btnAt(x, y) {
    for (var i = 0; i < 2; i++) {
      if (Math.abs(x - L.btn[i].x) < L.bw / 2 + 8 && Math.abs(y - L.btn[i].y) < L.bh / 2 + 8) return i;
    }
    return -1;
  }
  function doubleTap(x, y) {
    var c = cellAt(x, y), b, good;
    if (phase === 'ask' && !locked()) {
      b = btnAt(x, y);
      if (b >= 0) {
        // either number is a fine guess: the right one lights up, and the blobs show the answer
        good = ask.vals[0] === ask.right ? 0 : 1;
        ask.good = good; ask.pop[good] = 1;
        if (b === good) toy.burst(L.btn[b].x, L.btn[b].y, { count: 12, speed: 260 });
        doSplit(afterSplit);
        return;
      }
    }
    if (c) {
      c.pop = 1;                                         // she may be counting them: never a mistake
      toy.burst(c.x, c.y - c.r, { count: 3, size: 6, speed: 120 });
      if (phase === 'tap' && !locked()) doSplit(afterSplit);
      return;
    }
    addRipple(x, y);
    if (phase === 'tap' && !locked()) toy.miss();
  }

  // =====================================================================================================
  // Stage 2 and free play: two homes. A blob put in the home that suits it grows; in the other it does not.
  // =====================================================================================================
  function homeRect(home) { return home === 'sun' ? L.sun : L.dark; }
  function homeAt(x, y) {
    var r = L.sun;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return 'sun';
    r = L.dark;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return 'dark';
    return null;
  }
  function fits(kind, home) { return (kind === 1) === (home === 'sun'); }
  function newHomeCell(kind, x, y) {
    return { kind: kind, x: x, y: y, vx: 0, vy: 0, tx: x, ty: y, nextT: 0, home: null, slot: 0, pop: 1, ph: Math.random() * 6,
      size: 1, sz: 0.4, sad: false, held: false, gone: false, swept: false };
  }
  function alive(home, kind) {
    return hcells.filter(function (c) { return c.home === home && c.kind === kind && !c.gone && !c.swept && !c.sad; });
  }
  function cellR() { return (mode === 'free' ? 25 : 34) * L.k; }
  function updateHomes(t, dt) {
    var R = cellR(), i, j, a, b, r, dx, dy, d, v, x0, x1, y0, y1, at, gone = false;
    for (i = 0; i < hcells.length; i++) {
      a = hcells[i];
      a.pop = Math.max(0, a.pop - dt * 3);
      a.sz += (a.size - a.sz) * Math.min(1, dt * 5);
      if (a.gone) { gone = true; continue; }
      if (a.held) continue;
      if (a.swept) { a.x += (L.broom.x - a.x) * Math.min(1, dt * 5); a.y += (L.broom.y - a.y) * Math.min(1, dt * 5); continue; }
      if (!a.home) {
        at = L.start[a.slot];
        a.x += (at.x - a.x) * Math.min(1, dt * 4);
        a.y += (at.y + Math.sin(t * 2 + a.ph) * 4 - a.y) * Math.min(1, dt * 4);
        continue;
      }
      r = homeRect(a.home);
      x0 = r.x + R + 8; x1 = r.x + r.w - R - 8; y0 = r.y + 112 + R; y1 = r.y + r.h - 50 - R;
      if (t > a.nextT) { a.tx = rnd(x0, x1); a.ty = rnd(y0, y1); a.nextT = t + rnd(2, 5); }
      dx = a.tx - a.x; dy = a.ty - a.y; d = Math.sqrt(dx * dx + dy * dy) || 1;
      v = Math.min(a.sad ? 14 : 56, d);
      a.vx += (dx / d * v - a.vx) * Math.min(1, dt * 2);
      a.vy += (dy / d * v - a.vy) * Math.min(1, dt * 2);
      a.x += a.vx * dt; a.y += a.vy * dt;
      // outside its home (just dropped, or the iPad was turned): glide in
      a.x += (clamp(a.x, x0, x1) - a.x) * Math.min(1, dt * 6);
      a.y += (clamp(a.y, y0, y1) - a.y) * Math.min(1, dt * 6);
    }
    for (i = 0; i < hcells.length; i++) {
      a = hcells[i];
      if (!a.home || a.held || a.gone || a.swept) continue;
      for (j = i + 1; j < hcells.length; j++) {
        b = hcells[j];
        if (b.home !== a.home || b.held || b.gone || b.swept) continue;
        dx = b.x - a.x; dy = b.y - a.y; d = dx * dx + dy * dy;
        if (d >= (R * 2 + 4) * (R * 2 + 4)) continue;
        d = Math.sqrt(d) || 1;
        v = (R * 2 + 4 - d) * 0.5 / d;
        a.x -= dx * v * 0.5; a.y -= dy * v * 0.5; b.x += dx * v * 0.5; b.y += dy * v * 0.5;
      }
    }
    if (gone) hcells = hcells.filter(function (c) { return !c.gone; });
    for (i = 0; i < 2; i++) {
      trayPop[i] = Math.max(0, trayPop[i] - dt * 3);
      trayNope[i] = Math.max(0, trayNope[i] - dt * 3);
    }
    broomPop = Math.max(0, broomPop - dt * 2.5);
  }
  function divide(c) {
    var b = newHomeCell(c.kind, c.x + rnd(-14, 14), c.y + rnd(-14, 14));
    b.home = c.home;
    c.pop = 1;
    hcells.push(b);
    toy.burst(c.x, c.y, { count: 3, size: 8, speed: 150, colors: ['#ffffff', KIND_COLOR[c.kind]] });
  }
  // Happy blobs make more blobs: one, two, four (and up to eight in free play).
  function grow(home, kind) {
    var key = home + kind, epoch = growEpoch;
    if (growing[key]) return;
    growing[key] = true;
    function step() {
      toy.after(560, function () {
        var live, add, i;
        if (epoch !== growEpoch) return;
        live = alive(home, kind);
        add = Math.min(mode === 'free' ? FREE_TO : GROW_TO, live.length * 2) - live.length;
        if (add <= 0 || !live.length || (mode !== 'homes' && mode !== 'free')) { growing[key] = false; return; }
        for (i = 0; i < add; i++) divide(live[i]);
        step();
      });
    }
    step();
  }
  function stopGrowing() { growing = {}; growEpoch++; }
  // A blob arrives in a home: does it suit it?
  function settle(c, home) {
    c.home = home; c.nextT = 0; c.pop = 1;
    c.sad = !fits(c.kind, home);
    c.size = c.sad ? 0.6 : 1;
    if (!c.sad) grow(home, c.kind);
  }
  // Green first, then orange. Whatever she tried on the way, each "why" comes right after her own move.
  function homesStep() {
    if (locked()) return;
    if (phase === 'green' && alive('sun', 1).length) {
      phase = 'told';
      toy.explain(SAY.greenSun, function () {
        phase = 'orange';
        if (alive('dark', 2).length) homesStep();
        else toy.prompt(PROMPTS[2].prompts[1]);
      });
    } else if (phase === 'orange' && alive('dark', 2).length) {
      finishHomes();
    }
  }
  function finishHomes() {
    var s = L.sun, d = L.dark;
    stageDone = true; phase = 'done';
    toy.star(2);
    toy.burst(s.x + s.w / 2, s.y + s.h / 2, { count: 16, speed: 360, size: 12 });
    toy.burst(d.x + d.w / 2, d.y + d.h / 2, { count: 16, speed: 360, size: 12 });
    toy.explain(SAY.orangeDark);
    toy.explain(SAY.ownHome, function () { toy.next(UI.next, nextStage); });
  }
  function startHomes() {
    mode = 'homes'; stage = 2; stageDone = false; scripted = true; phase = 'enter';
    trayK = 0; hcells = []; drag = null;
    stopGrowing();
    toy.stage(2);
    // the eight swim off; two green blobs and two orange blobs arrive
    leaving = cells; cells = []; ask = null;
    leaving.forEach(function (c) {
      var a = Math.atan2(c.y - L.cy, c.x - (L.area.x + L.area.w / 2)) + rnd(-0.4, 0.4);
      c.vx = Math.cos(a) * 620; c.vy = Math.sin(a) * 620;
    });
    toy.tween(1100, function (k) { homesK = k; panelK = 1 - k; }, function () {
      var kinds = [1, 1, 2, 2], i, c;
      leaving = [];
      for (i = 0; i < 4; i++) {
        c = newHomeCell(kinds[i], L.cx + (i % 2 ? 52 : -52), L.top - 60 - i * 30);
        c.slot = i;
        hcells.push(c);
      }
      toy.after(900, function () {
        scripted = false; phase = 'green';
        toy.prompt(PROMPTS[2].prompts[0]);
      });
    });
  }
  function hcellAt(x, y) {
    var R = cellR() + 24, i, c, dx, dy, d, bd = R * R, best = null;
    for (i = 0; i < hcells.length; i++) {
      c = hcells[i];
      if (c.gone || c.swept) continue;
      dx = c.x - x; dy = c.y - y; d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  function addFree(kind, home, x, y) {
    var c;
    toy.progress();
    if (hcells.length >= FREE_MAX || (fits(kind, home) && alive(home, kind).length >= FREE_TO)) { trayNope[kind - 1] = 1; return; }
    c = newHomeCell(kind, x, y);
    hcells.push(c);
    settle(c, home);
    trayPop[kind - 1] = 1;
  }
  function sweep() {
    broomPop = 1;
    if (scripted) return;
    scripted = true;
    stopGrowing();
    hcells.forEach(function (c) { c.swept = true; });
    toy.tween(520, function (k) { sweepK = k; }, function () {
      hcells = []; sweepK = 0; scripted = false;
    });
  }
  function homesTap(x, y) {
    var c = hcellAt(x, y), i;
    if (mode === 'free') {
      for (i = 0; i < 2; i++) {
        if (near(x, y, L.tray[i], 52)) { addFree(i + 1, (traySide[i]++ % 2) ? 'dark' : 'sun', L.tray[i].x, L.tray[i].y); return; }
      }
      if (near(x, y, L.broom, L.broom.r + 16)) { sweep(); return; }
      if (c) c.pop = 1; else addRipple(x, y);
      return;
    }
    if (c) c.pop = 1; else addRipple(x, y);
    if (!locked() && (phase === 'green' || phase === 'orange')) toy.miss();       // a tap is not a carry
  }
  function homesHint() {
    var kind = phase === 'green' ? 1 : phase === 'orange' ? 2 : 0, to = kind === 1 ? 'sun' : 'dark', i, c, r, best = null;
    if (!kind) return null;
    for (i = 0; i < hcells.length; i++) {
      c = hcells[i];
      if (c.kind !== kind || c.held || c.gone || c.home === to) continue;
      if (!best || (best.home && !c.home)) best = c;
    }
    if (!best) return null;
    r = homeRect(to);
    return { x: best.x, y: best.y, toX: r.x + r.w / 2, toY: r.y + r.h * 0.56 };
  }
  function startFree() {
    mode = 'free'; stageDone = false; scripted = true; phase = 'free';
    hcells = []; cells = []; leaving = []; drag = null; traySide = [0, 1];
    stopGrowing();
    toy.stage(4);
    toy.prompt(PROMPTS[4].prompts[0]);
    toy.tween(900, function (k) { treeK = 1 - k; homesK = k; trayK = k; }, function () { scripted = false; });
  }

  // =====================================================================================================
  // Stage 3: the family tree of living things
  // =====================================================================================================
  function nodePos(name) {
    var n;
    if (name.charAt(0) === 't') return { x: L.x0 + Number(name.slice(1)) * L.dx, y: L.tipY };
    n = NODES[name];
    return { x: L.x0 + n.x * L.dx, y: L.rootY - n.lv * (L.rootY - L.tipY) };
  }
  function tipPos(i) { return { x: L.x0 + i * L.dx, y: L.tipY - L.cr * 0.5 - 2 }; }
  function startTree() {
    var i;
    mode = 'tree'; stage = 3; stageDone = false; scripted = true;
    stopGrowing();
    tree = { step: 0, painted: 0, k: [], tip: [], label: null, dino: 0 };
    for (i = 0; i < STEPS.length; i++) tree.k.push(0);
    for (i = 0; i < TIPS.length; i++) tree.tip.push(null);
    paintWood(woodContext(true), 0, 0, true);
    toy.stage(3);
    toy.tween(1300, function (k) { treeK = k; homesK = 1 - k; }, function () {
      hcells = [];
      scripted = false;
      toy.prompt(PROMPTS[3].prompts[0]);
    });
  }
  function showLabel(text, x) { tree.label = { text: text, x: x, at: now }; }
  function growStep() {
    var s = tree.step, st = STEPS[s];
    scripted = true;
    toy.tween(st.ms, function (k) { tree.k[s] = k; }, function () {
      var x = 0;
      st.tips.forEach(function (i) {
        var tip = tree.tip[i] = { k: 0, pop: 0 }, at = tipPos(i);
        x += at.x / st.tips.length;
        toy.tween(450, function (k) { tip.k = k; }, null, toy.ease.outBack);
        toy.burst(at.x, at.y, { count: 6, size: 9, speed: 190 });
      });
      if (st.dino) toy.tween(450, function (k) { tree.dino = k; }, null, toy.ease.outBack);
      showLabel(UI.steps[s], x);
      paintWood(woodContext(false), s, s + 1, false);            // this branch is done growing: it joins the picture
      tree.painted = s + 1;
      tree.step++;
      toy.progress();
      if (st.explain) toy.explain(SAY[st.explain], afterGrow);
      else { toy.say(SAY[st.line]); toy.after(250, afterGrow); }
    }, toy.ease.inOut);
  }
  function afterGrow() {
    var i, at;
    scripted = false;
    if (tree.step < STEPS.length) {
      if (STEPS[tree.step - 1].explain) toy.prompt(PROMPTS[3].prompts[0]);     // the explanation took the card
      return;
    }
    stageDone = true;
    toy.star(3);
    for (i = 0; i < TIPS.length; i += 2) { at = tipPos(i); toy.burst(at.x, at.y, { count: 8, speed: 300, size: 12 }); }
    toy.explain(SAY.family, function () { toy.next(UI.next, nextStage); });
  }
  function budPos() { return nodePos(STEPS[tree.step].bud); }
  function treeTap(x, y) {
    var i, at, b;
    for (i = 0; i < TIPS.length; i++) {
      if (!tree.tip[i]) continue;
      at = tipPos(i);
      if (Math.abs(x - at.x) < L.dx * 0.5 && y < L.tipY + 8 && y > L.tipY - L.cr - 44) {
        tree.tip[i].pop = 1;
        showLabel(UI.names[TIPS[i]], at.x);
        toy.say(SAY[TIP_LINE[i]]);            // silent while an explanation is being spoken: the name still shows
        return;
      }
    }
    if (tree.step < STEPS.length && !locked()) {
      b = budPos();
      if (near(x, y, b, 70)) { toy.burst(b.x, b.y, { count: 8, speed: 220, colors: ['#a6e64f', '#ffffff', '#ffd84d'] }); growStep(); return; }
    }
    toy.burst(x, y, { count: 4, size: 7, colors: ['#8fd45a', '#ffffff'] });
    if (!locked()) toy.miss();
  }

  // =====================================================================================================
  // The lesson's spine
  // =====================================================================================================
  function nextStage() {
    if (stage === 0) startDouble();
    else if (stage === 1) startHomes();
    else if (stage === 2) startTree();
    else toy.finale(UI.finaleTitle, UI.finaleText, { again: restart, play: startFree });
  }
  function restart() {
    var i;
    mode = 'sea'; stage = 0; phase = ''; scripted = false; stageDone = false;
    beads = []; chains = []; made = 0; joins = 0; stirFails = 0; hintCache = null; trail = []; stir = null;
    gathering = false; looseK = 1; bubK = 0; bubWob = 0; morphK = 0;
    cells = []; leaving = []; ask = null; sumText = ''; panelK = 0; count = 1;
    hcells = []; homesK = 0; trayK = 0; drag = null;
    stopGrowing();
    treeK = 0;
    for (i = 0; i < BEADS; i++) beads.push(newBead(rnd(30, toy.W - 30), rnd(L.top + 96, L.floor - 30)));
    toy.stage(0);
    toy.prompt(PROMPTS[0].prompts[0]);
  }

  // ---------- touches ----------
  toy.onTap(function (x, y) {
    if (mode === 'sea') seaTap(x, y);
    else if (mode === 'double') doubleTap(x, y);
    else if (mode === 'homes' || mode === 'free') homesTap(x, y);
    else treeTap(x, y);
  });
  toy.onDrag({
    start: function (x, y) {
      var c, i;
      if (mode === 'sea') {
        stir = { x: x, y: y, joins: joins };
        pushBeads(x, y, 0, 0, !locked());
        return true;
      }
      if (mode === 'free') {
        for (i = 0; i < 2; i++) {
          if (near(x, y, L.tray[i], 52)) { drag = { kind: i + 1, x: x, y: y }; trayPop[i] = 1; return true; }
        }
      }
      if (mode === 'homes' || mode === 'free') {
        c = hcellAt(x, y);
        if (!c) return false;
        if (mode === 'free' ? scripted : (locked() || (phase !== 'green' && phase !== 'orange'))) { c.pop = 1; return false; }
        c.held = true;
        drag = { cell: c };
        return true;
      }
      return false;
    },
    move: function (x, y) {
      if (drag && drag.cell) { drag.cell.x = x; drag.cell.y = y - 28; return; }
      if (drag) { drag.x = x; drag.y = y; return; }
      if (!stir) return;
      pushBeads(x, y, x - stir.x, y - stir.y, mode === 'sea' && !locked());
      if (trail.length < 18) trail.push({ x: x, y: y, a: 1 });
      stir.x = x; stir.y = y;
    },
    end: function (x, y) {
      var d = drag, c, h, was;
      drag = null;
      if (d && d.cell) {
        c = d.cell;
        c.held = false;
        h = homeAt(c.x, c.y) || homeAt(x, y);
        if (mode === 'free') {
          if (h) settle(c, h);
          else { c.gone = true; toy.burst(c.x, c.y, { count: 5, size: 7 }); }      // back to the tray
          return;
        }
        if (mode !== 'homes') return;
        if (!h) { c.home = null; c.sad = false; c.size = 1; c.pop = 1; return; }   // back to the middle
        settle(c, h);
        toy.burst(c.x, c.y, { count: 6, size: 8, speed: 170 });
        if (c.sad) { toy.say(SAY.noGrow); return; }      // a try, not a mistake: she can carry it again
        toy.progress();
        homesStep();
        return;
      }
      if (d) {
        h = homeAt(x, y - 28) || homeAt(x, y);
        if (h) addFree(d.kind, h, x, y - 28);
        else toy.burst(x, y - 28, { count: 5, size: 7 });
        return;
      }
      if (!stir) return;
      was = stir.joins;
      stir = null;
      if (mode !== 'sea' || locked()) return;
      // a stir that joined nothing makes the next one reach further, so stirring always gets there
      toy.after(1500, function () {
        if (mode !== 'sea' || locked()) return;
        stirFails = joins === was ? Math.min(5, stirFails + 1) : 0;
      });
    }
  });

  toy.hint(function () {
    var c, i, b;
    if (mode === 'free' || locked()) return null;
    if (mode === 'sea') return stirHint();
    if (mode === 'double') {
      if (phase === 'tap' && cells.length) { c = cells[0]; return { x: c.x, y: c.y }; }
      if (phase === 'ask' && ask) { i = ask.vals[0] === ask.right ? 0 : 1; return { x: L.btn[i].x, y: L.btn[i].y }; }
      return null;
    }
    if (mode === 'homes') return homesHint();
    if (mode === 'tree' && tree.step < STEPS.length) { b = budPos(); return { x: b.x, y: b.y }; }
    return null;
  });
  toy.debug(function () {
    return { mode: mode, stage: stage, phase: phase, scripted: scripted, stageDone: stageDone, made: made, joins: joins,
      count: count, step: tree.step, cells: hcells.length, fails: stirFails };
  });

  // =====================================================================================================
  // Drawing: small things
  // =====================================================================================================
  function disc(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, r, 0, PI2); ctx.fill();
  }
  function oval(ctx, x, y, rx, ry, color, rot) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, PI2); ctx.fill();
  }
  function poly(ctx, pts, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath(); ctx.fill();
  }
  function curve(ctx, pts, color, width) {          // x0, y0, then cx1, cy1, cx2, cy2, x, y for each bend
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 6) ctx.bezierCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], pts[i + 4], pts[i + 5]);
    ctx.stroke();
  }
  function seg(ctx, x0, y0, x1, y1, color, width) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  function eyes(ctx, x, y, gap, r, white) {
    if (white) { disc(ctx, x - gap, y, r * 1.9, '#fff'); disc(ctx, x + gap, y, r * 1.9, '#fff'); }
    disc(ctx, x - gap, y, r, '#1b2440'); disc(ctx, x + gap, y, r, '#1b2440');
    disc(ctx, x - gap + r * 0.35, y - r * 0.4, r * 0.38, '#fff'); disc(ctx, x + gap + r * 0.35, y - r * 0.4, r * 0.38, '#fff');
  }
  function smile(ctx, x, y, r, width) {
    ctx.strokeStyle = '#1b2440'; ctx.lineWidth = width || 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, r, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }

  // ---------- blobs ----------
  function cellSprite(kind) {
    return toy.sprite('cell|' + kind, 100, 100, function (g) {
      var c = KIND_COLOR[kind], grad = g.createRadialGradient(42, 38, 6, 50, 50, 46);
      grad.addColorStop(0, toy.shade(c, 0.6)); grad.addColorStop(0.7, c); grad.addColorStop(1, toy.shade(c, -0.28));
      g.fillStyle = grad;
      g.beginPath(); g.arc(50, 50, 45, 0, PI2); g.fill();
      g.strokeStyle = toy.shade(c, 0.55); g.lineWidth = 4; g.globalAlpha = 0.85;
      g.beginPath(); g.arc(50, 50, 44, 0, PI2); g.stroke();
      g.globalAlpha = 0.3;
      disc(g, 30, 68, 7, toy.shade(c, -0.5)); disc(g, 70, 66, 5, toy.shade(c, -0.5)); disc(g, 66, 26, 5, toy.shade(c, -0.5));
      g.globalAlpha = 0.5;
      oval(g, 33, 27, 12, 6, '#fff', -0.6);
      g.globalAlpha = 1;
    });
  }
  function cellFace(ctx, x, y, r, t, ph, mood) {
    var e = r * 0.32, ey = y - r * 0.12, look = Math.sin(t * 0.8 + ph) * r * 0.05;
    if (r < 24) {
      ctx.fillStyle = '#1b2440';
      ctx.beginPath(); ctx.arc(x - e, ey, r * 0.13, 0, PI2); ctx.arc(x + e, ey, r * 0.13, 0, PI2); ctx.fill();
    } else if ((t + ph) % 3.9 < 0.13) {
      seg(ctx, x - e - r * 0.13, ey, x - e + r * 0.13, ey, '#1b2440', r * 0.07);
      seg(ctx, x + e - r * 0.13, ey, x + e + r * 0.13, ey, '#1b2440', r * 0.07);
    } else {
      disc(ctx, x - e, ey, r * 0.2, '#fff'); disc(ctx, x + e, ey, r * 0.2, '#fff');
      disc(ctx, x - e + look, ey + r * 0.02, r * 0.11, '#1b2440'); disc(ctx, x + e + look, ey + r * 0.02, r * 0.11, '#1b2440');
    }
    if (mood < 0) seg(ctx, x - r * 0.14, y + r * 0.36, x + r * 0.14, y + r * 0.36, '#1b2440', Math.max(1.5, r * 0.07));
    else smile(ctx, x, y + r * 0.14, r * 0.3, Math.max(1.5, r * 0.07));
  }
  function drawCell(ctx, x, y, r, kind, t, ph, pop, mood) {
    var wob = 0.055 * Math.sin(t * 3.1 + ph), w = (1 + wob + pop * 0.22) * r / 44, h = (1 - wob + pop * 0.22) * r / 44;
    if (r < 1) return;
    ctx.drawImage(cellSprite(kind), x - 50 * w, y - 50 * h, 100 * w, 100 * h);
    cellFace(ctx, x, y, r, t, ph, mood);
  }
  function drawSplitting(ctx, c, t) {
    var off = c.split * c.r * 0.55, s = (1 - 0.15 * c.split) * c.r / 44, dx = c.horiz ? off : 0, dy = c.horiz ? 0 : off;
    var img = cellSprite(c.kind);
    ctx.drawImage(img, c.x - dx - 50 * s, c.y - dy - 50 * s, 100 * s, 100 * s);
    ctx.drawImage(img, c.x + dx - 50 * s, c.y + dy - 50 * s, 100 * s, 100 * s);
    if (c.split < 0.7) cellFace(ctx, c.x, c.y, c.r * 0.9, t, c.ph, 1);
    else { cellFace(ctx, c.x - dx, c.y - dy, c.r * 0.8, t, c.ph, 1); cellFace(ctx, c.x + dx, c.y + dy, c.r * 0.8, t, c.ph + 2, 1); }
  }

  // ---------- creatures: each is painted once, in a box from -32 to 32 (kept sharp enough to be drawn big) ----------
  var PAINT = {
    tree: function (g) {
      poly(g, [-6, 29, 6, 29, 4, 6, -4, 6], '#8a5a3c');
      disc(g, -15, 0, 13, '#339a50'); disc(g, 15, 0, 13, '#339a50');
      disc(g, 0, -10, 20, '#3fae5a'); disc(g, 0, 4, 14, '#3fae5a');
      [[-16, -4], [15, -3], [-5, -25], [9, -22], [0, 12]].forEach(function (p) {
        disc(g, p[0], p[1], 4.2, '#ff8fc0'); disc(g, p[0], p[1], 1.7, '#ffe66b');
      });
      eyes(g, 0, -10, 6.5, 2.5); smile(g, 0, -7, 5.5);
    },
    fish: function (g) {
      poly(g, [12, 0, 30, -14, 26, 0, 30, 14], '#ff7a1a');
      poly(g, [-4, -13, 8, -24, 10, -11], '#ff7a1a');
      oval(g, -3, 0, 22, 15, '#ff9a3d');
      curve(g, [-1, -14, 4, -5, 4, 5, -1, 14], '#fff', 4); curve(g, [10, -11, 14, -4, 14, 4, 10, 11], '#fff', 3.5);
      disc(g, -13, -4, 5.8, '#fff'); disc(g, -14, -4, 3, '#1b2440'); disc(g, -13, -5, 1.1, '#fff');
      smile(g, -16, 2, 4.5, 1.8);
    },
    bird: function (g) {
      seg(g, -4, 20, -5, 29, '#ffb52e', 2.6); seg(g, 5, 20, 5, 29, '#ffb52e', 2.6);
      poly(g, [12, 0, 30, -8, 28, 8], '#2f7fd6');
      poly(g, [-17, -2, -29, 3, -17, 7], '#ffb52e');
      disc(g, 0, 3, 19, '#4aa8ff');
      oval(g, -4, 10, 11, 9, '#d8f0ff');
      oval(g, 9, 5, 10, 6.5, '#2f7fd6', 0.45);
      curve(g, [-2, -16, -2, -22, 2, -25, 5, -24], '#2f7fd6', 3);
      disc(g, -8, -5, 5.4, '#fff'); disc(g, -8.8, -5, 2.7, '#1b2440'); disc(g, -8, -6, 1, '#fff');
    },
    elephant: function (g) {
      disc(g, -20, -3, 14, '#93a2b5'); disc(g, 20, -3, 14, '#93a2b5');
      disc(g, -20, -3, 9, '#d7b6cf'); disc(g, 20, -3, 9, '#d7b6cf');
      disc(g, 0, -1, 19, '#aab6c6');
      curve(g, [0, 4, 0, 16, 0, 26, 9, 25], '#aab6c6', 10);
      seg(g, -4, 12, 4, 12, '#93a2b5', 1.6); seg(g, -4, 17, 4, 17, '#93a2b5', 1.6);
      oval(g, -9, 11, 2.6, 5, '#fff', 0.3); oval(g, 9, 11, 2.6, 5, '#fff', -0.3);
      eyes(g, 0, -4, 8.5, 2.7);
    },
    mouse: function (g) {
      curve(g, [14, 18, 28, 22, 30, 8, 24, 6], '#f29bb0', 2.5);
      disc(g, -15, -13, 12, '#b5a294'); disc(g, 15, -13, 12, '#b5a294');
      disc(g, -15, -13, 7.5, '#ffb7c5'); disc(g, 15, -13, 7.5, '#ffb7c5');
      disc(g, 0, 5, 20, '#cbbaac');
      oval(g, 0, 12, 10, 8, '#efe4da');
      seg(g, -6, 11, -22, 8, '#8d7b6e', 1); seg(g, -6, 13, -21, 16, '#8d7b6e', 1);
      seg(g, 6, 11, 22, 8, '#8d7b6e', 1); seg(g, 6, 13, 21, 16, '#8d7b6e', 1);
      disc(g, 0, 9, 3.4, '#ff7f9c');
      eyes(g, 0, 0, 7.5, 2.9); smile(g, 0, 11, 4, 1.6);
    },
    chimp: function (g) {
      disc(g, -21, -1, 8, '#5b3a26'); disc(g, 21, -1, 8, '#5b3a26');
      disc(g, -21, -1, 4.5, '#e2b48a'); disc(g, 21, -1, 4.5, '#e2b48a');
      disc(g, 0, -1, 21, '#5b3a26');
      disc(g, -7.5, -4, 9, '#ecc59c'); disc(g, 7.5, -4, 9, '#ecc59c');
      oval(g, 0, 9, 14, 10.5, '#ecc59c');
      eyes(g, 0, -4, 7, 2.7);
      disc(g, -2.4, 4, 1.2, '#5b3a26'); disc(g, 2.4, 4, 1.2, '#5b3a26');
      smile(g, 0, 7, 7, 2);
    },
    child: function (g) {
      poly(g, [-13, 18, 13, 18, 18, 31, -18, 31], '#ff6fa3');
      disc(g, -21, 2, 7.5, '#2a1a14'); disc(g, 21, 2, 7.5, '#2a1a14');
      disc(g, -16, -3, 3, '#ffd84d'); disc(g, 16, -3, 3, '#ffd84d');
      disc(g, 0, -3, 20.5, '#2a1a14');
      disc(g, 0, 1, 17.5, '#d99a6c');
      g.fillStyle = '#2a1a14';
      g.beginPath(); g.arc(0, 1, 18, Math.PI * 1.05, Math.PI * 1.95); g.quadraticCurveTo(0, -9, -17.8, -2); g.fill();
      disc(g, -10, 8, 3.4, 'rgba(255,120,130,0.45)'); disc(g, 10, 8, 3.4, 'rgba(255,120,130,0.45)');
      eyes(g, 0, 3, 6.5, 2.6); smile(g, 0, 6, 6, 2);
    },
    dino: function (g) {
      poly(g, [12, 4, 31, 14, 12, 14], '#63b356');
      poly(g, [-6, -2, -1, -10, 4, -2], '#3f8f3c'); poly(g, [3, -2, 8, -9, 13, -1], '#3f8f3c');
      seg(g, -4, 14, -4, 25, '#4f9e48', 6); seg(g, 8, 14, 8, 25, '#4f9e48', 6);
      oval(g, 3, 8, 16, 11, '#74c365');
      curve(g, [-8, 4, -12, -4, -14, -10, -17, -16], '#74c365', 9);
      oval(g, -21, -18, 9, 6.5, '#74c365', -0.2);
      disc(g, -22, -20, 2.2, '#1b2440'); disc(g, -21.4, -20.6, 0.8, '#fff');
      smile(g, -24, -17, 3.5, 1.4);
    }
  };

  function creature(ctx, name, x, y, size) {
    var s = toy.sprite('cr|' + name, 128, 128, function (g) { g.translate(64, 64); g.scale(2, 2); PAINT[name](g); });
    ctx.drawImage(s, x - size / 2, y - size / 2, size, size);
  }

  // =====================================================================================================
  // Drawing: scenes
  // =====================================================================================================
  // The backgrounds are painted once (a full-screen gradient every frame is too much for an old iPad).
  function drawSky(ctx, t, dt) {
    var v = toy.view(), i, b, img;
    if (treeK < 1) {
      img = toy.sprite('sea', v.w, v.h, function (g) {
        var grad = g.createLinearGradient(0, 0, 0, v.h), x, w, fy = L.floor - v.y;
        grad.addColorStop(0, '#1d74ad'); grad.addColorStop(0.45, '#0f437f'); grad.addColorStop(1, '#06173a');
        g.fillStyle = grad;
        g.fillRect(0, 0, v.w, v.h);
        g.fillStyle = 'rgba(200,240,255,0.055)';                 // soft light from above
        for (i = 0; i < 4; i++) {
          x = v.w * (0.12 + i * 0.26); w = 40 + i * 12;
          g.beginPath(); g.moveTo(x - w * 0.4, 0); g.lineTo(x + w * 0.4, 0);
          g.lineTo(x + w * 2.2 - 90, v.h * 0.8); g.lineTo(x - w * 2.2 - 90, v.h * 0.8);
          g.closePath(); g.fill();
        }
        oval(g, v.w * 0.2, fy + 78, v.w * 0.42, 84, '#0a1c44');
        oval(g, v.w * 0.78, fy + 84, v.w * 0.46, 84, '#081638');
      });
      ctx.drawImage(img, v.x, v.y, v.w, v.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5;
      for (i = 0; i < bubbles.length; i++) {
        b = bubbles[i];
        b.y -= b.v * dt;
        if (b.y < -0.05) { b.y = 1.05; b.x = Math.random(); }
        ctx.beginPath(); ctx.arc(v.x + b.x * v.w + Math.sin(t * 1.4 + b.a) * 8, v.y + b.y * v.h, b.r, 0, PI2); ctx.stroke();
      }
    }
    if (treeK > 0) {
      img = toy.sprite('land', v.w, v.h, function (g) {
        var grad = g.createLinearGradient(0, 0, 0, v.h);
        grad.addColorStop(0, '#fff4d8'); grad.addColorStop(0.7, '#dff3e4'); grad.addColorStop(1, '#bfe6ee');
        g.fillStyle = grad;
        g.fillRect(0, 0, v.w, v.h);
      });
      ctx.globalAlpha = treeK;
      ctx.drawImage(img, v.x, v.y, v.w, v.h);
      ctx.globalAlpha = 1;
    }
  }
  function drawVent(ctx, t) {
    var x = ventX, y = L.floor + 8, i, k;
    toy.glow(ctx, x, y - 84, 120, '#ff8a3c', 0.5 + 0.14 * Math.sin(t * 2.3));
    poly(ctx, [x - 52, y + 60, x - 32, y - 36, x - 19, y - 78, x + 19, y - 78, x + 32, y - 36, x + 52, y + 60], '#3a2740');
    poly(ctx, [x - 52, y + 60, x - 32, y - 36, x - 19, y - 78, x - 8, y - 78, x - 16, y - 34, x - 26, y + 60], '#553a5c');
    oval(ctx, x, y - 78, 19, 6.5, '#ffb347');
    toy.glow(ctx, x, y - 80, 34, '#ffe9a8', 0.9);
    ctx.strokeStyle = 'rgba(255,217,160,0.7)'; ctx.lineWidth = 2;
    for (i = 0; i < 5; i++) {
      k = (t * 0.33 + i / 5) % 1;
      ctx.globalAlpha = 1 - k;
      ctx.beginPath(); ctx.arc(x + Math.sin(t * 2 + i * 2.2) * 16 * k, y - 84 - k * 190, 4 + k * 6, 0, PI2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function pocketSprite() {
    return toy.sprite('pocket', 200, 200, function (g) {
      var grad = g.createRadialGradient(100, 100, 30, 100, 100, 96);
      grad.addColorStop(0, 'rgba(170,235,255,0.10)'); grad.addColorStop(0.8, 'rgba(170,235,255,0.24)');
      grad.addColorStop(1, 'rgba(235,250,255,0.6)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(100, 100, 96, 0, PI2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3;
      g.beginPath(); g.arc(100, 100, 95, 0, PI2); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 6; g.lineCap = 'round';
      g.beginPath(); g.arc(100, 100, 78, Math.PI * 1.1, Math.PI * 1.4); g.stroke();
    });
  }
  function drawSea(ctx, t) {
    var i, j, c, a, n, s, y, x, pill, base = ctx.globalAlpha, fade = 1 - morphK, own;
    for (i = 0; i < trail.length; i++) toy.glow(ctx, trail[i].x, trail[i].y, 54, '#bfeaff', trail[i].a * 0.4);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (i = 0; i < chains.length; i++) {
      c = chains[i]; n = c.beads.length;
      ctx.globalAlpha = base * fade * (c.gather ? 1 : looseK);
      ctx.beginPath();
      for (j = 0; j < n; j++) ctx.lineTo(c.beads[j].x, c.beads[j].y + Math.sin(t * 5 + c.ph + j * 1.1) * 2.5);
      ctx.stroke();
    }
    for (i = 0; i < beads.length; i++) {
      a = beads[i];
      own = a.chain && a.chain.gather;
      ctx.globalAlpha = base * fade * (own ? 1 : looseK);
      y = a.y + (a.chain ? Math.sin(t * 5 + a.chain.ph + a.chain.beads.indexOf(a) * 1.1) * 2.5 : 0);
      if (a.hot > 0 && !a.chain) toy.glow(ctx, a.x, y, 28, '#ffffff', Math.min(1, a.hot) * 0.45);
      toy.ball(ctx, a.x, y, BEAD_R * (1 + a.pop * 0.45), BEAD_COLORS[a.c]);
    }
    if (bubK > 0) {                                      // the bubble that grows round the bits
      s = L.pr * bubK * (1 + bubWob * 0.09 * Math.sin(t * 20));
      ctx.globalAlpha = base * fade;
      ctx.drawImage(pocketSprite(), L.bub.x - s * 1.04, L.bub.y - s * 1.04 * (1 - bubWob * 0.06 * Math.sin(t * 20)), s * 2.08, s * 2.08);
    }
    if (morphK > 0) {                                    // ...and it wiggles: the first tiny blob
      ctx.globalAlpha = base * morphK;
      drawCell(ctx, L.bub.x, L.bub.y, L.pr * 0.8, 0, t, 1, 0, 1);
      ctx.globalAlpha = base * Math.sin(morphK * Math.PI);
      toy.text(ctx, '?', L.bub.x, L.bub.y - L.pr - 54 + Math.sin(t * 3) * 5, 84 * L.k, '#ffe680');
    }
    // what she has made so far: three little chains to fill, nothing to read
    ctx.globalAlpha = base * fade * looseK;
    pill = L.top + 62;
    toy.text(ctx, UI.maybe, L.cx, L.top + 20, 21, 'rgba(255,255,255,0.78)', { weight: '700' });
    for (i = 0; i < CHAIN_GOAL; i++) {
      x = L.cx + (i - (CHAIN_GOAL - 1) / 2) * 76;
      s = i === made - 1 ? 1 + countPop * 0.35 : 1;
      if (i < made) { for (j = 0; j < 3; j++) toy.ball(ctx, x + (j - 1) * 17 * s, pill + Math.sin(t * 4 + j + i) * 2, 10 * s, BEAD_COLORS[(i + j) % 5]); }
      else { ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.5; toy.rrect(ctx, x - 29, pill - 13, 58, 26, 13); ctx.stroke(); }
    }
    ctx.globalAlpha = base;
  }
  function drawDouble(ctx, t) {
    var i, c, b, x, y, w, h, s, good, a = ctx.globalAlpha;
    for (i = 0; i < leaving.length; i++) { c = leaving[i]; drawCell(ctx, c.x, c.y, c.r, c.kind, t, c.ph, 0, 1); }
    for (i = 0; i < cells.length; i++) {
      c = cells[i];
      if (c.split > 0) drawSplitting(ctx, c, t);
      else drawCell(ctx, c.x, c.y, c.r, c.kind, t, c.ph, c.pop, 1);
    }
    if (panelK <= 0) return;
    ctx.globalAlpha = a * panelK;
    toy.text(ctx, String(count), L.num.x, L.num.y, 132 * L.k * (1 + numPop * 0.25), '#fff');
    if (sumText) toy.text(ctx, sumText, L.num.x, L.num.sumY, 44 * L.k, '#ffe9a8');
    if (ask) {
      for (i = 0; i < 2; i++) {
        b = L.btn[i]; good = ask.good === i;
        s = ask.k * (1 + ask.pop[i] * 0.2 + (ask.good < 0 ? 0.03 * Math.sin(t * 4 + i * 3) : 0));
        w = L.bw * s; h = L.bh * s;
        x = b.x; y = b.y;
        ctx.globalAlpha = a * panelK * (ask.good >= 0 && !good ? 0.35 : 1);
        toy.rrect(ctx, x - w / 2, y - h / 2 + 7, w, h, 28); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
        toy.rrect(ctx, x - w / 2, y - h / 2, w, h, 28); ctx.fillStyle = good ? '#9dffb8' : '#ffffff'; ctx.fill();
        toy.text(ctx, String(ask.vals[i]), x, y + 3, 84 * L.k * s, INK);
      }
    }
    ctx.globalAlpha = a;
  }
  // The sunny home near the top of the sea and the dark home deep down by the warm vent: each painted once.
  function homeSprite(home) {
    var r = homeRect(home);
    return toy.sprite('home|' + home, r.w, r.h, function (g) {
      var i, x, a, sx = r.w / 2, sy = 62;
      g.save();
      toy.rrect(g, 0, 0, r.w, r.h, 28); g.clip();
      if (home === 'sun') {
        g.fillStyle = 'rgba(120,225,255,0.42)'; g.fillRect(0, 0, r.w, r.h);
        toy.glow(g, sx, sy, r.w * 0.7, '#fff6b0', 0.8);
        g.fillStyle = 'rgba(255,250,200,0.16)';
        for (i = 0; i < 3; i++) {
          x = r.w * (0.25 + i * 0.25);
          g.beginPath(); g.moveTo(x - 10, 0); g.lineTo(x + 10, 0);
          g.lineTo(x + 44 - i * 30, r.h); g.lineTo(x - 24 - i * 30, r.h); g.closePath(); g.fill();
        }
        for (i = 0; i < 10; i++) {                         // a big friendly sun
          a = i * PI2 / 10;
          seg(g, sx + Math.cos(a) * 46, sy + Math.sin(a) * 46, sx + Math.cos(a) * 60, sy + Math.sin(a) * 60, '#ffd84d', 7);
        }
        disc(g, sx, sy, 36, '#ffd84d');
        disc(g, sx, sy, 30, '#ffe680');
        eyes(g, sx, sy - 5, 11, 3.6); smile(g, sx, sy - 1, 12, 3);
      } else {
        g.fillStyle = 'rgba(2,6,22,0.66)'; g.fillRect(0, 0, r.w, r.h);
      }
      g.restore();
      toy.rrect(g, 1.5, 1.5, r.w - 3, r.h - 3, 27);
      g.strokeStyle = home === 'sun' ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.3)'; g.lineWidth = 3; g.stroke();
    });
  }
  function drawHomes(ctx, t) {
    var s = L.sun, d = L.dark, k = homesK, a = ctx.globalAlpha;
    ctx.globalAlpha = a * k;
    ctx.drawImage(homeSprite('sun'), s.x, s.y, s.w, s.h);
    ctx.drawImage(homeSprite('dark'), d.x, d.y, d.w, d.h);
    ctx.globalAlpha = a;
    drawVent(ctx, t);
    ctx.globalAlpha = a * k;
    toy.text(ctx, UI.sunny, s.x + s.w / 2, s.y + s.h - 26, 30, 'rgba(255,255,255,0.95)');
    toy.text(ctx, UI.dark, d.x + d.w / 2, d.y + d.h - 26, 30, 'rgba(255,255,255,0.85)');
    ctx.globalAlpha = a;
  }
  function drawHomeThings(ctx, t) {
    var R = cellR(), i, c, r, k, a = ctx.globalAlpha, br = L.broom, turn;
    if (trayK > 0) {
      ctx.globalAlpha = a * trayK;
      toy.rrect(ctx, L.cx - 64, L.tray[0].y - 58, 128, L.tray[1].y - L.tray[0].y + 116, 32);
      ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2.5; ctx.stroke();
      for (i = 0; i < 2; i++) {
        drawCell(ctx, L.tray[i].x + Math.sin(t * 40) * 7 * trayNope[i], L.tray[i].y + Math.sin(t * 2 + i * 2) * 3, 40 * L.k, i + 1, t, i * 2, trayPop[i], 1);
      }
      // the broom
      k = 1 + broomPop * 0.25;
      disc(ctx, br.x, br.y, br.r * k, 'rgba(255,255,255,0.9)');
      ctx.save();
      ctx.translate(br.x, br.y); ctx.rotate(-0.6 + Math.sin(t * 26) * 0.5 * broomPop); ctx.scale(br.r / 38 * k, br.r / 38 * k);
      seg(ctx, 0, -26, 0, 4, '#9a6a3a', 5);
      poly(ctx, [-13, 4, 13, 4, 17, 24, -17, 24], '#ffcf33');
      seg(ctx, -6, 10, -8, 23, '#d99a1e', 2); seg(ctx, 0, 10, 0, 23, '#d99a1e', 2); seg(ctx, 6, 10, 8, 23, '#d99a1e', 2);
      ctx.restore();
      ctx.globalAlpha = a;
    }
    for (i = 0; i < hcells.length; i++) {
      c = hcells[i];
      if (c.gone) continue;
      // in the lesson, the blobs of the colour she is asked about glow while they wait in the middle
      turn = mode === 'homes' && !c.home && !c.held && !locked() && ((phase === 'green' && c.kind === 1) || (phase === 'orange' && c.kind === 2));
      r = R * c.sz * (c.held ? 1.15 : 1) * (turn ? 1 + 0.05 * Math.sin(t * 5 + c.ph) : 1);
      if (turn) toy.glow(ctx, c.x, c.y, r * 2, '#ffe680', 0.5 + 0.2 * Math.sin(t * 5));
      ctx.globalAlpha = a * (c.swept ? 1 - sweepK : 1) * (c.sad ? 0.75 : 1);
      drawCell(ctx, c.x, c.y, r, c.kind, t, c.ph, c.pop, c.sad ? -1 : 1);
      ctx.globalAlpha = a;
    }
    if (drag && drag.kind) drawCell(ctx, drag.x, drag.y - 28, R * 1.15, drag.kind, t, 0, 0, 1);
  }
  function segPoint(p0, p1, u) {                          // u 0..1 along a branch: an S-bend sideways, then straight up
    var bend = Math.min(p0.y - p1.y, 30 + Math.abs(p1.x - p0.x) * 0.55), ym = p0.y - bend, up = ym - p1.y;
    var fc = bend * 1.2 / (bend * 1.2 + up), v, w, yc = p0.y - bend * 0.5;
    if (u >= fc) return { x: p1.x, y: ym - up * (fc < 1 ? (u - fc) / (1 - fc) : 0) };
    v = u / fc; w = 1 - v;
    return { x: w * w * w * p0.x + 3 * w * w * v * p0.x + 3 * w * v * v * p1.x + v * v * v * p1.x,
      y: w * w * w * p0.y + 3 * w * w * v * yc + 3 * w * v * v * yc + v * v * v * ym };
  }
  function paintSeg(g, s, k) {
    var p0 = nodePos(s.a), p1 = nodePos(s.b), j, p;
    g.strokeStyle = '#8a5a3c'; g.lineCap = 'round'; g.lineJoin = 'round';
    g.lineWidth = (15 - 8 * nodeLv(s.a)) * (0.6 + 0.4 * L.k);
    g.beginPath(); g.moveTo(p0.x, p0.y);
    for (j = 1; j <= 14; j++) { p = segPoint(p0, p1, j / 14 * k); g.lineTo(p.x, p.y); }
    g.stroke();
  }
  // Everything in the tree that has stopped moving lives in one picture: the time arrow, the grown branches, the names.
  function paintWood(g, from, to, base) {
    var W = toy.W, root = nodePos('R'), i, fs = L.dx > 100 ? 21 : 15, at;
    if (base) {
      // time runs up the page
      seg(g, 30, L.rootY + 6, 30, L.tipY + 44, 'rgba(39,57,82,0.45)', 4);
      poly(g, [30, L.tipY + 24, 20, L.tipY + 46, 40, L.tipY + 46], 'rgba(39,57,82,0.55)');
      toy.text(g, UI.today, 6, L.tipY + 8, 21, INK, { align: 'left' });
      toy.text(g, UI.longAgo, 8, L.rootY + 26, 19, INK, { align: 'left' });
      g.strokeStyle = 'rgba(39,57,82,0.3)'; g.lineWidth = 2;
      g.setLineDash([7, 7]);
      g.beginPath(); g.moveTo(72, L.tipY); g.lineTo(W - 8, L.tipY); g.stroke();
      g.setLineDash([]);
      // the sea where it began
      oval(g, root.x, L.rootY + 12, 112, 26, '#58b6dc');
      oval(g, root.x, L.rootY + 8, 90, 16, '#8fd6ee');
    }
    for (i = 0; i < SEGS.length; i++) if (SEGS[i].step >= from && SEGS[i].step < to) paintSeg(g, SEGS[i], 1);
    for (i = from; i < to; i++) {
      STEPS[i].tips.forEach(function (n) {
        at = tipPos(n);
        toy.text(g, UI.names[TIPS[n]], at.x, at.y - L.cr * 0.5 - 14, fs, INK, { weight: '700' });
      });
    }
  }
  function woodSprite() {
    return toy.sprite('wood', toy.W, toy.H, function (g) { paintWood(g, 0, tree.painted, true); });
  }
  function woodContext(clear) {
    var img = woodSprite(), g = img.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (clear) g.clearRect(0, 0, img.width, img.height);
    g.setTransform(img.width / toy.W, 0, 0, img.height / toy.H, 0, 0);
    return g;
  }
  function drawTree(ctx, t) {
    var W = toy.W, i, s, k, p, at, size, tip, lab, w, x, y, a = ctx.globalAlpha, root = nodePos('R');
    ctx.drawImage(woodSprite(), 0, 0, W, toy.H);
    // the branches growing now
    for (i = 0; i < SEGS.length; i++) {
      s = SEGS[i];
      if (s.step < tree.painted) continue;
      k = clamp((tree.k[s.step] - s.t0) / (s.t1 - s.t0), 0, 1);
      if (k > 0) paintSeg(ctx, s, k);
    }
    drawCell(ctx, root.x, L.rootY + 2, 28, 0, t, 1, 0, 1);
    // the next bud
    if (tree.step < STEPS.length && !locked()) {
      p = budPos();
      toy.glow(ctx, p.x, p.y, 74 + 12 * Math.sin(t * 5), '#ffb300', 0.85);
      toy.glow(ctx, p.x, p.y, 40, '#ffffff', 0.9);
      toy.ball(ctx, p.x, p.y, 20 + 3 * Math.sin(t * 5), '#a6e64f');
    }
    if (tree.dino > 0) {                                  // long-ago dinosaurs, on the branch that leads to the birds
      p = segPoint(nodePos('AM'), nodePos('t3'), 0.52);
      creature(ctx, 'dino', p.x + L.cr * 0.1, p.y - L.cr * 0.32, L.cr * 0.74 * tree.dino);
    }
    // everyone alive today, side by side
    for (i = 0; i < TIPS.length; i++) {
      tip = tree.tip[i];
      if (!tip) continue;
      tip.pop = Math.max(0, tip.pop - 0.04);
      at = tipPos(i);
      size = L.cr * tip.k * (1 + tip.pop * 0.3);
      y = at.y + Math.sin(t * 2 + i * 1.3) * 2 - tip.pop * 8;
      if (i === 0) drawCell(ctx, at.x, y, size * 0.4, 0, t, 3, 0, 1);
      else creature(ctx, TIPS[i], at.x, y, size);
    }
    lab = tree.label;
    if (lab && t - lab.at < 2.8) {
      k = Math.min(1, (t - lab.at) * 6, (2.8 - (t - lab.at)) * 3);
      ctx.globalAlpha = a * k;
      toy.text(ctx, lab.text, 0, -100, 27, 'rgba(0,0,0,0)');
      w = ctx.measureText(lab.text).width + 36;
      x = clamp(lab.x, w / 2 + 44, W - w / 2 - 8); y = L.tipY + 36;
      toy.rrect(ctx, x - w / 2, y - 22, w, 44, 22);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = 'rgba(39,57,82,0.25)'; ctx.lineWidth = 2; ctx.stroke();
      toy.text(ctx, lab.text, x, y + 1, 27, INK);
      ctx.globalAlpha = a;
    }
  }

  toy.draw(function (ctx, t, dt) {
    var i, r, want;
    now = t;
    want = (mode === 'homes' || mode === 'free') ? L.dark.x + L.dark.w / 2 : toy.W * (toy.portrait && mode === 'double' ? 0.39 : 0.72);
    ventX += (want - ventX) * Math.min(1, dt * 3);
    if (mode === 'sea') updateSea(t, dt);
    if (mode === 'double' || leaving.length) updateCells(t, dt);
    if (hcells.length || mode === 'homes' || mode === 'free') updateHomes(t, dt);

    if (treeK < 1) {
      ctx.globalAlpha = 1 - treeK;
      if (homesK > 0) drawHomes(ctx, t); else drawVent(ctx, t);
      if (mode === 'sea') drawSea(ctx, t);
      if (mode === 'double' || leaving.length) drawDouble(ctx, t);
      if (homesK > 0) drawHomeThings(ctx, t);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      for (i = 0; i < ripples.length; i++) {
        r = ripples[i];
        r.k += dt * 2.2;
        ctx.globalAlpha = Math.max(0, 1 - r.k) * 0.7 * (1 - treeK);
        ctx.beginPath(); ctx.arc(r.x, r.y, 12 + r.k * 62, 0, PI2); ctx.stroke();
      }
      ripples = ripples.filter(function (x) { return x.k < 1; });
      ctx.globalAlpha = 1;
    }
    if (treeK > 0) {
      ctx.globalAlpha = treeK;
      drawTree(ctx, t);
      ctx.globalAlpha = 1;
    }
  });

  toy.onStart(restart);
}());
