/* Star Dust: from the beginning of the universe to Earth, as five toys.
 *   0 stretch  she stretches space: it grows roomy and cools
 *   1 gas      she sweeps hydrogen together until gravity takes over and a star lights up
 *   2 kitchen  inside the star she squashes small atoms into bigger ones (1+1=2, 2+2+2=6, 6+2=8)
 *   3 old      she taps the old red star until it blows its atoms out into space
 *   4 disc     she sweeps dust round the young Sun into a rock that becomes Earth, then makes it rain
 * "Just play" is the star kitchen as a sandbox: fuse anything up to 10 and fill the shelf.
 * Built on shared/toy.js (read its header first). All words are in text.js.
 *
 * Each toy has its own state object (S, G, K, O, D) and one function that moves and draws it, so two
 * toys can be on screen at once while the picture zooms from one into the next.
 */
(function () {
  'use strict';

  var T = window.GAME_TEXT.en, UI = T.ui, SAY = T.narration, PROMPTS = T.stages;
  var toy = window.createToy({ title: UI.title, emoji: '🌟', stars: 5, sky: '#060718', portrait: true });

  var RED = '#ef4a3c', CYAN = '#35dcff';
  // one colour for each proton number, 1 (hydrogen) is the red proton from Atom Builder
  var COLORS = [null, RED, '#ffae2b', '#ff7ab8', '#35c878', '#9ad13a', '#6f7fa6', '#b07cff', '#3fa9ff', '#35cfc0', '#ff5fd0'];
  var HEAT = ['#ffffff', '#fff0a8', '#ffb24a', '#e0452a', '#7a1a2e'];
  var NEED = 20;
  var GOALS = [2, 6, 8], GOAL_LINES = ['helium', 'carbon', 'kitchen'];
  var FREE_PROMPT = PROMPTS[5].prompts[0];
  var STEP = 20;                     // one ruler step, and one grid square before any stretching

  // ---------- state ----------
  var L = {};                        // layout, filled in by layout()
  var scene = 'stretch';             // which toy is on screen
  var trans = null;                  // zooming from one toy to the next
  var stage = 0;
  var stageDone = false;             // the stage's goal is reached: the toy is locked until Next
  var scripted = false;              // a little scene is playing: touches only make things wiggle
  var S = {}, G = {}, K = {}, O = {}, D = {};
  var twinkles = [], blobs = [];

  (function () {
    var i;
    for (i = 0; i < 54; i++) twinkles.push({ x: Math.random(), y: Math.random(), s: 1.5 + Math.random() * 2.5, a: Math.random() * 6 });
    for (i = 0; i < 5; i++) blobs.push({ a: Math.random() * 6, b: Math.random() * 6, s: 0.2 + Math.random() * 0.25 });
  }());

  function layout() {
    var s = toy.safe(), W = toy.W, u, i, cols, rows, w;
    L.top = s.y; L.bot = s.y + s.h; L.h = s.h;
    L.cx = W / 2; L.cy = s.y + s.h / 2;
    u = L.u = Math.min(1, s.h / 560);                 // everything a little smaller on short screens
    if (toy.portrait) L.clouds = [{ x: 170, y: L.top + 150, R: 76 }, { x: 440, y: L.cy + 80, R: 145 }];
    else L.clouds = [{ x: 190, y: L.cy - 40 * u, R: 76 * u }, { x: 640, y: L.cy - 46 * u, R: 140 * u }];
    // star kitchen: a tray of three goals, or a shelf of ten in free play
    L.tray = [];
    for (i = 0; i < 3; i++) L.tray.push({ x: L.cx - 282 + i * 188, y: L.top + 2, w: 176, h: 86 });
    cols = toy.portrait ? 5 : 10; rows = 10 / cols; w = Math.min(98, (W - 24) / cols);
    if (toy.portrait) w = 146;
    L.shelf = [];
    for (i = 0; i < 10; i++) L.shelf.push({ x: L.cx - cols * w / 2 + (i % cols) * w, y: L.top + 2 + Math.floor(i / cols) * 84, w: w - 6, h: 78 });
    L.kTop = L.top + 96; L.kTopFree = L.top + rows * 84 + 8;
    L.broom = { x: W - 62, y: L.bot - 52 };
    // old star
    L.starR = Math.min(W * 0.2, s.h * 0.2);
    // dust disc
    L.rx = Math.min(W * 0.38, 390); L.ry = Math.min(s.h * 0.27, L.rx * 0.6);
    L.dy = L.cy + 18 * u;
    L.earth = { x: L.cx, y: L.cy + 62 * u, r: Math.min(122, s.h * 0.2) };
    L.sunFar = { x: W * 0.13, y: L.top + 66 };
  }
  toy.onResize(layout);

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function locked() { return scripted || stageDone || toy.busy() || !!trans; }
  function wrap(a) {
    a = a % (Math.PI * 2);
    if (a > Math.PI) a -= Math.PI * 2;
    if (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // ---------- the story ----------
  function completeStage(line, x, y) {
    stageDone = true;
    toy.star(stage);
    toy.burst(x, y, { count: 26, speed: 420, size: 13 });
    toy.explain(SAY[line], function () { toy.next(UI.next, nextStage); });
  }
  // The picture zooms from the toy on screen into (or out to) the next one.
  function go(to, kind, x, y, prompt) {
    scripted = true;
    INIT[to]();
    toy.prompt(prompt);
    trans = { from: scene, to: to, k: 0, kind: kind, x: x, y: y };
    toy.tween(1400, function (k) { trans.k = k; }, function () {
      scene = to; trans = null; scripted = false;
    });
  }
  function nextStage() {
    var c;
    if (stage === 4) { toy.finale(UI.finaleTitle, UI.finaleText, { again: restart, play: startFree }); return; }
    stage++;
    stageDone = false;
    toy.stage(stage);
    if (stage === 1) go('gas', 'in', L.cx, L.cy, PROMPTS[1].prompts[0]);
    else if (stage === 2) { c = L.clouds[G.star]; go('kitchen', 'in', c.x, c.y, PROMPTS[2].prompts[0]); }
    else if (stage === 3) go('old', 'out', L.cx, L.cy, PROMPTS[3].prompts[0]);
    else go('disc', 'in', L.cx + 120, L.cy - 60, PROMPTS[4].prompts[0]);
  }
  function restart() {
    stage = 0; stageDone = false; scripted = false; trans = null;
    scene = 'stretch';
    INIT.stretch();
    toy.stage(0);
    toy.prompt(PROMPTS[0].prompts[0]);
  }
  function startFree() {
    stageDone = false;
    toy.stage(5);
    K.wantFree = true;
    go('kitchen', 'in', L.sunFar.x, L.sunFar.y, FREE_PROMPT);
  }

  // =====================================================================================
  // 0. STRETCH SPACE
  // =====================================================================================
  function initStretch() {
    var i, a, r;
    S = { p: 0, a: 1, goal: 1, specks: [], drag: null, pulse: 0 };
    // the two marked specks sit two squares apart; every speck keeps its place on the grid
    S.specks.push({ u: -1, v: 0.5 }, { u: 1, v: 0.5 });
    for (i = 0; i < 74; i++) {
      a = Math.random() * Math.PI * 2; r = Math.sqrt(Math.random()) * 7.6;
      S.specks.push({ u: Math.cos(a) * r, v: Math.sin(a) * r });
    }
  }
  function stretchBy(dp) {
    S.pulse = 1;
    if (stageDone || toy.busy()) { S.goal = Math.min(5, S.goal + dp * 1.5); return; }   // it never stops stretching
    if (scripted) return;
    S.p = Math.min(1, S.p + dp);
    S.goal = 1 + 3 * S.p;
    toy.progress();
    if (S.p >= 1) {
      scripted = true;
      toy.after(700, function () { scripted = false; completeStage('stretch', L.cx, L.cy); });
    }
  }
  function drawStretch(ctx, t, dt) {
    var cx = L.cx, cy = L.cy, i, d, half, x, y, sp, ga = ctx.globalAlpha, v = toy.view();
    if (stageDone) S.goal = Math.min(5, S.goal + dt * 0.035);
    S.a += (S.goal - S.a) * Math.min(1, dt * 4);
    S.pulse = Math.max(0, S.pulse - dt * 3);
    var a = S.a, cell = STEP * a, R = 8.5 * cell, heat = clamp01((a - 1) / 3);
    // the glow: white-hot when squashed, orange, then dark as there is more room
    var hi = Math.min(3, Math.floor(heat * 4)), f = heat * 4 - hi, bright = 1 - 0.8 * heat;
    var gr = R * (1.3 + 0.03 * Math.sin(t * 3));
    if (f < 0.98) toy.glow(ctx, cx, cy, gr, HEAT[hi], bright * (1 - f));
    if (f > 0.02) toy.glow(ctx, cx, cy, gr, HEAT[hi + 1], bright * f);
    if (heat < 0.6) {                                  // extra layers only while the patch is small and hot
      toy.glow(ctx, cx, cy, R * 0.95, HEAT[hi], bright * (1 - f));
      toy.glow(ctx, cx, cy, R * 0.7, '#ffffff', (1 - heat) * (1 - heat));
    }
    // the grid: its squares grow with space
    ctx.strokeStyle = 'rgba(120,190,255,' + (0.2 + 0.16 * heat) + ')';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (i = -8; i <= 8; i++) {
      d = i * cell;
      half = Math.sqrt(R * R - d * d);
      if (cx + d > v.x && cx + d < v.x + v.w) { ctx.moveTo(cx + d, cy - half); ctx.lineTo(cx + d, cy + half); }
      if (cy + d > v.y && cy + d < v.y + v.h) { ctx.moveTo(cx - half, cy + d); ctx.lineTo(cx + half, cy + d); }
    }
    ctx.stroke();
    // little arrows that say "pull outwards"
    if (!stageDone && S.p < 1) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.75 * (1 - S.p * 0.6)) + ')'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (i = 0; i < 4; i++) {
        x = i === 0 ? 1 : i === 1 ? -1 : 0; y = i === 2 ? 1 : i === 3 ? -1 : 0;
        d = Math.min(R + 26, (x ? toy.W / 2 : L.h / 2) - 34) + 7 * Math.sin(t * 4);
        ctx.moveTo(cx + x * d - y * 13, cy + y * d - x * 13);
        ctx.lineTo(cx + x * (d + 13), cy + y * (d + 13));
        ctx.lineTo(cx + x * d + y * 13, cy + y * d + x * 13);
      }
      ctx.stroke();
    }
    // the specks: always the same size, only farther apart
    for (i = 2; i < S.specks.length; i++) {
      sp = S.specks[i];
      x = cx + sp.u * cell; y = cy + sp.v * cell;
      if (x < v.x - 8 || x > v.x + v.w + 8 || y < v.y - 8 || y > v.y + v.h + 8) continue;
      toy.ball(ctx, x, y, 4.5, RED);
    }
    // the two marked specks and the ruler between them
    var x0 = cx + S.specks[0].u * cell, x1 = cx + S.specks[1].u * cell, my = cy + S.specks[0].v * cell;
    var gap = x1 - x0, n = Math.round(gap / STEP), ry = my + 22, k;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    toy.rrect(ctx, x0 - 5, ry - 5, gap + 10, 22, 6); ctx.fill();
    for (i = 0; i * STEP < gap - 0.5; i++) {
      k = Math.min(STEP, gap - i * STEP);
      ctx.fillStyle = i % 2 ? '#ffffff' : '#ffd84d';
      ctx.fillRect(x0 + i * STEP, ry, k - 1.5, 12);
    }
    for (i = 0; i < 2; i++) {
      x = i ? x1 : x0;
      toy.glow(ctx, x, my, 22, '#ffd84d', 0.8);
      toy.ball(ctx, x, my, 7, '#ffd84d');
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, my, 11 + S.pulse * 3, 0, Math.PI * 2); ctx.stroke();
    }
    k = 1 + S.pulse * 0.15;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    toy.rrect(ctx, cx - 112, ry + 26, 224, 54, 27); ctx.fill();
    toy.text(ctx, String(n), cx - 72, ry + 54, 44 * k, '#ffd84d');
    toy.text(ctx, UI.steps, cx + 26, ry + 54, 25, '#ffffff', { weight: '700' });
    ctx.globalAlpha = ga;
  }

  // =====================================================================================
  // 1. LIGHT A STAR
  // =====================================================================================
  function initGas() {
    var i, sp, tries;
    G = { clouds: [{ n: 0, sq: 0, lit: 0, pop: 0 }, { n: 0, sq: 0, lit: 0, pop: 0 }], specks: [], finger: null, star: -1,
      flash: 0, spawn: 0 };
    for (i = 0; i < 5; i++) {
      G.specks.push({ x: L.clouds[0].x, y: L.clouds[0].y, vx: 0, vy: 0, c: 0, slot: i, held: false, ox: 0, oy: 0, pop: 0 });
      G.clouds[0].n++;
    }
    for (i = 0; i < 30; i++) {
      tries = 0;
      do {
        sp = { x: 30 + Math.random() * (toy.W - 60), y: L.top + 24 + Math.random() * (L.h - 48) };
      } while (++tries < 20 && (dist(sp.x, sp.y, L.clouds[0].x, L.clouds[0].y) < L.clouds[0].R + 30 ||
        dist(sp.x, sp.y, L.clouds[1].x, L.clouds[1].y) < L.clouds[1].R + 30));
      addSpeck(sp.x, sp.y, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30);
    }
  }
  function addSpeck(x, y, vx, vy) {
    G.specks.push({ x: x, y: y, vx: vx, vy: vy, c: -1, slot: 0, held: false, ox: 0, oy: 0, pop: 0 });
  }
  function reach(i) { return L.clouds[i].R + (i ? 30 + G.clouds[i].n * 7 : 10 + G.clouds[i].n); }      // how far the clump's gravity pulls
  function lightStar(i) {
    var cl = G.clouds[i], g = L.clouds[i];
    G.star = i;
    scripted = true;
    toy.tween(900, function (k) { cl.sq = k; }, function () {
      G.flash = 1;
      toy.tween(500, function (k) { cl.lit = k; }, null, toy.ease.outBack);
      toy.burst(g.x, g.y, { count: 18, speed: 380, colors: ['#ffd84d', '#ffffff', '#ffb24a'] });
      toy.after(350, function () { scripted = false; completeStage('star', g.x, g.y); });
    });
  }
  function grab(x, y, r) {
    var i, sp, n = 0;
    for (i = 0; i < G.specks.length; i++) if (G.specks[i].held) n++;
    for (i = 0; i < G.specks.length && n < 9; i++) {
      sp = G.specks[i];
      if (sp.c >= 0 || sp.held || dist(sp.x, sp.y, x, y) > r) continue;
      sp.held = true; sp.pop = 1; n++;
      sp.ox = (sp.x - x) * 0.5; sp.oy = (sp.y - y) * 0.5;
    }
  }
  // Point at the free speck with the most neighbours, so one sweep brings a handful.
  function gasHint() {
    var i, j, sp, o, d, score, best = null, bs = -1e9, g = L.clouds[1];
    if (locked()) return null;
    for (i = 0; i < G.specks.length; i++) {
      sp = G.specks[i];
      if (sp.c >= 0 || sp.held) continue;
      if (sp.x < 24 || sp.x > toy.W - 24 || sp.y < L.top + 10 || sp.y > L.bot - 10) continue;
      d = dist(sp.x, sp.y, g.x, g.y);
      if (d < g.R * 0.8) continue;                       // gravity already has this one
      score = -d / 400;
      for (j = 0; j < G.specks.length; j++) {
        o = G.specks[j];
        if (o.c < 0 && dist(o.x, o.y, sp.x, sp.y) < 95) score++;
      }
      if (score > bs) { bs = score; best = sp; }
    }
    return best ? { x: best.x, y: best.y, toX: g.x, toY: g.y } : null;
  }
  function updateGas(t, dt) {
    var i, c, sp, g, cl, d, pull, free = 0, v, a, slotR, tx, ty, sv = toy.view();
    for (i = 0; i < G.specks.length; i++) {
      sp = G.specks[i];
      sp.pop = Math.max(0, sp.pop - dt * 4);
      if (sp.c >= 0) {                                   // in a clump: packed round its middle, jiggling
        g = L.clouds[sp.c]; cl = G.clouds[sp.c];
        slotR = 11.5 * L.u * (1 - 0.75 * cl.sq) * Math.sqrt(sp.slot + 0.5);
        a = sp.slot * 2.39996 + t * 0.35;
        tx = g.x + Math.cos(a) * slotR + Math.sin(t * 3 + sp.slot) * 2.5;
        ty = g.y + Math.sin(a) * slotR + Math.cos(t * 2.6 + sp.slot * 2) * 2.5;
        sp.x += (tx - sp.x) * Math.min(1, dt * 7); sp.y += (ty - sp.y) * Math.min(1, dt * 7);
        continue;
      }
      free++;
      if (sp.held && G.finger) {
        sp.x += (G.finger.x + sp.ox - sp.x) * Math.min(1, dt * 20);
        sp.y += (G.finger.y + sp.oy - sp.y) * Math.min(1, dt * 20);
        sp.vx = sp.vy = 0;
      } else {
        sp.vx += (Math.random() - 0.5) * 70 * dt; sp.vy += (Math.random() - 0.5) * 70 * dt;
      }
      for (c = 0; c < 2; c++) {
        g = L.clouds[c]; cl = G.clouds[c];
        if (stageDone || G.star >= 0) break;
        d = dist(sp.x, sp.y, g.x, g.y) || 1;
        if (d < 24 * L.u + Math.sqrt(cl.n) * 9 * L.u) {       // caught
          sp.c = c; sp.slot = cl.n; sp.held = false; sp.pop = 1;
          cl.n++; cl.pop = 1;
          toy.progress();
          if (cl.n >= NEED) lightStar(c);
          break;
        }
        if (sp.held) continue;
        pull = d < g.R ? 560 : d < reach(c) ? (c ? 50 + cl.n * 20 : 30 + cl.n * 4) : 0;
        sp.vx += (g.x - sp.x) / d * pull * dt; sp.vy += (g.y - sp.y) / d * pull * dt;
      }
      if (sp.c >= 0 || sp.held) continue;
      sp.vx *= 1 - Math.min(1, dt * 1.1); sp.vy *= 1 - Math.min(1, dt * 1.1);
      v = Math.sqrt(sp.vx * sp.vx + sp.vy * sp.vy);
      if (v > 300) { sp.vx *= 300 / v; sp.vy *= 300 / v; }
      sp.x += sp.vx * dt; sp.y += sp.vy * dt;
      if (sp.x < 16 && sp.vx < 0) sp.vx = Math.abs(sp.vx) + 8;
      if (sp.x > toy.W - 16 && sp.vx > 0) sp.vx = -Math.abs(sp.vx) - 8;
      if (sp.y < L.top + 12) sp.vy = Math.abs(sp.vy) + 8;
      if (sp.y > L.bot - 12) sp.vy = -Math.abs(sp.vy) - 8;
    }
    // more gas drifts in from the sides, so there is always enough
    G.spawn -= dt;
    if (free < 14 && G.spawn <= 0 && G.star < 0) {
      G.spawn = 0.45;
      // (from the big cloud's side, so the little clump does not grow by itself)
      if (Math.random() < 0.6) addSpeck(sv.x + sv.w + 10, L.top + 20 + Math.random() * (L.h - 40), -90, 0);
      else if (Math.random() < 0.5) addSpeck(toy.W * (0.5 + Math.random() * 0.45), sv.y - 10, 0, 90);
      else addSpeck(toy.W * (0.5 + Math.random() * 0.45), sv.y + sv.h + 10, 0, -90);
    }
    G.flash = Math.max(0, G.flash - dt * 1.6);
  }
  function plus(ctx, x, y, r) {
    var w = r * 1.05, h = r * 0.3;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.fillRect(x - h / 2, y - w / 2, h, w);
  }
  // ten-frames: two rows of five, as many frames as the number needs
  function tenFrames(ctx, x, y, n, need, color, cell) {
    var frames = need / 10, w = cell * 5, gap = cell * 0.7, x0 = x - (frames * w + (frames - 1) * gap) / 2, f, i, px, py;
    for (f = 0; f < frames; f++) {
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      toy.rrect(ctx, x0 + f * (w + gap) - 3, y - 3, w + 6, cell * 2 + 6, 6); ctx.fill();
      for (i = 0; i < 10; i++) {
        px = x0 + f * (w + gap) + (i % 5 + 0.5) * cell; py = y + (Math.floor(i / 5) + 0.5) * cell;
        if (f * 10 + i < n) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(px, py, cell * 0.38, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(px - 2, py - 2, 4, 4); }
      }
    }
  }
  function rays(ctx, x, y, r0, r1, count, spin, color, width) {
    var i, a;
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
    ctx.beginPath();
    for (i = 0; i < count; i++) {
      a = spin + i * Math.PI * 2 / count;
      ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
      ctx.lineTo(x + Math.cos(a) * (i % 2 ? r1 : r1 * 0.82), y + Math.sin(a) * (i % 2 ? r1 : r1 * 0.82));
    }
    ctx.stroke();
  }
  function drawGas(ctx, t, dt) {
    var i, c, g, cl, sp, r, ga = ctx.globalAlpha, u = L.u, warm, by;
    updateGas(t, dt);
    toy.glow(ctx, toy.W * 0.78, L.top + L.h * 0.2, 400, '#7a4bd6', 0.2 + 0.03 * Math.sin(t * 0.7));
    toy.glow(ctx, toy.W * 0.25, L.bot - 60, 430, '#2b6cff', 0.17);
    toy.glow(ctx, toy.W * 0.55, L.cy + 90, 300, '#d64b9a', 0.1);
    for (c = 0; c < 2; c++) {
      g = L.clouds[c]; cl = G.clouds[c];
      cl.pop = Math.max(0, cl.pop - dt * 4);
      // how far its gravity reaches, and the cloud outline
      if (G.star < 0) {
        ctx.strokeStyle = 'rgba(160,220,255,0.12)'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(g.x, g.y, reach(c) - 3, 0, Math.PI * 2); ctx.stroke();
      }
      toy.glow(ctx, g.x, g.y, g.R * 1.7, '#5aa0ff', 0.34 + 0.05 * Math.sin(t * 2 + c));
      ctx.strokeStyle = 'rgba(180,230,255,' + (G.star === c ? 0.15 : 0.75) + ')'; ctx.lineWidth = 3.5;
      ctx.setLineDash([10, 9]);
      ctx.beginPath(); ctx.arc(g.x, g.y, g.R * (1 + 0.012 * Math.sin(t * 2 + c * 2)), t * 0.1, t * 0.1 + Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      // the clump warms as it grows
      warm = Math.min(1, cl.n / NEED);
      if (cl.n) toy.glow(ctx, g.x, g.y, (40 + cl.n * 4.2) * u * (1 - cl.sq * 0.4), '#ff9a4a', 0.25 + warm * 0.6 + cl.sq * 0.2);
    }
    for (i = 0; i < G.specks.length; i++) {
      sp = G.specks[i];
      if (sp.c >= 0 && G.clouds[sp.c].lit > 0.6) continue;
      r = 8.5 * u * (1 + sp.pop * 0.5);
      toy.glow(ctx, sp.x, sp.y, r * 2.6, CYAN, sp.held ? 0.95 : 0.6);
      toy.ball(ctx, sp.x, sp.y, r, RED);
      plus(ctx, sp.x, sp.y, r);
    }
    for (c = 0; c < 2; c++) {
      g = L.clouds[c]; cl = G.clouds[c];
      if (cl.lit > 0) {
        r = 54 * u * cl.lit * (1 + 0.03 * Math.sin(t * 5));
        toy.glow(ctx, g.x, g.y, r * 3.4, '#ffd84d', 0.75);
        rays(ctx, g.x, g.y, r * 1.2, r * 2.1, 12, t * 0.4, 'rgba(255,226,122,0.85)', 6 * u);
        toy.ball(ctx, g.x, g.y, r, '#ffd84d');
        toy.glow(ctx, g.x, g.y, r * 0.9, '#ffffff', 0.7);
      }
      // the counter: how many it holds, of the twenty it needs
      by = g.y + g.R + 16 * u;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      toy.rrect(ctx, g.x - 148 * u, by - 6, 296 * u, 50 * u + 4, 14); ctx.fill();
      toy.text(ctx, String(cl.n), g.x - 112 * u, by + 21 * u, 40 * u * (1 + cl.pop * 0.25), cl.n >= NEED ? '#ffd84d' : '#ffffff');
      tenFrames(ctx, g.x + 38 * u, by + 3 * u, cl.n, NEED, cl.n >= NEED ? '#ffd84d' : RED, 17 * u);
    }
    if (G.flash > 0 && G.star >= 0) {
      g = L.clouds[G.star];
      toy.glow(ctx, g.x, g.y, 180 + (1 - G.flash) * 520, '#ffffff', G.flash);
    }
    ctx.globalAlpha = ga;
  }

  // =====================================================================================
  // 2. STAR KITCHEN (and free play)
  // =====================================================================================
  function initKitchen() {
    var i, free = !!K.wantFree;
    K = { free: free, balls: [], sel: null, drag: null, goal: 0, made: {}, pops: {}, sums: [], flashes: [], lights: [],
      spawn: 0, allTold: false, sweep: 0, wantFree: false };
    for (i = 0; i < (free ? 9 : 8); i++) {
      newBall(1, 80 + Math.random() * (toy.W - 160), kTop() + 50 + Math.random() * (L.bot - kTop() - 100),
        (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 80);
    }
    if (free) { K.made[1] = true; }
  }
  function kTop() { return K.free ? L.kTopFree : L.kTop; }
  function newBall(n, x, y, vx, vy) {
    var b = { n: n, x: x, y: y, vx: vx, vy: vy, r: (27 + n * 2.6) * L.u, pop: 0, wob: 0, bad: null, gone: 0, born: 0 };
    K.balls.push(b);
    return b;
  }
  function dropBall(b) {
    var at = K.balls.indexOf(b);
    if (at >= 0) K.balls.splice(at, 1);
    if (K.sel === b) K.sel = null;
  }
  function usable(b) { return !b.bad && !b.gone && !(K.drag && K.drag.ball === b); }
  function inside(b) { return b.x > 36 && b.x < toy.W - 36 && b.y > kTop() && b.y < L.bot; }
  function ballAt(x, y, not, slack) {
    var i, b, d, best = null, bd = 1e9;
    for (i = 0; i < K.balls.length; i++) {
      b = K.balls[i];
      if (b === not || b.bad || b.gone) continue;
      d = dist(b.x, b.y, x, y) - b.r;
      if (d < slack && d < bd) { bd = d; best = b; }
    }
    return best;
  }
  function count(n) {
    var i, c = 0;
    for (i = 0; i < K.balls.length; i++) if (K.balls[i].n === n && !K.balls[i].gone && !K.balls[i].bad) c++;
    return c;
  }
  function pick(n, not) {
    for (var i = 0; i < K.balls.length; i++) {
      if (K.balls[i].n === n && K.balls[i] !== not && usable(K.balls[i]) && inside(K.balls[i])) return K.balls[i];
    }
    return null;
  }
  function useful(s) { return s === 2 || s === 4 || s === 6 || s === 8; }
  function tryFuse(a, b) {
    var s = a.n + b.n, hi = Math.max(a.n, b.n), lo = Math.min(a.n, b.n), x = b.x, y = b.y, c, d, line = SAY['s' + hi + '_' + lo];
    if (K.free && s > 10) {                              // too big for this kitchen: they bounce apart
      d = dist(a.x, a.y, b.x, b.y) || 1;
      a.vx = (a.x - b.x) / d * 160; a.vy = (a.y - b.y) / d * 160 - 30;
      b.vx = -a.vx; b.vy = -a.vy;
      a.wob = b.wob = 1;
      toy.miss();
      toy.say(SAY.big);
      return;
    }
    dropBall(a); dropBall(b);
    c = newBall(s, x, y, (a.vx + b.vx) * 0.3, (a.vy + b.vy) * 0.3);
    c.pop = 1;
    K.sums.push({ text: hi + ' + ' + lo + ' = ' + s, x: x, y: y - c.r - 34, age: 0 });
    K.flashes.push({ x: x, y: y, age: 0 });
    d = Math.random() * Math.PI * 2;
    K.lights.push({ x: x, y: y, vx: Math.cos(d) * 520, vy: Math.sin(d) * 520, age: 0 });
    toy.burst(x, y, { count: 7, size: 8, speed: 220, colors: ['#ffffff', '#fff0a8'] });
    if (!K.free && !useful(s)) {                         // not a step towards the goal: it falls apart again
      c.bad = { a: a.n, b: b.n, t: 0.85 };
      if (line) toy.say(line);
      return;
    }
    toy.progress();
    if (K.free) {
      if (!K.made[s]) { K.made[s] = true; K.pops[s] = 1; toy.burst(shelfBall(s).x, shelfBall(s).y, { count: 8, size: 8, speed: 200 }); }
      toy.say(line);
      if (!K.allTold && allMade()) {
        K.allTold = true;
        toy.after(1900, function () {
          toy.burst(L.cx, L.top + 60, { count: 30, speed: 460, size: 13 });
          toy.say(SAY.all);
        });
      }
      return;
    }
    if (s === GOALS[K.goal]) goalDone(c);
    else toy.say(line);
  }
  function allMade() {
    for (var n = 1; n <= 10; n++) if (!K.made[n]) return false;
    return true;
  }
  function goalDone(ball) {
    var g = GOALS[K.goal], slot = L.tray[K.goal];
    K.made[g] = true; K.pops[g] = 1;
    toy.burst(slot.x + slot.w / 2, slot.y + slot.h / 2, { count: 10, size: 9, speed: 240 });
    if (K.goal === 2) { completeStage('kitchen', ball.x, ball.y); return; }
    toy.explain(SAY[GOAL_LINES[K.goal]], function () {
      var i;
      K.goal++;
      toy.prompt(PROMPTS[2].prompts[K.goal]);
      for (i = 0; i < K.balls.length; i++) {             // she got there already while experimenting
        if (K.balls[i].n === GOALS[K.goal] && usable(K.balls[i])) { goalDone(K.balls[i]); return; }
      }
    });
  }
  function splitBack(c) {
    var a, b, ang = Math.random() * Math.PI;
    dropBall(c);
    a = newBall(c.bad.a, c.x - Math.cos(ang) * 20, c.y - Math.sin(ang) * 20, -Math.cos(ang) * 190, -Math.sin(ang) * 190);
    b = newBall(c.bad.b, c.x + Math.cos(ang) * 20, c.y + Math.sin(ang) * 20, Math.cos(ang) * 190, Math.sin(ang) * 190);
    a.pop = b.pop = 1;
    toy.burst(c.x, c.y, { count: 9, size: 8, speed: 210, gravity: 60, colors: ['#ffffff', '#d7dcea'] });
    toy.miss();
  }
  function spawnEdge(n) {
    var v = toy.view(), left = Math.random() < 0.5, top = kTop();
    newBall(n, left ? v.x - 50 : v.x + v.w + 50, top + 60 + Math.random() * Math.max(10, L.bot - top - 120), left ? 150 : -150,
      (Math.random() - 0.5) * 50);
  }
  function floatAway(n) {
    for (var i = 0; i < K.balls.length; i++) {
      if (K.balls[i].n === n && usable(K.balls[i]) && K.balls[i] !== K.sel) { K.balls[i].gone = 0.01; return true; }
    }
    return false;
  }
  function sweepAll() {
    var i;
    K.sweep = 1; K.sel = null;
    for (i = 0; i < K.balls.length; i++) if (!K.balls[i].gone) K.balls[i].gone = 0.01 + Math.random() * 0.2;
    toy.progress();
  }
  function kitchenHint() {
    var a = null, b = null, g;
    if (K.free || locked()) return null;
    g = GOALS[K.goal];
    if (g === 6 && pick(4) && pick(2)) { a = pick(2); b = pick(4); }
    else if (g === 6 && count(2) >= 2) { a = pick(2); b = pick(2, a); }
    else if (g === 8 && pick(6) && pick(2)) { a = pick(2); b = pick(6); }
    else if (g === 8 && !pick(6) && count(4) >= 2) { a = pick(4); b = pick(4, a); }
    else { a = pick(1); b = a ? pick(1, a) : null; }
    if (!a || !b) return null;
    return { x: a.x, y: a.y, toX: b.x, toY: b.y + 24 };
  }
  function updateKitchen(t, dt) {
    var i, j, a, b, d, D, dx, dy, sp, push, top = kTop(), ones = 0, twos = 0, live = 0, big = 0, s;
    for (i = K.balls.length - 1; i >= 0; i--) {
      a = K.balls[i];
      a.born += dt;
      a.pop = Math.max(0, a.pop - dt * 3);
      a.wob = Math.max(0, a.wob - dt * 2);
      if (a.gone) {
        a.gone += dt * 1.6; a.y -= 240 * dt; a.x += Math.sin(t * 9 + i) * 3;
        if (a.gone >= 1) dropBall(a);
        continue;
      }
      if (a.bad) {
        a.bad.t -= dt; a.wob = 1;
        if (a.bad.t <= 0) splitBack(a);
        continue;
      }
      live++;
      if (a.n === 1) ones++;
      if (a.n === 2) twos++;
      if (a.n > big) big = a.n;
      if (K.drag && K.drag.ball === a) continue;
      sp = Math.sqrt(a.vx * a.vx + a.vy * a.vy) || 1;
      s = 1 + (26 - sp) / sp * Math.min(1, dt * 1.6);     // settle to a slow drift
      a.vx *= s; a.vy *= s;
      a.x += a.vx * dt; a.y += a.vy * dt;
      if (a.x < 30 + a.r && a.vx < 0) a.vx = -a.vx;
      if (a.x > toy.W - 30 - a.r && a.vx > 0) a.vx = -a.vx;
      if (a.y < top + a.r && a.vy < 0) a.vy = -a.vy;
      if (a.y > L.bot - 20 - a.r && a.vy > 0) a.vy = -a.vy;
    }
    for (i = 0; i < K.balls.length; i++) {
      for (j = i + 1; j < K.balls.length; j++) {
        a = K.balls[i]; b = K.balls[j];
        if (!usable(a) || !usable(b)) continue;
        D = a.r + b.r + 4;
        d = dist(a.x, a.y, b.x, b.y);
        if (d >= D || d < 0.01) continue;
        dx = (b.x - a.x) / d; dy = (b.y - a.y) / d;
        push = (D - d) * 0.5;
        a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
        a.vx -= dx * 14; a.vy -= dy * 14; b.vx += dx * 14; b.vy += dy * 14;
      }
    }
    // small atoms keep drifting in from the sides, so she can never get stuck
    K.spawn -= dt;
    K.sweep = Math.max(0, K.sweep - dt * 2);
    if (K.spawn <= 0 && scene === 'kitchen' && !trans) {
      if (K.free) {
        if (live < 14 && ones < 5) { spawnEdge(1); K.spawn = 0.5; }
        else if (live >= 14 && ones < 2 && floatAway(big)) K.spawn = 0.8;
      } else if (!stageDone) {
        if (live >= 13 && (ones < 4 || twos < 2)) { if (!floatAway(4)) floatAway(1); K.spawn = 0.5; }
        else if (ones < 5) { spawnEdge(1); K.spawn = 0.6; }
        else if (K.goal >= 1 && twos < 2) { spawnEdge(2); K.spawn = 0.6; }
      }
    }
    for (i = 0; i < K.sums.length; i++) K.sums[i].age += dt;
    for (i = 0; i < K.flashes.length; i++) K.flashes[i].age += dt;
    for (i = 0; i < K.lights.length; i++) { a = K.lights[i]; a.age += dt; a.x += a.vx * dt; a.y += a.vy * dt; }
    K.sums = K.sums.filter(function (q) { return q.age < 2.2; });
    K.flashes = K.flashes.filter(function (q) { return q.age < 0.45; });
    K.lights = K.lights.filter(function (q) { return q.age < 1.2; });
    for (i = 1; i <= 10; i++) if (K.pops[i]) K.pops[i] = Math.max(0, K.pops[i] - dt * 2.5);
  }
  function disc(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  function poly(ctx, pts, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath(); ctx.fill();
  }
  function atomBall(ctx, x, y, r, n, wob, t) {
    var dx = wob ? Math.sin(t * 38) * 5 * wob : 0;
    toy.ball(ctx, x + dx, y, r, COLORS[n] || '#c9ccd6');
    toy.text(ctx, String(n), x + dx, y + r * 0.04, r * (n > 9 ? 0.9 : 1.12), '#ffffff');
  }
  // what the atom is found in: the same little pictures as Atom Builder
  function idea(ctx, n, x, y, t) {
    var i, a, ga = ctx.globalAlpha;
    if (n === 2) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y + 6); ctx.quadraticCurveTo(x + 6, y + 18, x - 2, y + 30); ctx.stroke();
      ctx.save(); ctx.translate(x, y - 12); ctx.scale(1, 1.18);
      toy.ball(ctx, 0, 0, 17, RED);
      ctx.restore();
    } else if (n === 6) {
      ctx.save();
      ctx.translate(x - 4, y); ctx.rotate(-0.8);
      ctx.fillStyle = '#ffcf33'; ctx.fillRect(-6, -22, 12, 32);
      ctx.fillStyle = '#ff8fa8'; ctx.fillRect(-6, -29, 12, 7);
      poly(ctx, [-6, 10, 6, 10, 0, 24], '#f3d5a8'); poly(ctx, [-3, 17, 3, 17, 0, 24], '#333');
      ctx.restore();
      poly(ctx, [x + 6, y + 2, x + 22, y + 2, x + 27, y + 9, x + 14, y + 25, x + 1, y + 9], '#8fe3ff');
      poly(ctx, [x + 6, y + 2, x + 22, y + 2, x + 19, y + 9, x + 9, y + 9], '#d8f6ff');
    } else if (n === 8) {
      for (i = 0; i < 3; i++) {
        a = (t * 0.5 + i / 3) % 1;
        ctx.globalAlpha = ga * (1 - a * 0.8);
        disc(ctx, x - 16 + a * 34, y + 12 - a * 24, 5 + a * 10, '#dff6ff');
        disc(ctx, x - 6 + a * 34, y + 9 - a * 24, 4 + a * 8, '#dff6ff');
      }
      ctx.globalAlpha = ga;
    }
  }
  function shelfBall(n) {
    var s = L.shelf[n - 1];
    return { x: s.x + s.w / 2, y: s.y + 30 };
  }
  function drawTray(ctx, t) {
    var i, s, g, k, on, ga = ctx.globalAlpha;
    if (K.free) {
      for (i = 1; i <= 10; i++) {
        s = L.shelf[i - 1]; on = !!K.made[i]; k = 1 + (K.pops[i] || 0) * 0.35;
        toy.rrect(ctx, s.x, s.y, s.w, s.h, 16);
        ctx.fillStyle = on ? 'rgba(255,255,255,0.26)' : 'rgba(0,0,0,0.22)'; ctx.fill();
        if (on) atomBall(ctx, s.x + s.w / 2, s.y + 30, 23 * k, i, 0, t);
        else {
          ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 6]);
          ctx.beginPath(); ctx.arc(s.x + s.w / 2, s.y + 30, 22, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          toy.text(ctx, String(i), s.x + s.w / 2, s.y + 31, 24, 'rgba(255,255,255,0.6)');
        }
        toy.text(ctx, UI.elements[i - 1], s.x + s.w / 2, s.y + 66, 15, on ? '#ffffff' : 'rgba(255,255,255,0.55)');
      }
      return;
    }
    for (i = 0; i < 3; i++) {
      s = L.tray[i]; g = GOALS[i]; on = !!K.made[g]; k = 1 + (K.pops[g] || 0) * 0.35;
      toy.rrect(ctx, s.x, s.y, s.w, s.h, 20);
      ctx.fillStyle = on ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.25)'; ctx.fill();
      if (i === K.goal && !on) {                         // the one to make now
        ctx.strokeStyle = 'rgba(255,240,168,' + (0.65 + 0.35 * Math.sin(t * 5)) + ')'; ctx.lineWidth = 5; ctx.stroke();
      }
      if (on) {
        atomBall(ctx, s.x + 46, s.y + 34, 28 * k, g, 0, t);
        idea(ctx, g, s.x + 128, s.y + 30, t);
        toy.text(ctx, UI.elements[g - 1], s.x + s.w / 2, s.y + 73, 18, '#ffffff');
      } else {
        ctx.globalAlpha = ga * (i === K.goal ? 1 : 0.5);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([7, 7]);
        ctx.beginPath(); ctx.arc(s.x + s.w / 2, s.y + 42, 30, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        toy.text(ctx, String(g), s.x + s.w / 2, s.y + 44, 40, '#ffffff');
        ctx.globalAlpha = ga;
      }
    }
  }
  function drawBroom(ctx, t) {
    var b = L.broom, k = 1 + K.sweep * 0.25;
    disc(ctx, b.x, b.y, 42 * k, 'rgba(255,255,255,0.2)');
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(b.x, b.y, 42 * k, 0, Math.PI * 2); ctx.stroke();
    ctx.save();
    ctx.translate(b.x, b.y); ctx.rotate(0.6 + Math.sin(t * 22) * 0.5 * K.sweep);
    ctx.fillStyle = '#b9814a'; ctx.fillRect(-3.5, -32, 7, 38);
    poly(ctx, [-9, 4, 9, 4, 16, 30, -16, 30], '#ffd84d');
    ctx.fillStyle = '#e0a82e';
    ctx.fillRect(-8, 14, 2.5, 15); ctx.fillRect(-1.2, 14, 2.5, 15); ctx.fillRect(5.5, 14, 2.5, 15);
    ctx.fillStyle = '#ef4a3c'; ctx.fillRect(-10, 2, 20, 6);
    ctx.restore();
  }
  // the glowing backdrop, painted once (small, then stretched over the screen)
  function kitchenSprite() {
    return toy.sprite('kitchen', 256, 192, function (g) {
      var grad = g.createRadialGradient(128, 100, 0, 128, 96, 170);
      grad.addColorStop(0, '#ffb44a'); grad.addColorStop(0.45, '#e06a1c'); grad.addColorStop(1, '#8a1d0c');
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 192);
    });
  }
  function drawKitchen(ctx, t, dt) {
    var v = toy.view(), i, b, k, q, ga = ctx.globalAlpha, top = kTop(), name;
    updateKitchen(t, dt);
    // the hot middle of the star
    ctx.drawImage(kitchenSprite(), v.x, v.y, v.w, v.h);
    toy.glow(ctx, L.cx, L.cy + 20, 260, '#ffe27a', 0.3 + 0.08 * Math.sin(t * 2));
    for (i = 0; i < blobs.length; i++) {
      b = blobs[i];
      toy.glow(ctx, L.cx + Math.sin(t * b.s + b.a) * toy.W * 0.42, L.cy + Math.cos(t * b.s * 1.3 + b.b) * L.h * 0.4, 170, '#fff0a8', 0.22);
    }
    drawTray(ctx, t);
    if (K.free) drawBroom(ctx, t);
    for (i = 0; i < K.flashes.length; i++) {
      q = K.flashes[i]; k = q.age / 0.45;
      toy.glow(ctx, q.x, q.y, 60 + k * 150, '#ffffff', 1 - k);
    }
    for (i = 0; i < K.lights.length; i++) {               // the little light that flies out
      q = K.lights[i]; k = 1 - q.age / 1.2;
      toy.glow(ctx, q.x - q.vx * 0.03, q.y - q.vy * 0.03, 16, '#fff0a8', k * 0.6);
      toy.glow(ctx, q.x, q.y, 24, '#ffffff', k);
    }
    for (i = 0; i < K.balls.length; i++) {
      b = K.balls[i];
      name = K.free || b.n === 1 || b.n === 2 || b.n === 6 || b.n === 8 ? UI.elements[b.n - 1] : null;
      if (!name || b.bad || b.gone || (K.drag && K.drag.ball === b) || !(K.free || b.n > 1 || i < 3)) continue;
      toy.text(ctx, name, b.x, b.y + b.r + 12, 15, 'rgba(255,255,255,0.92)', { weight: '700' });
    }
    for (i = 0; i < K.balls.length; i++) {
      b = K.balls[i];
      if (K.drag && K.drag.ball === b) continue;
      k = b.gone ? 1 - b.gone : Math.min(1, b.born * 4);
      ctx.globalAlpha = ga * clamp01(k);
      if (K.sel === b) {
        toy.glow(ctx, b.x, b.y, b.r * 2.3, '#ffffff', 0.9);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 6 + Math.sin(t * 8) * 2, 0, Math.PI * 2); ctx.stroke();
      }
      atomBall(ctx, b.x, b.y, b.r * (1 + b.pop * 0.35), b.n, b.wob, t);
    }
    ctx.globalAlpha = ga;
    if (K.drag) {
      b = K.drag.ball;
      toy.glow(ctx, b.x, b.y, b.r * 2.2, '#ffffff', 0.8);
      atomBall(ctx, b.x, b.y, b.r * 1.15, b.n, 0, t);
    }
    for (i = 0; i < K.sums.length; i++) {                 // "2 + 2 = 4"
      q = K.sums[i]; k = clamp01(q.age * 5) * clamp01((2.2 - q.age) * 2);
      b = Math.max(top + 26, q.y - q.age * 22);
      ctx.globalAlpha = ga * k;
      ctx.fillStyle = 'rgba(60,10,0,0.6)';
      toy.rrect(ctx, q.x - 96, b - 27, 192, 54, 27); ctx.fill();
      toy.text(ctx, q.text, q.x, b + 2, 38, '#ffffff');
    }
    ctx.globalAlpha = ga;
  }

  // =====================================================================================
  // 3. THE OLD STAR
  // =====================================================================================
  function initOld() {
    var i, mix = [1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 6, 6, 6, 6, 6, 8, 8, 8, 8, 8];
    O = { taps: 0, swell: 0, wob: 0, blown: false, flash: 0, shell: 0, atoms: [], dust: [], core: 0 };
    for (i = 0; i < mix.length; i++) {
      O.atoms.push({ n: mix[i], ang: Math.random() * 6.28, rad: 0.15 + 0.7 * Math.sqrt(Math.random()), spd: (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.4),
        x: L.cx, y: L.cy, vx: 0, vy: 0, tw: Math.random() * 6 });
    }
  }
  function blow() {
    var i, a, d, v;
    scripted = true;
    toy.tween(650, function (k) { O.swell = 3 + k * 1.6; }, function () {
      O.blown = true; O.flash = 1;
      for (i = 0; i < O.atoms.length; i++) {
        a = O.atoms[i];
        d = Math.atan2(a.y - L.cy, a.x - L.cx) + (Math.random() - 0.5) * 0.5;
        v = 170 + Math.random() * 400;
        a.vx = Math.cos(d) * v; a.vy = Math.sin(d) * v * 0.8;
      }
      for (i = 0; i < 46; i++) {
        d = Math.random() * Math.PI * 2; v = 90 + Math.random() * 560;
        O.dust.push({ x: L.cx, y: L.cy, vx: Math.cos(d) * v, vy: Math.sin(d) * v * 0.8, col: COLORS[[1, 2, 6, 8][i % 4]], tw: Math.random() * 6,
          s: 2.5 + Math.random() * 3 });
      }
      toy.tween(1500, function (k) { O.shell = k; }, null, toy.ease.out);
      toy.tween(700, function (k) { O.core = k; });
      toy.burst(L.cx, L.cy, { count: 30, speed: 560, size: 12, gravity: 40, colors: COLORS.slice(1, 9).concat(['#ffffff']) });
      toy.after(1300, function () { scripted = false; completeStage('oldstar', L.cx, L.cy); });
    }, toy.ease.linear);
  }
  function drawStars(ctx, t) {
    var v = toy.view(), i, s, ga = ctx.globalAlpha;
    ctx.fillStyle = '#fff';
    for (i = 0; i < twinkles.length; i++) {
      s = twinkles[i];
      ctx.globalAlpha = ga * (0.3 + 0.3 * Math.sin(t * 1.4 + s.a));
      ctx.fillRect(v.x + s.x * v.w, v.y + s.y * v.h, s.s, s.s);
    }
    ctx.globalAlpha = ga;
  }
  function drawOld(ctx, t, dt) {
    var i, a, R, cx = L.cx, cy = L.cy, ga = ctx.globalAlpha, sw, k, r, v = toy.view();
    O.wob = Math.max(0, O.wob - dt * 1.6);
    O.flash = Math.max(0, O.flash - dt * 1.3);
    if (O.swell < O.taps) O.swell += (O.taps - O.swell) * Math.min(1, dt * 7);
    sw = O.swell;
    R = L.starR * (1 + sw * 0.15 + (0.03 + 0.012 * sw) * Math.sin(t * (2.4 + sw)) + O.wob * 0.07 * Math.sin(t * 30));
    ctx.fillStyle = '#060718';
    ctx.fillRect(v.x, v.y, v.w, v.h);
    drawStars(ctx, t);
    if (!O.blown) {
      toy.glow(ctx, cx, cy, R * 2.1, '#ff5a2a', 0.75);
      toy.ball(ctx, cx + Math.sin(t * 31) * 4 * O.wob, cy, R, '#e2452a');
      toy.glow(ctx, cx, cy, R * 0.95, '#ffb24a', 0.45);
    } else {
      // the outer layers fly off as a widening, fading shell; a small white core is left behind
      k = O.shell;
      toy.glow(ctx, cx, cy, R * (1.4 + k * 3.2), '#ff6a3a', 0.6 * (1 - k) + 0.16);
      toy.glow(ctx, cx - 60, cy + 30, R * (1 + k * 2), '#7a4bd6', 0.22 * k);
      for (i = 0; i < O.dust.length; i++) {
        a = O.dust[i];
        a.vx *= 1 - Math.min(1, dt * 1.4); a.vy *= 1 - Math.min(1, dt * 1.4);
        a.x += a.vx * dt; a.y += a.vy * dt;
        ctx.globalAlpha = ga * (0.35 + 0.65 * Math.abs(Math.sin(t * 3 + a.tw)));
        ctx.fillStyle = i % 3 ? a.col : '#ffffff';
        ctx.fillRect(a.x - a.s / 2, a.y - a.s / 2, a.s, a.s);
      }
      ctx.globalAlpha = ga;
      ctx.strokeStyle = 'rgba(255,170,110,' + (0.55 * (1 - k)) + ')'; ctx.lineWidth = 26 * (1 - k * 0.6);
      ctx.beginPath(); ctx.arc(cx, cy, R * (1 + k * 2.6), 0, Math.PI * 2); ctx.stroke();
      toy.glow(ctx, cx, cy, 70 * O.core, '#bfe6ff', 0.9);
      toy.ball(ctx, cx, cy, 15 * O.core, '#ffffff');
    }
    for (i = 0; i < O.atoms.length; i++) {
      a = O.atoms[i];
      if (!O.blown) {
        a.ang += a.spd * dt * (1 + sw * 0.5);
        a.x = cx + Math.cos(a.ang) * a.rad * R * 0.84; a.y = cy + Math.sin(a.ang) * a.rad * R * 0.84;
        r = 15 * L.u;
        ctx.globalAlpha = ga * 0.92;
        toy.ball(ctx, a.x, a.y, r, COLORS[a.n]);
        ctx.globalAlpha = ga;
        toy.text(ctx, String(a.n), a.x, a.y + 1, r * 1.15, '#ffffff');
      } else {
        a.vx *= 1 - Math.min(1, dt * 1.5); a.vy *= 1 - Math.min(1, dt * 1.5);
        a.x += (a.vx + Math.cos(a.tw) * 6) * dt; a.y += (a.vy + Math.sin(a.tw) * 6) * dt;
        k = 0.5 + 0.5 * Math.sin(t * 6 + a.tw);          // glittering dust
        r = (15 - 6 * O.shell) * L.u;
        toy.glow(ctx, a.x, a.y, r * (2 + k * 1.4), COLORS[a.n], 0.35 + 0.45 * k);
        toy.ball(ctx, a.x, a.y, r, COLORS[a.n]);
        if (O.shell < 0.6) toy.text(ctx, String(a.n), a.x, a.y + 1, r * 1.15, 'rgba(255,255,255,' + (1 - O.shell / 0.6) + ')');
      }
    }
    if (O.flash > 0) toy.glow(ctx, cx, cy, 200 + (1 - O.flash) * 900, '#ffffff', O.flash);
    ctx.globalAlpha = ga;
  }

  // =====================================================================================
  // 4. BUILD EARTH
  // =====================================================================================
  var DUST = [RED, '#ffae2b', '#6f7fa6', '#3fa9ff', '#d8b98a', '#c9ccd6'];
  function initDisc() {
    var i;
    D = { phase: 'sweep', rock: { ang: 2.2, n: 0, pop: 0 }, target: null, grains: [], k: 0, rain: 0, ocean: 0, wob: 0,
      clouds: [{ a: -2.55, rained: 0 }, { a: -1.57, rained: 0 }, { a: -0.6, rained: 0 }], cloudK: 0 };
    D.motes = [];
    for (i = 0; i < 80; i++) D.motes.push({ ang: Math.random() * 6.28, off: 0.88 + Math.random() * 0.24, s: 1.5 + Math.random() * 2.5 });
    for (i = 0; i < 27; i++) addGrain(2.2 + 0.25 + i * (Math.PI * 2 - 0.5) / 27 + (Math.random() - 0.5) * 0.08);
  }
  function addGrain(ang) {
    D.grains.push({ ang: ang, off: 0.93 + Math.random() * 0.14, col: DUST[Math.floor(Math.random() * DUST.length)], r: 7 + Math.random() * 4,
      got: false, fly: 0, tw: Math.random() * 6 });
  }
  function ringPos(ang, off) { return { x: L.cx + Math.cos(ang) * L.rx * off, y: L.dy + Math.sin(ang) * L.ry * off }; }
  function ringAngle(x, y) { return Math.atan2((y - L.dy) / L.ry, (x - L.cx) / L.rx); }
  function rockR() { return (15 + D.rock.n * 0.95) * L.u; }
  function freeGrains() {
    var i, c = 0;
    for (i = 0; i < D.grains.length; i++) if (!D.grains[i].got) c++;
    return c;
  }
  // the rock moved from one angle to another: every grain on the way sticks to it
  function sweep(from, to) {
    var i, g, step = wrap(to - from), d, reachA = 0.07 + rockR() / L.rx;
    for (i = 0; i < D.grains.length && D.rock.n < NEED; i++) {
      g = D.grains[i];
      if (g.got) continue;
      d = wrap(g.ang - from);
      if ((step >= 0 && d >= -reachA && d <= step + reachA) || (step < 0 && d <= reachA && d >= step - reachA)) {
        g.got = true; g.fly = 0.001;
        D.rock.n++; D.rock.pop = 1;
        toy.progress();
      }
    }
    if (D.rock.n >= NEED && D.phase === 'sweep') formEarth();
  }
  function formEarth() {
    D.phase = 'toEarth';
    D.target = null;
    scripted = true;
    var p = ringPos(D.rock.ang, 1);
    D.from = { x: p.x, y: p.y, r: rockR() };
    toy.burst(p.x, p.y, { count: 16, speed: 300 });
    toy.after(500, function () {
      toy.tween(1700, function (k) { D.k = k; }, function () {
        D.phase = 'clouds';
        scripted = false;
        toy.prompt(PROMPTS[4].prompts[1]);
        toy.tween(500, function (k) { D.cloudK = k; }, null, toy.ease.outBack);
      });
    });
  }
  function cloudPos(i, t) {
    var e = L.earth, c = D.clouds[i], d = e.r * 1.62;
    return { x: e.x + Math.cos(c.a) * d * 1.12 + Math.sin(t * 1.1 + i * 2) * 7, y: e.y + Math.sin(c.a) * d + Math.cos(t * 1.4 + i) * 5 };
  }
  function rainOn(i) {
    D.clouds[i].rained = 0.001;
    D.rain++;
    toy.progress();
    if (D.rain < 3) return;
    scripted = true;
    toy.after(1700, function () { scripted = false; completeStage('earth', L.earth.x, L.earth.y); });
  }
  function discHint(t) {
    var i, g, d, best = 0, bd = 1e9, p, q;
    if (locked()) return null;
    if (D.phase === 'clouds') {
      for (i = 0; i < 3; i++) if (!D.clouds[i].rained) return cloudPos(i, t);
      return null;
    }
    if (D.phase !== 'sweep') return null;
    for (i = 0; i < D.grains.length; i++) {
      g = D.grains[i];
      if (g.got) continue;
      d = wrap(g.ang - D.rock.ang);
      if (Math.abs(d) < bd) { bd = Math.abs(d); best = d; }
    }
    if (bd > 9) return null;
    p = ringPos(D.rock.ang, 1);
    q = ringPos(D.rock.ang + (best < 0 ? -1 : 1) * Math.max(1.1, Math.min(2, bd + 0.5)), 1);
    return { x: p.x, y: p.y, toX: q.x, toY: q.y };
  }
  function puff(ctx, x, y, s, color) {
    disc(ctx, x - 22 * s, y + 6 * s, 16 * s, color); disc(ctx, x, y - 7 * s, 23 * s, color);
    disc(ctx, x + 24 * s, y + 4 * s, 17 * s, color);
    ctx.beginPath(); ctx.ellipse(x, y + 13 * s, 38 * s, 12 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  function earthSprite() {
    return toy.sprite('earth', 200, 200, function (g) {
      var grad = g.createRadialGradient(70, 62, 8, 100, 100, 100);
      grad.addColorStop(0, '#7fd0ff'); grad.addColorStop(0.5, '#2f86e6'); grad.addColorStop(1, '#123a8a');
      g.save();
      g.beginPath(); g.arc(100, 100, 100, 0, Math.PI * 2); g.clip();
      g.fillStyle = grad; g.fillRect(0, 0, 200, 200);
      g.fillStyle = '#4cc26a';
      g.beginPath(); g.ellipse(62, 70, 34, 24, -0.5, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(80, 108, 17, 30, 0.3, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(140, 122, 30, 21, 0.5, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(150, 58, 19, 12, -0.3, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(104, 178, 38, 12, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#8fdc7a';
      g.beginPath(); g.ellipse(56, 64, 15, 9, -0.5, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(136, 117, 13, 8, 0.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath(); g.ellipse(100, 12, 44, 12, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(118, 84, 26, 6, -0.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(50, 136, 22, 5, 0.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.28)';
      g.beginPath(); g.ellipse(66, 54, 26, 15, -0.6, 0, Math.PI * 2); g.fill();
      g.restore();
    });
  }
  function drawDisc(ctx, t, dt) {
    var i, g, p, q, k, r, ga = ctx.globalAlpha, v = toy.view(), cx = L.cx, cy = L.dy, zk = toy.ease.inOut(clamp01(D.k));
    var rock = D.rock, sx, sy, sr, ex, ey, er, e = L.earth, old, step, c, a, n;
    // ----- move -----
    rock.pop = Math.max(0, rock.pop - dt * 4);
    D.wob = Math.max(0, D.wob - dt * 2);
    if (D.phase === 'sweep') {
      old = rock.ang;
      if (D.target !== null) {
        step = wrap(D.target - rock.ang);
        k = Math.min(Math.abs(step), 9 * dt);
        rock.ang += step < 0 ? -k : k;
        if (Math.abs(step) < 0.01) D.target = null;
      } else rock.ang += 0.05 * dt;
      for (i = 0; i < D.grains.length; i++) if (!D.grains[i].got) D.grains[i].ang += 0.05 * dt;
      if (!locked()) sweep(old, rock.ang);
      if (freeGrains() < NEED - rock.n + 3) addGrain(rock.ang + Math.PI + (Math.random() - 0.5) * 2.5);
    }
    D.ocean += (D.rain / 3 - D.ocean) * Math.min(1, dt * 0.9);
    // ----- draw -----
    ctx.fillStyle = '#060718';
    ctx.fillRect(v.x, v.y, v.w, v.h);
    drawStars(ctx, t);
    // the young Sun: in the middle of its dust ring, then far away once we look at Earth
    sx = cx + (L.sunFar.x - cx) * zk; sy = cy + (L.sunFar.y - cy) * zk; sr = 46 * L.u * (1 - 0.3 * zk);
    ctx.globalAlpha = ga * (1 - zk);
    ctx.strokeStyle = 'rgba(255,200,140,0.10)'; ctx.lineWidth = 54 * L.u;
    ctx.beginPath(); ctx.ellipse(cx, cy, L.rx, L.ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,214,160,0.13)'; ctx.lineWidth = 22 * L.u;
    ctx.beginPath(); ctx.ellipse(cx, cy, L.rx, L.ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffe2b8';
    for (i = 0; i < D.motes.length; i++) {               // fine dust all round the ring
      g = D.motes[i];
      g.ang += 0.05 * dt;
      ctx.globalAlpha = ga * (1 - zk) * (0.35 + 0.3 * Math.sin(t * 2 + i));
      ctx.fillRect(cx + Math.cos(g.ang) * L.rx * g.off, cy + Math.sin(g.ang) * L.ry * g.off, g.s, g.s);
    }
    ctx.globalAlpha = ga;
    toy.glow(ctx, sx, sy, sr * (3.3 + 0.15 * Math.sin(t * 2)), '#ffd84d', 0.8);
    rays(ctx, sx, sy, sr * 1.25, sr * 1.75, 12, t * 0.3, 'rgba(255,226,122,0.8)', 5 * L.u);
    toy.ball(ctx, sx, sy, sr, '#ffd23a');
    // grains
    p = ringPos(rock.ang, 1);
    for (i = D.grains.length - 1; i >= 0; i--) {
      g = D.grains[i];
      q = ringPos(g.ang, g.off);
      if (g.got) {
        g.fly += dt * 4;
        if (g.fly >= 1) { D.grains.splice(i, 1); continue; }
        q.x += (p.x - q.x) * g.fly; q.y += (p.y - q.y) * g.fly;
      }
      k = 0.5 + 0.5 * Math.sin(t * 4 + g.tw);
      r = g.r * L.u * (0.8 + 0.2 * Math.sin(g.ang));      // a little smaller on the far side of the ring
      ctx.globalAlpha = ga * (1 - zk);
      toy.glow(ctx, q.x, q.y, r * (2.2 + k), g.col, 0.3 + 0.4 * k);
      toy.ball(ctx, q.x, q.y, r, g.col);
    }
    ctx.globalAlpha = ga;
    // her rock, which becomes the Earth
    if (D.phase === 'sweep') {
      r = rockR() * (1 + rock.pop * 0.3);
      k = 0.6 + 0.4 * Math.sin(t * 5);
      ctx.strokeStyle = 'rgba(255,216,77,' + k + ')'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 9 + k * 3, 0, Math.PI * 2); ctx.stroke();
      toy.ball(ctx, p.x + r * 0.42, p.y + r * 0.3, r * 0.7, '#8d6a48');
      toy.ball(ctx, p.x - r * 0.4, p.y + r * 0.28, r * 0.66, '#9b7550');
      toy.ball(ctx, p.x, p.y - r * 0.1, r * 0.9, '#b58a5e');
      // counter: grains swept up, of the twenty it needs
      n = rock.n;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      toy.rrect(ctx, cx - 164 * L.u, L.top + 2, 328 * L.u, 56 * L.u, 16); ctx.fill();
      toy.text(ctx, String(n), cx - 124 * L.u, L.top + 2 + 29 * L.u, 42 * L.u * (1 + rock.pop * 0.2), '#ffd84d');
      tenFrames(ctx, cx + 40 * L.u, L.top + 2 + 9 * L.u, n, NEED, '#ffd84d', 19 * L.u);
    } else {
      ex = D.from.x + (e.x - D.from.x) * zk; ey = D.from.y + (e.y - D.from.y) * zk;
      er = (D.from.r + (e.r - D.from.r) * zk) * (1 + D.wob * 0.06 * Math.sin(t * 26));
      toy.glow(ctx, ex, ey, er * 1.9, '#ff7a3a', 0.75 * (1 - D.ocean));
      toy.glow(ctx, ex, ey, er * 1.6, '#6fc3ff', 0.7 * D.ocean);
      toy.ball(ctx, ex, ey, er, '#d9542b');
      ctx.globalAlpha = ga * (1 - D.ocean) * (0.5 + 0.2 * Math.sin(t * 3));
      toy.glow(ctx, ex - er * 0.2, ey + er * 0.2, er * 0.8, '#ffd84d', 1);      // glowing hot patches
      toy.glow(ctx, ex + er * 0.35, ey - er * 0.3, er * 0.5, '#ffd84d', 1);
      ctx.globalAlpha = ga * clamp01(D.ocean * 1.15);
      ctx.drawImage(earthSprite(), ex - er * 1.012, ey - er * 1.012, er * 2.024, er * 2.024);
      ctx.globalAlpha = ga;
      if (D.phase === 'clouds') {
        for (i = 0; i < 3; i++) {
          c = D.clouds[i]; q = cloudPos(i, t);
          if (c.rained && c.rained < 1) {                // rain falls from this cloud onto the hot rock
            c.rained = Math.min(1, c.rained + dt / 1.6);
            ctx.strokeStyle = 'rgba(120,200,255,0.9)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
            ctx.beginPath();
            for (n = 0; n < 9; n++) {
              a = (t * 2.2 + n * 0.37) % 1;
              sx = q.x - 34 + n * 8.5 + (e.x - q.x) * a * 0.55; sy = q.y + 22 + (e.y - q.y - 22) * a * 0.75;
              ctx.moveTo(sx, sy); ctx.lineTo(sx + (e.x - q.x) * 0.04, sy + 13);
            }
            ctx.stroke();
          }
          k = D.cloudK * (c.rained ? 0.8 : 1 + 0.06 * Math.sin(t * 5 + i));
          if (!c.rained) toy.glow(ctx, q.x, q.y, 74 * L.u * k, '#ffffff', 0.35 + 0.2 * Math.sin(t * 5 + i));
          puff(ctx, q.x, q.y, 1.25 * L.u * k, c.rained >= 1 ? '#7f8aa6' : c.rained ? '#c7d3e6' : '#ffffff');
        }
      }
    }
    ctx.globalAlpha = ga;
  }

  var INIT = { stretch: initStretch, gas: initGas, kitchen: initKitchen, old: initOld, disc: initDisc };
  var DRAW = { stretch: drawStretch, gas: drawGas, kitchen: drawKitchen, old: drawOld, disc: drawDisc };

  // ---------- touches ----------
  toy.onTap(function (x, y) {
    var i, b, hit, p, g;
    if (trans) return;
    if (scene === 'stretch') {
      toy.burst(x, y, { count: 3, size: 6 });
      stretchBy(0.07);
    } else if (scene === 'gas') {
      // a tap gives the gas nearby a little tug
      for (i = 0; i < G.specks.length; i++) {
        b = G.specks[i];
        if (b.c >= 0 || dist(b.x, b.y, x, y) > 110) continue;
        b.vx += (x - b.x) * 1.6; b.vy += (y - b.y) * 1.6; b.pop = 1;
      }
      for (i = 0; i < 2; i++) if (dist(x, y, L.clouds[i].x, L.clouds[i].y) < L.clouds[i].R) G.clouds[i].pop = 1;
      toy.burst(x, y, { count: 3, size: 6, colors: [CYAN, '#ffffff'] });
      if (!locked()) toy.miss();
    } else if (scene === 'kitchen') {
      if (K.free && dist(x, y, L.broom.x, L.broom.y) < 52) { sweepAll(); return; }
      hit = ballAt(x, y, null, 16);
      if (!hit) { K.sel = null; toy.burst(x, y, { count: 3, size: 6 }); return; }
      hit.pop = 1;
      if (locked()) return;
      if (K.sel && K.sel !== hit && usable(K.sel)) { b = K.sel; K.sel = null; tryFuse(b, hit); }
      else K.sel = K.sel === hit ? null : hit;
    } else if (scene === 'old') {
      if (O.blown) { toy.burst(x, y, { count: 4, size: 7, colors: COLORS.slice(1, 9) }); return; }
      if (dist(x, y, L.cx, L.cy) > L.starR * 1.5 + 20) {
        toy.burst(x, y, { count: 3, size: 6 });
        if (!locked()) toy.miss();
        return;
      }
      O.wob = 1;
      if (locked()) return;
      O.taps++;
      toy.progress();
      toy.burst(x, y, { count: 6, size: 8, speed: 200, colors: ['#ffb24a', '#ffffff', '#ff6a3a'] });
      if (O.taps >= 3) blow();
    } else if (scene === 'disc') {
      if (D.phase === 'sweep') {
        if (!locked()) D.target = ringAngle(x, y);
        toy.burst(x, y, { count: 3, size: 6 });
        return;
      }
      if (D.phase !== 'clouds') return;
      for (i = 0; i < 3; i++) {
        p = cloudPos(i, 0);
        if (dist(x, y, p.x, p.y) < 78 * L.u + 12) {
          g = D.clouds[i];
          if (locked() || g.rained) { toy.burst(x, y, { count: 3, size: 6, colors: ['#7fd0ff', '#ffffff'] }); return; }
          rainOn(i);
          toy.burst(p.x, p.y + 20, { count: 8, size: 7, speed: 160, colors: ['#7fd0ff', '#ffffff'] });
          return;
        }
      }
      D.wob = 1;
      toy.burst(x, y, { count: 3, size: 6 });
      if (!locked()) toy.miss();
    }
  });
  toy.onDrag({
    start: function (x, y) {
      var b;
      if (trans) return false;
      if (scene === 'stretch') { S.drag = { x: x, y: y, add: 0 }; return true; }
      if (scene === 'gas') { G.finger = { x: x, y: y }; grab(x, y, 100); return true; }
      if (scene === 'kitchen') {
        b = ballAt(x, y, null, 24);
        if (!b) return false;
        K.sel = null;
        K.drag = { ball: b };
        return true;
      }
      if (scene === 'disc' && D.phase === 'sweep') { if (!locked()) D.target = ringAngle(x, y); return true; }
      return false;
    },
    move: function (x, y) {
      var d, add;
      if (scene === 'stretch' && S.drag) {
        d = dist(x, y, S.drag.x, S.drag.y);
        add = Math.min(d / 700, 0.28 - S.drag.add);
        S.drag.x = x; S.drag.y = y; S.drag.add += add;
        if (add > 0) stretchBy(add);
      } else if (scene === 'gas' && G.finger) {
        G.finger.x = x; G.finger.y = y;
        grab(x, y, 62);                                   // sweeping: specks she passes come along too
      } else if (scene === 'kitchen' && K.drag) {
        K.drag.ball.x = x; K.drag.ball.y = y - 24; K.drag.ball.vx = K.drag.ball.vy = 0;
      } else if (scene === 'disc' && D.phase === 'sweep' && !locked()) {
        D.target = ringAngle(x, y);
      }
    },
    end: function () {
      var i, a, b;
      S.drag = null;
      if (G.finger) {
        G.finger = null;
        for (i = 0; i < G.specks.length; i++) G.specks[i].held = false;
      }
      if (K.drag) {
        a = K.drag.ball;
        K.drag = null;
        a.vx = (Math.random() - 0.5) * 60; a.vy = (Math.random() - 0.5) * 60;
        if (K.balls.indexOf(a) < 0 || a.bad || a.gone) return;
        b = ballAt(a.x, a.y, a, a.r + 12);
        if (b && !locked()) tryFuse(a, b);
        else if (b) { a.pop = b.pop = 1; }
      }
    }
  });

  var clock = 0;
  toy.hint(function () {
    if (trans || scripted) return null;
    if (scene === 'stretch') return locked() ? null : { x: L.cx + 40, y: L.cy - 40, toX: L.cx + 240, toY: L.cy - 40 };
    if (scene === 'gas') return gasHint();
    if (scene === 'kitchen') return kitchenHint();
    if (scene === 'old') return locked() || O.blown ? null : { x: L.cx, y: L.cy };
    if (scene === 'disc') return discHint(clock);
    return null;
  });
  toy.debug(function () {
    var balls = (K.balls || []).map(function (b) { return b.n; }).sort().join('');
    return { scene: scene, stage: stage, scripted: scripted, stageDone: stageDone, zoom: !!trans,
      stretch: Math.round((S.p || 0) * 100), small: G.clouds ? G.clouds[0].n : 0, big: G.clouds ? G.clouds[1].n : 0,
      goal: K.goal, balls: balls, free: !!K.free, taps: O.taps, grains: D.rock ? D.rock.n : 0, phase: D.phase, rain: D.rain };
  });

  // ---------- the frame ----------
  function zoomed(ctx, x, y, s, alpha, name, t, dt, clip) {
    if (alpha <= 0) return;
    ctx.save();
    if (clip) { ctx.beginPath(); ctx.arc(x, y, clip, 0, Math.PI * 2); ctx.clip(); }   // a round window, not a shrunken screen
    ctx.translate(x, y); ctx.scale(s, s); ctx.translate(-x, -y);
    ctx.globalAlpha = alpha;
    DRAW[name](ctx, t, dt);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  toy.draw(function (ctx, t, dt) {
    var k;
    clock = t;
    if (!trans) { DRAW[scene](ctx, t, dt); return; }
    k = trans.k;
    if (trans.kind === 'in') {            // dive into one spot of the old picture
      zoomed(ctx, trans.x, trans.y, 0.55 + 0.45 * k, clamp01((k - 0.4) / 0.5), trans.to, t, dt, 70 + 1300 * clamp01((k - 0.4) / 0.6));
      zoomed(ctx, trans.x, trans.y, 1 + k * k * 9, 1 - clamp01((k - 0.35) / 0.45), trans.from, t, dt);
    } else {                              // pull back: the old picture shrinks into the middle of the new one
      zoomed(ctx, trans.x, trans.y, 3 - 2 * k, clamp01((k - 0.25) / 0.5), trans.to, t, dt);
      zoomed(ctx, trans.x, trans.y, 1 - 0.85 * k, 1 - clamp01((k - 0.3) / 0.45), trans.from, t, dt,
        700 - (700 - toy.H * 0.48 * (1 - 0.85 * k)) * clamp01(k / 0.22));
    }
  });

  initStretch();                     // the first toy is already there behind the start screen
  toy.onStart(restart);
}());
