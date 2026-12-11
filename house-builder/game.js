/* Little Builder - a house-building game for kids.
 * Written for old iPads too: Safari 12 (WebGL 1, no Pointer Events, ES2017 syntax only).
 * Uses three.js r128 (the last release that still supports WebGL 1).
 */
(function () {
  'use strict';

  var THREE = window.THREE;
  if (!THREE) { document.getElementById('loading').textContent = 'Could not load three.min.js'; return; }

  // ------------------------------------------------------------------
  // Dimensions (metres-ish). House is 7.6 x 5.6, front faces +z.
  // ------------------------------------------------------------------
  var PIT = 1.2, HX = 4.3, HZ = 3.3;          // dug hole
  var SLAB = 0.15;                             // foundation top
  var WX = 3.8, WZ = 2.8;                      // wall centre lines
  var WALL_TOP = 2.8, BEAM_TOP = 3.1;
  var ROWS = 10, RH = (WALL_TOP - SLAB) / ROWS;
  var LINTEL_ROW = 7;
  var RIDGE = 4.9, EZ = 3.5;
  var TAN_A = (RIDGE - BEAM_TOP) / WZ, A = Math.atan(TAN_A);
  var EY = RIDGE - EZ * TAN_A, RL = EZ / Math.cos(A);
  var TILE_ROWS = 4, TW = RL / TILE_ROWS;

  // ------------------------------------------------------------------
  // Renderer / scene / camera
  // ------------------------------------------------------------------
  var canvas = document.getElementById('c');
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  } catch (e) {
    document.getElementById('loading').textContent = 'Sorry, this device cannot show 3D (WebGL).';
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x9fd8ff);

  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x9fd8ff, 35, 85);
  var camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x6f7f55, 0.6));
  var sunLight = new THREE.DirectionalLight(0xffffff, 0.5);
  sunLight.position.set(8, 15, 10);
  scene.add(sunLight);

  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 300); });
  resize();

  // ------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------
  var matCache = {};
  function mat(color) {
    if (!matCache[color]) matCache[color] = new THREE.MeshLambertMaterial({ color: color });
    return matCache[color];
  }
  var unitBox = new THREE.BoxGeometry(1, 1, 1);
  function box(w, h, d, color, material) {
    var m = new THREE.Mesh(unitBox, material || mat(color));
    m.scale.set(w, h, d);
    return m;
  }
  function clamp01(x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  // Words and recorded lines live in text.js.
  var TXT = window.GAME_TEXT;
  function T() { return TXT.en; }
  var labelRoots = [];
  function label(obj, key) { obj.userData.label = key; labelRoots.push(obj); return obj; }

  // easing
  function easeOutCubic(k) { return 1 - Math.pow(1 - k, 3); }
  function easeOutBack(k) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); }
  function easeOutBounce(x) {
    var n1 = 7.5625, d1 = 2.75;
    if (x < 1 / d1) return n1 * x * x;
    if (x < 2 / d1) { x -= 1.5 / d1; return n1 * x * x + 0.75; }
    if (x < 2.5 / d1) { x -= 2.25 / d1; return n1 * x * x + 0.9375; }
    x -= 2.625 / d1; return n1 * x * x + 0.984375;
  }
  function linear(k) { return k; }

  // tweens
  var now = 0, tweens = [];
  function tween(dur, fn, ease, delay, done) {
    tweens.push({ start: now + (delay || 0), dur: dur, fn: fn, ease: ease || easeOutCubic, done: done });
  }
  function runTweens() {
    for (var i = tweens.length - 1; i >= 0; i--) {
      var t = tweens[i];
      var k = (now - t.start) / t.dur;
      if (k < 0) continue;
      if (k >= 1) { tweens.splice(i, 1); t.fn(1); if (t.done) t.done(); }
      else t.fn(t.ease(k));
    }
  }
  var timers = [];
  function after(ms, fn) { timers.push({ at: now + ms, fn: fn }); }
  function runTimers() {
    for (var i = timers.length - 1; i >= 0; i--) {
      if (now >= timers[i].at) { var f = timers[i].fn; timers.splice(i, 1); f(); }
    }
  }

  // drop an object from above into its current position
  function dropIn(obj, height, dur, delay, ease) {
    var y = obj.position.y;
    obj.position.y = y + height;
    obj.visible = false;
    tween(dur || 700, function (k) { obj.visible = true; obj.position.y = y + height * (1 - k); },
      ease || easeOutBounce, delay || 0);
  }
  function popIn(obj, dur, delay) {
    var s = obj.scale.clone();
    obj.scale.set(0.001, 0.001, 0.001);
    tween(dur || 500, function (k) { var f = Math.max(0.001, k); obj.scale.set(s.x * f, s.y * f, s.z * f); },
      easeOutBack, delay || 0);
  }
  function popOut(obj, dur, delay) {
    var s = obj.scale.clone();
    tween(dur || 400, function (k) { var f = Math.max(0.001, 1 - k); obj.scale.set(s.x * f, s.y * f, s.z * f); },
      easeOutCubic, delay || 0, function () { if (obj.parent) obj.parent.remove(obj); });
  }

  // ------------------------------------------------------------------
  // Sound (Web Audio, synthesised - no files to download)
  // ------------------------------------------------------------------
  var AC = window.AudioContext || window.webkitAudioContext;
  var actx = null, noiseBuf = null, muted = false;
  function unlockAudio() {
    if (!AC) return;
    if (!actx) {
      try {
        actx = new AC();
        var b = actx.createBuffer(1, 1, 22050), s = actx.createBufferSource();
        s.buffer = b; s.connect(actx.destination); s.start(0);
        noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { actx = null; return; }
    }
    if (actx.state !== 'running' && actx.resume) actx.resume();
  }
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!actx || muted) return;
    var t = actx.currentTime + (delay || 0);
    var o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, ftype, freq, vol, delay) {
    if (!actx || muted || !noiseBuf) return;
    var t = actx.currentTime + (delay || 0);
    var s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
    s.buffer = noiseBuf; f.type = ftype; f.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(actx.destination);
    s.start(t); s.stop(t + dur + 0.05);
  }
  var sfx = {
    pop: function () { tone(500, 0.15, 'sine', 0.3, 1000); },
    thud: function (d) { tone(150, 0.16, 'sine', 0.35, 60, d); noise(0.07, 'lowpass', 900, 0.12, d); },
    dig: function () { noise(0.3, 'bandpass', 600, 0.6); tone(200, 0.15, 'triangle', 0.15, 90); },
    pour: function () { noise(1.0, 'lowpass', 380, 0.6); },
    ding: function () { tone(880, 0.4, 'sine', 0.25); tone(1320, 0.7, 'sine', 0.2, null, 0.12); },
    fanfare: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.35, 'triangle', 0.25, null, i * 0.14); });
      tone(1047, 1.0, 'triangle', 0.22, null, 0.6); tone(1319, 1.0, 'triangle', 0.15, null, 0.6);
    },
    splash: function () { noise(0.25, 'highpass', 1500, 0.3); tone(700, 0.12, 'sine', 0.15, 300); },
    click: function () { tone(900, 0.05, 'square', 0.06); },
    boing: function () { tone(300, 0.25, 'sine', 0.25, 600); }
  };

  // ------------------------------------------------------------------
  // Speech (read the story aloud - she doesn't need to read)
  // ------------------------------------------------------------------
  var synth = window.speechSynthesis;
  var voice = null;
  function pickVoice() {
    if (!synth) return;
    var vs = synth.getVoices() || [];
    var prefs = ['Samantha', 'Karen', 'Moira', 'Tessa', 'Veena', 'Rishi', 'Daniel'];
    for (var p = 0; p < prefs.length && !voice; p++) {
      for (var i = 0; i < vs.length; i++) if (vs[i].name.indexOf(prefs[p]) === 0) { voice = vs[i]; break; }
    }
    if (!voice) for (var j = 0; j < vs.length; j++) if (/^en/i.test(vs[j].lang)) { voice = vs[j]; break; }
  }
  if (synth) { pickVoice(); if ('onvoiceschanged' in synth) synth.onvoiceschanged = pickVoice; }
  // Narration: pre-recorded natural voice clips in voice/<key>.mp3 (made by make-voice.py).
  // Any line without a clip falls back to the device's built-in speech.
  // strip emoji and symbols only. Must match clean_line() in make-voice.py.
  function cleanLine(text) {
    return text.replace(/[\uD800-\uDFFF\u2190-\u2BFF\uFE0F\u200D]/g, '').replace(/\s+/g, ' ').trim();
  }
  function lineKey(text) {
    var s = cleanLine(text), h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  var clips = {}, clipState = {}, narration = null, wantKey = null;
  function loadClip(key, cb) {
    if (clips[key]) { if (cb) cb(true); return; }
    if (clipState[key] === 'missing') { if (cb) cb(false); return; }
    if (!actx) { if (cb) cb(false); return; }
    var waiters = clipState[key];
    if (waiters && waiters.push) { if (cb) waiters.push(cb); return; }
    waiters = clipState[key] = cb ? [cb] : [];
    var finish = function (ok) { clipState[key] = ok ? 'ok' : 'missing'; waiters.forEach(function (f) { f(ok); }); };
    var xhr = new XMLHttpRequest();
    xhr.open('GET', 'voice/' + key + '.mp3'); xhr.responseType = 'arraybuffer';
    xhr.onload = function () {
      if (xhr.status !== 200 && xhr.status !== 0) { finish(false); return; }
      try {
        // callback form: Safari 12 has no promise-based decodeAudioData
        actx.decodeAudioData(xhr.response, function (buf) { clips[key] = buf; finish(true); }, function () { finish(false); });
      } catch (e) { finish(false); }
    };
    xhr.onerror = function () { finish(false); };
    xhr.send();
  }
  function stopTalking() {
    wantKey = null;
    if (narration) { try { narration.stop(0); } catch (e) { /* already stopped */ } narration = null; }
    if (synth) try { synth.cancel(); } catch (e) { /* ignore */ }
  }
  function speakFallback(text) {
    if (!synth) return;
    try {
      var u = new SpeechSynthesisUtterance(cleanLine(text));
      if (voice) u.voice = voice;
      u.rate = 0.92; u.pitch = 1.1;
      synth.speak(u);
    } catch (e) { /* ignore */ }
  }
  function say(text) {
    if (muted) return;
    stopTalking();
    var key = lineKey(text);
    wantKey = key;
    loadClip(key, function (ok) {
      if (wantKey !== key || muted) return;   // something newer was said meanwhile
      wantKey = null;
      if (!ok) { speakFallback(text); return; }
      var src = actx.createBufferSource(), g = actx.createGain();
      g.gain.value = 1.0;
      src.buffer = clips[key]; src.connect(g); g.connect(actx.destination);
      src.onended = function () { if (narration === src) narration = null; };
      src.start(0); narration = src;
    });
  }
  // talking = a clip is playing, a clip is still loading, or the fallback voice is speaking
  function isTalking() {
    if (muted) return false;
    return !!(narration || wantKey || (synth && synth.speaking));
  }
  function whenQuiet(fn) { (function check() { if (isTalking()) after(250, check); else fn(); })(); }
  function preloadVoices(lines) {
    var i = 0;
    (function next() { if (i < lines.length) loadClip(lineKey(lines[i++]), next); })();
  }

  // ------------------------------------------------------------------
  // World: ground with a hole where we will dig
  // ------------------------------------------------------------------
  var GRASS = 0x5da642, DIRT = 0x8b5a2b, DIRT_DARK = 0x6e4520;
  var grassMat = mat(GRASS), dirtMat = mat(DIRT);
  // one seamless grass sheet with a rectangular hole, plus dirt walls inside the hole
  (function () {
    var G = 150;
    var shape = new THREE.Shape();
    shape.moveTo(-G, -G); shape.lineTo(G, -G); shape.lineTo(G, G); shape.lineTo(-G, G); shape.lineTo(-G, -G);
    var hole = new THREE.Path();
    hole.moveTo(-HX, -HZ); hole.lineTo(-HX, HZ); hole.lineTo(HX, HZ); hole.lineTo(HX, -HZ); hole.lineTo(-HX, -HZ);
    shape.holes.push(hole);
    var grass = new THREE.Mesh(new THREE.ShapeGeometry(shape), grassMat);
    grass.rotation.x = -Math.PI / 2;   // shape y -> world -z (symmetric hole, so fine)
    scene.add(grass); label(grass, 'grass');
    var walls = [[HX * 2, 0.1, 0, -HZ - 0.05], [HX * 2, 0.1, 0, HZ + 0.05], [0.1, HZ * 2, -HX - 0.05, 0], [0.1, HZ * 2, HX + 0.05, 0]];
    walls.forEach(function (w) { var m = box(w[0], PIT + 0.02, w[1], DIRT); m.position.set(w[2], -PIT / 2 - 0.01, w[3]); scene.add(m); });
  })();

  var pitFloor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), mat(DIRT_DARK));
  pitFloor.rotation.x = -Math.PI / 2; pitFloor.position.y = -PIT + 0.002;
  scene.add(pitFloor);

  // the soil that fills the hole (we "dig" by lowering its top)
  var fillGeo = new THREE.BoxGeometry(HX * 2, 1, HZ * 2); fillGeo.translate(0, 0.5, 0);
  var fillTopMat = new THREE.MeshLambertMaterial({ color: GRASS });
  var fill = new THREE.Mesh(fillGeo, [dirtMat, dirtMat, fillTopMat, dirtMat, dirtMat, dirtMat]);
  var fillTop = 0;
  function setFillTop(t) { fillTop = t; fill.position.y = -PIT; fill.scale.y = Math.max(0.001, t + PIT); }
  setFillTop(0);
  scene.add(fill);
  label(fill, 'soil');

  // blueprint lying on the plot
  function makeBlueprintTexture() {
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
    var c = cv.getContext('2d');
    c.fillStyle = '#2a5db0'; c.fillRect(0, 0, 512, 512);
    c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 1;
    for (var i = 0; i <= 512; i += 24) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 512); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(512, i); c.stroke(); }
    var px = function (x) { return (x + 4.1) / 8.2 * 512; }, pz = function (z) { return (z + 3.1) / 6.2 * 512; };
    c.strokeStyle = '#fff'; c.lineWidth = 9;
    c.strokeRect(px(-WX), pz(-WZ), px(WX) - px(-WX), pz(WZ) - pz(-WZ));
    // door gap + swing
    c.fillStyle = '#2a5db0'; c.fillRect(px(-2.6), pz(WZ) - 8, px(-1.4) - px(-2.6), 16);
    c.lineWidth = 3; c.beginPath(); c.arc(px(-2.6), pz(WZ), px(-1.4) - px(-2.6), -Math.PI / 2, 0); c.stroke();
    // windows
    c.fillStyle = '#9fd3ff';
    [[1.2, 2.6, WZ], [-2.6, -1.2, -WZ], [1.2, 2.6, -WZ]].forEach(function (w) { c.fillRect(px(w[0]), pz(w[2]) - 5, px(w[1]) - px(w[0]), 10); });
    [[-WX], [WX]].forEach(function (w) { c.fillRect(px(w[0]) - 5, pz(-0.7), 10, pz(0.7) - pz(-0.7)); });
    // inner room wall (dashed) + text
    c.setLineDash([12, 10]); c.lineWidth = 4; c.beginPath(); c.moveTo(px(0), pz(-WZ)); c.lineTo(px(0), pz(WZ)); c.stroke();
    c.setLineDash([]);
    c.fillStyle = '#fff'; c.font = 'bold 40px sans-serif'; c.textAlign = 'center';
    c.fillText('MY HOUSE', 256, 256);
    var t = new THREE.CanvasTexture(cv);
    return t;
  }
  var blueprintMat = new THREE.MeshBasicMaterial({ map: makeBlueprintTexture(), transparent: true, opacity: 0.95 });
  var blueprint = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 6.2), blueprintMat);
  blueprint.rotation.x = -Math.PI / 2; blueprint.position.y = 0.02;
  scene.add(blueprint);
  label(blueprint, 'blueprint');

  // sun + clouds for a cheerful sky
  var sun = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe066, fog: false }));
  sun.position.set(-30, 32, -55); scene.add(sun);
  var clouds = [];
  for (var ci = 0; ci < 4; ci++) {
    var cg = new THREE.Group();
    for (var cj = 0; cj < 4; cj++) {
      var puff = new THREE.Mesh(new THREE.SphereGeometry(rnd(1.2, 2), 10, 8), mat(0xffffff));
      puff.position.set(cj * 1.6 - 2.4, rnd(-0.3, 0.5), rnd(-0.6, 0.6));
      cg.add(puff);
    }
    cg.position.set(rnd(-40, 40), rnd(14, 20), rnd(-45, -20));
    scene.add(cg); clouds.push(cg);
  }

  // ------------------------------------------------------------------
  // Ghosts: glowing "tap me" shapes
  // ------------------------------------------------------------------
  var ghostMat = new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.45, depthWrite: false });
  function ghostBox(w, h, d, x, y, z) {
    var g = new THREE.Mesh(unitBox, ghostMat);
    g.scale.set(w, h, d); g.position.set(x, y, z);
    return g;
  }
  var arrow = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.8, 12), new THREE.MeshBasicMaterial({ color: 0xff7f11 }));
  arrow.rotation.x = Math.PI; arrow.visible = false; scene.add(arrow);
  var arrowPulse = 0;

  // ------------------------------------------------------------------
  // Stage 1: flags & string line
  // ------------------------------------------------------------------
  var FLAG_POS = [[-4.6, 3.6], [4.6, 3.6], [4.6, -3.6], [-4.6, -3.6]];
  var flags = [], strings = [];
  function makeFlag(x, z) {
    var g = new THREE.Group();
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 8), mat(0xffffff));
    pole.position.y = 0.85; g.add(pole);
    var cloth = box(0.6, 0.38, 0.03, 0xe63946); cloth.position.set(0.3, 1.45, 0); g.add(cloth);
    g.position.set(x, 0, z);
    label(g, 'flag');
    return g;
  }
  function addStrings() {
    for (var i = 0; i < 4; i++) {
      var a = FLAG_POS[i], b = FLAG_POS[(i + 1) % 4];
      var len = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
      var s = a[0] === b[0] ? box(0.04, 0.04, len, 0xffffff) : box(len, 0.04, 0.04, 0xffffff);
      s.position.set((a[0] + b[0]) / 2, 0.35, (a[1] + b[1]) / 2);
      scene.add(s); strings.push(s); popIn(s, 500, i * 150);
      label(s, 'string');
    }
    return 1100;
  }

  // ------------------------------------------------------------------
  // Stage 2: dig
  // ------------------------------------------------------------------
  var pile = new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.6, 10), mat(DIRT));
  pile.position.set(-7.8, 0.8, -1.5); pile.scale.set(0.001, 0.001, 0.001); pile.visible = false;
  scene.add(pile); label(pile, 'pile');
  var pileSize = 0;
  function flyDirt(n) {
    for (var i = 0; i < n; i++) {
      (function (i) {
        var p = box(0.25, 0.25, 0.25, DIRT);
        var sx = rnd(-HX + 0.5, HX - 0.5), sz = rnd(-HZ + 0.5, HZ - 0.5), sy = fillTop;
        var ex = pile.position.x + rnd(-0.6, 0.6), ez = pile.position.z + rnd(-0.6, 0.6), ey = 0.6 + pileSize;
        p.position.set(sx, sy, sz); scene.add(p);
        tween(650, function (k) {
          p.position.set(sx + (ex - sx) * k, sy + (ey - sy) * k + Math.sin(k * Math.PI) * 4, sz + (ez - sz) * k);
          p.rotation.x = k * 6; p.rotation.y = k * 4;
        }, linear, i * 50, function () { scene.remove(p); });
      })(i);
    }
  }
  function digOnce(step) {
    var from = fillTop, to = -PIT * (step + 1) / 4;
    fillTopMat.color.setHex(DIRT);
    if (step === 0) { pile.visible = true; }
    sfx.dig(); flyDirt(8);
    tween(450, function (k) { setFillTop(from + (to - from) * k); }, easeOutCubic, 0, function () {
      if (step === 3) fill.visible = false;
    });
    var ps = pileSize, pe = (step + 1) / 4; pileSize = pe;
    tween(500, function (k) { var s = Math.max(0.001, ps + (pe - ps) * k); pile.scale.set(s, s, s); pile.position.y = 0.8 * s; }, easeOutBack, 400);
    return 900;
  }

  // ------------------------------------------------------------------
  // Stage 3: foundation (rebar + concrete + mixer truck)
  // ------------------------------------------------------------------
  var rebar = new THREE.Group(); scene.add(rebar); rebar.visible = false;
  var REBAR = 0x9a4f28;
  (function () {
    var y = -PIT + 0.35;
    for (var z = -3.0; z <= 3.01; z += 0.6) { var b = box(8.4, 0.06, 0.06, REBAR); b.position.set(0, y, z); rebar.add(b); }
    for (var x = -4.0; x <= 4.01; x += 0.8) { var c = box(0.06, 0.06, 6.4, REBAR); c.position.set(x, y + 0.06, 0); rebar.add(c); }
    label(rebar, 'rebar');
  })();
  function placeRebar() {
    rebar.visible = true;
    rebar.children.forEach(function (b, i) { dropIn(b, 3, 600, i * 35); });
    for (var i = 0; i < 6; i++) sfx.thud(i * 0.12);
    return rebar.children.length * 35 + 600;
  }

  var concreteGeo = new THREE.BoxGeometry(HX * 2, 1, HZ * 2); concreteGeo.translate(0, 0.5, 0);
  var concrete = new THREE.Mesh(concreteGeo, mat(0xb9b6ad));
  var concreteTop = -PIT;
  function setConcreteTop(t) { concreteTop = t; concrete.position.y = -PIT; concrete.scale.y = Math.max(0.001, t + PIT); }
  setConcreteTop(-PIT); concrete.visible = false; scene.add(concrete);
  label(concrete, 'foundation');

  // mixer truck
  var truck = new THREE.Group(), drum;
  (function () {
    var chassis = box(4.6, 0.35, 1.6, 0x555555); chassis.position.set(0, 0.75, 0); truck.add(chassis);
    var cab = box(1.3, 1.4, 1.7, 0xf39c12); cab.position.set(1.7, 1.55, 0); truck.add(cab);
    var win = box(0.05, 0.6, 1.3, 0xbfe6ff); win.position.set(2.36, 1.85, 0); truck.add(win);
    var pivot = new THREE.Group(); pivot.position.set(-0.5, 1.8, 0); pivot.rotation.z = Math.PI / 2 + 0.25; truck.add(pivot);
    drum = new THREE.Group(); pivot.add(drum);
    var dr = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 2.6, 12), mat(0xf2f2f2)); drum.add(dr);
    for (var s = -1; s <= 1; s++) {
      var stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.86 - s * 0.08, 0.88 - s * 0.08, 0.2, 12), mat(0xf39c12));
      stripe.position.y = s * 0.7; stripe.rotation.z = 0.5; drum.add(stripe);
    }
    var chute = box(1.4, 0.08, 0.35, 0x888888); chute.position.set(-2.7, 1.1, 0); chute.rotation.z = 0.45; truck.add(chute);
    [[1.6, 0.8], [1.6, -0.8], [-1.0, 0.8], [-1.0, -0.8], [-1.9, 0.8], [-1.9, -0.8]].forEach(function (w) {
      var wh = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 14), mat(0x222222));
      wh.rotation.x = Math.PI / 2; wh.position.set(w[0], 0.45, w[1]); truck.add(wh);
    });
    truck.position.set(26, 0, 0); truck.visible = false; scene.add(truck);
    label(truck, 'truck');
  })();
  var stream = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1, 8), mat(0xa8a59c));
  stream.visible = false; scene.add(stream);
  var drumSpeed = 1;
  function truckDriveIn() {
    truck.visible = true;
    tween(1800, function (k) { truck.position.x = 26 + (7.6 - 26) * k; }, easeOutCubic);
  }
  function truckDriveAway() {
    tween(1800, function (k) { truck.position.x = 7.6 + 30 * k; }, function (k) { return k * k; }, 300,
      function () { truck.visible = false; });
  }
  function pourOnce(step) {
    var from = concreteTop, to = -PIT + (PIT + SLAB) * (step + 1) / 3;
    concrete.visible = true; sfx.pour(); drumSpeed = 8;
    stream.visible = true;
    var sx = 4.0, top = 1.0;
    tween(1000, function (k) {
      var bottom = concreteTop;
      stream.scale.y = Math.max(0.01, top - bottom); stream.position.set(sx, (top + bottom) / 2, 0);
      setConcreteTop(from + (to - from) * k);
    }, easeOutCubic, 0, function () { stream.visible = false; drumSpeed = 1; });
    return 1100;
  }

  // ------------------------------------------------------------------
  // Stage 4: columns & beams
  // ------------------------------------------------------------------
  var COLS = [[-WX, WZ], [0, WZ], [WX, WZ], [WX, -WZ], [0, -WZ], [-WX, -WZ]];
  var CH = BEAM_TOP - SLAB;
  var colGeo = new THREE.BoxGeometry(0.4, CH, 0.4); colGeo.translate(0, CH / 2, 0);
  var CONCRETE = 0xcfcac0;
  function raiseColumn(x, z) {
    var c = new THREE.Mesh(colGeo, mat(CONCRETE));
    c.position.set(x, SLAB, z); c.scale.y = 0.001; scene.add(c); label(c, 'column');
    sfx.boing();
    tween(800, function (k) { c.scale.y = Math.max(0.001, k); }, easeOutBack);
    return 800;
  }
  function addBeams() {
    var y = WALL_TOP + 0.15;
    var defs = [[2 * WX + 0.4, 0.4, 0, WZ], [2 * WX + 0.4, 0.4, 0, -WZ], [0.4, 2 * WZ, WX, 0], [0.4, 2 * WZ, -WX, 0]];
    defs.forEach(function (d, i) {
      var b = box(d[0], 0.3, d[1], CONCRETE); b.position.set(d[2], y, d[3]); scene.add(b); label(b, 'beam');
      dropIn(b, 4, 700, i * 180);
      sfx.thud(0.5 + i * 0.18);
    });
    return 1400;
  }

  // ------------------------------------------------------------------
  // Stage 5: brick walls (instanced so old iPads stay fast)
  // ------------------------------------------------------------------
  var WALLS = [
    { name: 'front', along: 'x', cx: 0, cz: WZ, half: WX,
      open: [{ u0: -2.6, u1: -1.4, r0: 0, r1: 6, type: 'door' }, { u0: 1.2, u1: 2.6, r0: 3, r1: 6, type: 'window' }] },
    { name: 'back', along: 'x', cx: 0, cz: -WZ, half: WX,
      open: [{ u0: -2.6, u1: -1.2, r0: 3, r1: 6, type: 'window' }, { u0: 1.2, u1: 2.6, r0: 3, r1: 6, type: 'window' }] },
    { name: 'left', along: 'z', cx: -WX, cz: 0, half: WZ, open: [{ u0: -0.7, u1: 0.7, r0: 3, r1: 6, type: 'window' }] },
    { name: 'right', along: 'z', cx: WX, cz: 0, half: WZ, open: [{ u0: -0.7, u1: 0.7, r0: 3, r1: 6, type: 'window' }] }
  ];
  function cut(pieces, c, d) {
    var out = [];
    pieces.forEach(function (p) {
      if (d <= p[0] || c >= p[1]) { out.push(p); return; }
      if (c - p[0] > 0.06) out.push([p[0], c]);
      if (p[1] - d > 0.06) out.push([d, p[1]]);
    });
    return out;
  }
  function rowPieces(w, r) {
    var len = 2 * w.half, n = Math.round(len / 0.5), L = len / n;
    var edges = [-w.half], p = -w.half + (r % 2 ? L / 2 : L);
    while (p < w.half - 0.01) { edges.push(p); p += L; }
    edges.push(w.half);
    var pieces = [];
    for (var i = 0; i < edges.length - 1; i++) pieces.push([edges[i], edges[i + 1]]);
    w.open.forEach(function (o) {
      if (r >= o.r0 && r <= o.r1) pieces = cut(pieces, o.u0, o.u1);
      if (r === LINTEL_ROW) pieces = cut(pieces, o.u0 - 0.25, o.u1 + 0.25);
    });
    return pieces;
  }
  function wallPoint(w, u, y) { return w.along === 'x' ? new THREE.Vector3(w.cx + u, y, w.cz) : new THREE.Vector3(w.cx, y, w.cz + u); }
  function wallScale(w, len, h, d) { return w.along === 'x' ? new THREE.Vector3(len, h, d) : new THREE.Vector3(d, h, len); }

  var brickData = [], mortarData = [], rowStartB = [], rowStartM = [];
  for (var r = 0; r < ROWS; r++) {
    rowStartB.push(brickData.length); rowStartM.push(mortarData.length);
    var yc = SLAB + (r + 0.5) * RH;
    for (var wi = 0; wi < WALLS.length; wi++) {
      var pcs = rowPieces(WALLS[wi], r);
      for (var pi = 0; pi < pcs.length; pi++) {
        var a = pcs[pi][0], b = pcs[pi][1], uc = (a + b) / 2, L = b - a;
        brickData.push({ p: wallPoint(WALLS[wi], uc, yc), s: wallScale(WALLS[wi], L - 0.035, RH - 0.035, 0.3), wall: wi });
        mortarData.push({ p: wallPoint(WALLS[wi], uc, yc), s: wallScale(WALLS[wi], L, RH, 0.2), wall: wi });
      }
    }
  }
  rowStartB.push(brickData.length); rowStartM.push(mortarData.length);

  var BRICK_COLORS = [0xb5523b, 0xa94a36, 0xc0603f, 0xb04a30];
  var bricks = new THREE.InstancedMesh(unitBox, new THREE.MeshLambertMaterial({ color: 0xffffff }), brickData.length);
  var mortar = new THREE.InstancedMesh(unitBox, mat(0xd9d4c7), mortarData.length);
  bricks.frustumCulled = false; mortar.frustumCulled = false;
  var tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
  var brickBase = [];
  brickData.forEach(function (d, i) {
    tmpM.compose(d.p, tmpQ, new THREE.Vector3(0.0001, 0.0001, 0.0001)); bricks.setMatrixAt(i, tmpM);
    tmpC.setHex(BRICK_COLORS[(Math.random() * BRICK_COLORS.length) | 0]);
    brickBase.push(tmpC.clone());
    bricks.setColorAt(i, tmpC);
  });
  mortarData.forEach(function (d, i) { tmpM.compose(d.p, tmpQ, new THREE.Vector3(0.0001, 0.0001, 0.0001)); mortar.setMatrixAt(i, tmpM); });
  bricks.count = 0; mortar.count = 0;
  scene.add(bricks); scene.add(mortar);
  label(bricks, 'bricks'); label(mortar, 'mortar');

  // lintels over every opening
  var lintels = [];
  WALLS.forEach(function (w) {
    w.open.forEach(function (o) {
      var len = o.u1 - o.u0 + 0.5, uc = (o.u0 + o.u1) / 2, y = SLAB + (LINTEL_ROW + 0.5) * RH;
      var s = wallScale(w, len, RH - 0.02, 0.32), p = wallPoint(w, uc, y);
      var l = box(s.x, s.y, s.z, 0x9e9e9e); l.position.copy(p); l.visible = false;
      scene.add(l); lintels.push(l); label(l, 'lintel');
    });
  });

  function layRows(r0) {
    var r1 = Math.min(ROWS, r0 + 2);
    var b0 = rowStartB[r0], b1 = rowStartB[r1], m0 = rowStartM[r0], m1 = rowStartM[r1];
    bricks.count = b1; mortar.count = m1;
    var nb = b1 - b0;
    tween(1300, function (k) {
      for (var i = b0; i < b1; i++) {
        var d = brickData[i], j = i - b0;
        var local = clamp01((k - (j / nb) * 0.6) / 0.4);
        tmpP.copy(d.p); tmpP.y += (1 - easeOutBounce(local)) * 1.8;
        if (local <= 0) tmpS.set(0.0001, 0.0001, 0.0001); else tmpS.copy(d.s);
        tmpM.compose(tmpP, tmpQ, tmpS); bricks.setMatrixAt(i, tmpM);
      }
      bricks.instanceMatrix.needsUpdate = true;
      var mk = clamp01(k / 0.25);
      for (var m = m0; m < m1; m++) {
        var md = mortarData[m];
        tmpS.copy(md.s); tmpS.y *= Math.max(0.0001, mk);
        tmpM.compose(md.p, tmpQ, tmpS); mortar.setMatrixAt(m, tmpM);
      }
      mortar.instanceMatrix.needsUpdate = true;
    }, linear);
    for (var t = 0; t < 8; t++) sfx.thud(0.15 + t * 0.12);
    if (r0 <= LINTEL_ROW && LINTEL_ROW < r1) {
      lintels.forEach(function (l, i) { l.visible = true; dropIn(l, 3, 700, 900 + i * 120); });
      return 2000;
    }
    return 1400;
  }

  // ------------------------------------------------------------------
  // Stage 6: roof (trusses, gable walls, tiles)
  // ------------------------------------------------------------------
  var WOOD = 0xc68b4e;
  var TRUSS_X = [-3.5, -1.75, 0, 1.75, 3.5];
  function makeTruss(x) {
    var g = new THREE.Group(); g.position.x = x;
    var chord = box(0.14, 0.16, 2 * WZ - 0.3, WOOD); chord.position.y = BEAM_TOP + 0.08; g.add(chord);
    [1, -1].forEach(function (sgn) {
      var rf = box(0.14, 0.2, RL, WOOD);
      rf.position.set(0, (RIDGE + EY) / 2, sgn * EZ / 2); rf.rotation.x = sgn * A; g.add(rf);
      var web = box(0.12, RIDGE - 1.4 * TAN_A - BEAM_TOP, 0.12, WOOD);
      web.position.set(0, (BEAM_TOP + RIDGE - 1.4 * TAN_A) / 2, sgn * 1.4); g.add(web);
    });
    var king = box(0.14, RIDGE - BEAM_TOP, 0.14, WOOD); king.position.y = (RIDGE + BEAM_TOP) / 2; g.add(king);
    label(g, 'truss');
    return g;
  }
  function placeTruss(x) {
    var t = makeTruss(x); scene.add(t); dropIn(t, 4, 700); sfx.thud(0.25); sfx.thud(0.4);
    return 800;
  }
  var gableMats = [new THREE.MeshLambertMaterial({ color: 0xb5523b }), new THREE.MeshLambertMaterial({ color: 0xb5523b })];
  var gables = [];
  function addGables() {
    var shape = new THREE.Shape();
    shape.moveTo(-WZ, BEAM_TOP); shape.lineTo(WZ, BEAM_TOP); shape.lineTo(0, RIDGE - 0.05); shape.lineTo(-WZ, BEAM_TOP);
    var geo = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false });
    [-1, 1].forEach(function (sgn, i) {
      var g = new THREE.Mesh(geo, gableMats[i]);
      g.rotation.y = Math.PI / 2; g.position.x = sgn * WX - 0.15;
      scene.add(g); gables.push(g); label(g, 'gable');
      g.userData.paint = { kind: 'gable', idx: i };
      dropIn(g, 4, 700, i * 250); sfx.thud(0.5 + i * 0.25);
    });
    return 1300;
  }
  function makeTileTexture() {
    var cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    var c = cv.getContext('2d');
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#d0d0d0';
    c.fillRect(0, 0, 4, 64); c.fillRect(0, 56, 64, 8);
    var grd = c.createLinearGradient(0, 0, 64, 0);
    grd.addColorStop(0, 'rgba(0,0,0,0.12)'); grd.addColorStop(0.5, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.12)');
    c.fillStyle = grd; c.fillRect(0, 0, 64, 64);
    var t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 1);
    return t;
  }
  var tileTex = makeTileTexture();
  var tileMatA = new THREE.MeshLambertMaterial({ color: 0xc0392b, map: tileTex });
  var tileMatB = new THREE.MeshLambertMaterial({ color: 0xa93226, map: tileTex });
  var roofParts = [];
  function tileRowMeshes(k, ghost) {
    var out = [];
    var d = RL - (k + 0.5) * TW;
    [1, -1].forEach(function (sgn) {
      var m = ghost ? new THREE.Mesh(unitBox, ghostMat) : new THREE.Mesh(unitBox, k % 2 ? tileMatB : tileMatA);
      m.scale.set(9.2, ghost ? 0.3 : 0.12, TW + 0.08);
      m.position.set(0, RIDGE - d * Math.sin(A) + 0.18 * Math.cos(A), sgn * (d * Math.cos(A) + 0.18 * Math.sin(A)));
      m.rotation.x = sgn * A;
      out.push(m);
    });
    return out;
  }
  function placeTileRow(k) {
    tileRowMeshes(k, false).forEach(function (m, i) {
      scene.add(m); roofParts.push(m); label(m, 'tiles');
      m.userData.paint = { kind: 'roof' };
      dropIn(m, 2.5, 650, i * 150);
    });
    sfx.thud(0.3); sfx.thud(0.45);
    if (k === TILE_ROWS - 1) {
      var ridge = box(9.4, 0.3, 0.3, 0x8e2b20); ridge.position.y = RIDGE + 0.28; ridge.rotation.x = Math.PI / 4;
      scene.add(ridge); label(ridge, 'ridge'); dropIn(ridge, 2, 600, 500);
      return 1300;
    }
    return 900;
  }

  // ------------------------------------------------------------------
  // Stage 7: door & windows
  // ------------------------------------------------------------------
  var doorMat = new THREE.MeshLambertMaterial({ color: 0x8e5a2b });
  var doorPanelMat = new THREE.MeshLambertMaterial({ color: 0x7a4a22 });
  var openings = [];
  WALLS.forEach(function (w) { w.open.forEach(function (o) { openings.push({ w: w, o: o }); }); });
  function openingFrame(w, o) {
    var width = o.u1 - o.u0, y0 = SLAB + o.r0 * RH, y1 = SLAB + (o.r1 + 1) * RH, h = y1 - y0, uc = (o.u0 + o.u1) / 2;
    var g = new THREE.Group();
    if (w.along === 'x') g.position.set(w.cx + uc, y0 + h / 2, w.cz);
    else { g.position.set(w.cx, y0 + h / 2, w.cz + uc); g.rotation.y = Math.PI / 2; }
    return { g: g, w: width, h: h };
  }
  function openingGhost(w, o) {
    var f = openingFrame(w, o);
    var m = new THREE.Mesh(unitBox, ghostMat); m.scale.set(f.w, f.h, 0.45); f.g.add(m);
    return f.g;
  }
  function buildOpening(w, o) {
    var f = openingFrame(w, o), g = f.g, W = f.w, H = f.h, WHITE = 0xffffff;
    var top = box(W, 0.1, 0.36, WHITE); top.position.y = H / 2 - 0.05; g.add(top);
    [-1, 1].forEach(function (s) { var side = box(0.1, H, 0.36, WHITE); side.position.x = s * (W / 2 - 0.05); g.add(side); });
    if (o.type === 'door') {
      var panel = new THREE.Mesh(unitBox, doorMat); panel.scale.set(W - 0.2, H - 0.1, 0.08); panel.position.y = -0.05; g.add(panel);
      panel.userData.paint = { kind: 'door' };
      [0.4, -0.4].forEach(function (yy) {
        var inset = new THREE.Mesh(unitBox, doorPanelMat); inset.scale.set(W - 0.55, 0.55, 0.12); inset.position.y = yy; g.add(inset);
        inset.userData.paint = { kind: 'door' };
      });
      [-1, 1].forEach(function (s) {
        var knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat(0xf1c40f));
        knob.position.set(W / 2 - 0.25, -0.1, s * 0.1); g.add(knob);
      });
      var step = box(W + 0.5, 0.15, 0.6, 0xb9b6ad); step.position.set(0, -H / 2 - 0.075, 0.45); g.add(step);
      label(g, 'door');
    } else {
      var bottom = box(W, 0.1, 0.36, WHITE); bottom.position.y = -H / 2 + 0.05; g.add(bottom);
      var glass = new THREE.Mesh(unitBox, new THREE.MeshLambertMaterial({ color: 0x9fd3ff, transparent: true, opacity: 0.6 }));
      glass.scale.set(W - 0.2, H - 0.2, 0.04); g.add(glass);
      var mv = box(0.06, H - 0.2, 0.1, WHITE); g.add(mv);
      var mh = box(W - 0.2, 0.06, 0.1, WHITE); g.add(mh);
      var sill = box(W + 0.2, 0.08, 0.55, 0xdddddd); sill.position.y = -H / 2 - 0.04; g.add(sill);
      label(g, 'window');
    }
    scene.add(g);
    popIn(g, 600);
    sfx.pop();
    return 700;
  }

  // ------------------------------------------------------------------
  // Stage 8: paint
  // ------------------------------------------------------------------
  var PAINTS = ['#f6e7c8', '#ffd166', '#ff9ebb', '#8fd3fe', '#9be3a8', '#c3a6ff', '#ffffff', '#b5523b'];
  var paintColor = PAINTS[0];
  var paintedSomething = false;
  function paintWall(wi, hex) {
    var target = new THREE.Color(hex), isBrick = hex === '#b5523b';
    var froms = [], idx = [];
    for (var i = 0; i < brickData.length; i++) {
      if (brickData[i].wall !== wi) continue;
      bricks.getColorAt(i, tmpC); froms.push(tmpC.clone()); idx.push(i);
    }
    var tos = idx.map(function (i) {
      if (isBrick) return brickBase[i].clone();
      var c = target.clone(); var v = rnd(-0.03, 0.03); c.r += v; c.g += v; c.b += v; return c;
    });
    tween(400, function (k) {
      for (var n = 0; n < idx.length; n++) { tmpC.copy(froms[n]).lerp(tos[n], k); bricks.setColorAt(idx[n], tmpC); }
      bricks.instanceColor.needsUpdate = true;
    }, easeOutCubic);
    if (wi === 2) gableMats[0].color.set(hex);
    if (wi === 3) gableMats[1].color.set(hex);
  }
  function tryPaint(hits) {
    for (var i = 0; i < hits.length; i++) {
      var h = hits[i], o = h.object;
      if (o === bricks && h.instanceId !== undefined) { paintWall(brickData[h.instanceId].wall, paintColor); return true; }
      if (o === mortar && h.instanceId !== undefined) { paintWall(mortarData[h.instanceId].wall, paintColor); return true; }
      var p = o.userData.paint;
      if (p) {
        if (p.kind === 'gable') { paintWall(p.idx === 0 ? 2 : 3, paintColor); return true; }
        if (p.kind === 'door') { doorMat.color.set(paintColor); doorPanelMat.color.set(paintColor).multiplyScalar(0.85); return true; }
        if (p.kind === 'roof') { tileMatA.color.set(paintColor); tileMatB.color.set(paintColor).multiplyScalar(0.88); return true; }
      }
      return false; // first thing hit wasn't paintable
    }
    return false;
  }

  // ------------------------------------------------------------------
  // Finale: garden + confetti
  // ------------------------------------------------------------------
  function tree(x, z, s) {
    var g = new THREE.Group();
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.4, 8), mat(0x8b5a2b)); trunk.position.y = 0.7; g.add(trunk);
    var l1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 1), mat(0x3fa34d)); l1.position.y = 1.9; g.add(l1);
    var l2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), mat(0x52b85f)); l2.position.y = 2.7; g.add(l2);
    g.position.set(x, 0, z); g.scale.set(s, s, s); label(g, 'tree');
    return g;
  }
  function flower(x, z, color) {
    var g = new THREE.Group();
    var stem = box(0.05, 0.45, 0.05, 0x3c8d3c); stem.position.y = 0.22; g.add(stem);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), mat(color)); head.position.y = 0.5; g.add(head);
    var mid = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), mat(0xffe066)); mid.position.set(0, 0.52, 0.1); g.add(mid);
    g.position.set(x, 0, z); label(g, 'flower');
    return g;
  }
  var confetti = [];
  function startConfetti() {
    var cols = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93, 0xff9ebb];
    var geo = new THREE.PlaneGeometry(0.25, 0.16);
    for (var i = 0; i < 80; i++) {
      var m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide }));
      m.position.set(rnd(-7, 7), rnd(8, 16), rnd(-5, 7));
      m.userData.v = new THREE.Vector3(rnd(-0.6, 0.6), rnd(-2.5, -1.2), rnd(-0.6, 0.6));
      m.userData.spin = new THREE.Vector3(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6));
      scene.add(m); confetti.push(m);
    }
  }
  function updateConfetti(dt) {
    for (var i = confetti.length - 1; i >= 0; i--) {
      var m = confetti[i];
      m.position.addScaledVector(m.userData.v, dt);
      m.rotation.x += m.userData.spin.x * dt; m.rotation.y += m.userData.spin.y * dt;
      if (m.position.y < 0.05) { scene.remove(m); confetti.splice(i, 1); }
    }
  }
  function buildGarden() {
    var items = [];
    items.push(tree(-8, 5, 1.2), tree(8.5, 4, 1.0), tree(-9, -5, 1.4), tree(9, -6, 1.1), tree(4, 10, 0.9), tree(-12, 1, 1.0));
    var fc = [0xff595e, 0xffca3a, 0xff9ebb, 0xc3a6ff, 0xffffff];
    for (var i = 0; i < 9; i++) items.push(flower(-0.6 + i * 0.45, 3.75 + (i % 2) * 0.25, fc[i % fc.length]));
    for (var j = 0; j < 6; j++) items.push(flower(-3.7 + (j % 3) * 0.5, -3.7 - (j > 2 ? 0.4 : 0), fc[(j + 2) % fc.length]));
    for (var s = 0; s < 6; s++) {
      var stone = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.06, 10), mat(0xd8d2c4));
      stone.position.set(-2.0 + Math.sin(s) * 0.25, 0.03, 4.1 + s * 0.85); label(stone, 'path'); items.push(stone);
    }
    [[-3.2, 3.6], [3.3, 3.6], [-3.3, -3.6]].forEach(function (b) {
      var bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), mat(0x4caf50));
      bush.position.set(b[0], 0.35, b[1]); label(bush, 'bush'); items.push(bush);
    });
    items.forEach(function (it, i) { scene.add(it); popIn(it, 600, 300 + i * 70); });
    popOut(pile, 600);
  }

  // ------------------------------------------------------------------
  // Story / stages
  // ------------------------------------------------------------------
  function seq(n, ghostFn, actFn) {
    var items = [];
    for (var i = 0; i < n; i++) (function (i) { items.push({ ghost: function () { return ghostFn(i); }, act: function () { return actFn(i); } }); })(i);
    return items;
  }
  var STAGES = [
    {
      emoji: '📐',
      focus: { y: 0, r: 17, phi: 0.85 },
      phases: [{
        mode: 'any',
        items: FLAG_POS.map(function (p) {
          return {
            ghost: function () { return ghostBox(0.7, 1.8, 0.7, p[0], 0.9, p[1]); },
            act: function () { var f = makeFlag(p[0], p[1]); scene.add(f); flags.push(f); dropIn(f, 4, 650); sfx.pop(); return 700; }
          };
        }),
        onDone: function () {
          tween(600, function (k) { blueprintMat.opacity = 0.95 * (1 - k); }, linear, 400, function () { blueprint.visible = false; });
          return addStrings();
        }
      }]
    },
    {
      emoji: '⛏️',
      focus: { y: -0.5, r: 15, phi: 0.8 },
      phases: [{
        mode: 'seq',
        items: seq(4, function () { return ghostBox(HX * 2 - 0.1, 0.12, HZ * 2 - 0.1, 0, fillTop + 0.07, 0); }, digOnce)
      }]
    },
    {
      emoji: '🏗️',
      focus: { y: -0.3, r: 17, phi: 0.85 },
      phases: [
        {
          mode: 'seq',
          items: seq(1, function () { return ghostBox(HX * 2 - 0.3, 0.2, HZ * 2 - 0.3, 0, -PIT + 0.4, 0); }, placeRebar)
        },
        {
          mode: 'seq',
          onStart: truckDriveIn,
          startDelay: 1600,
          items: seq(3, function (i) { return ghostBox(HX * 2 - 0.1, 0.15, HZ * 2 - 0.1, 0, -PIT + (PIT + SLAB) * i / 3 + 0.08, 0); }, pourOnce),
          onDone: function () { truckDriveAway(); return 600; }
        }
      ]
    },
    {
      emoji: '🏛️',
      focus: { y: 1.2, r: 16, phi: 1.0 },
      onStart: function () { flags.concat(strings).forEach(function (f, i) { popOut(f, 400, i * 60); }); },
      phases: [{
        mode: 'any',
        items: COLS.map(function (c) {
          return {
            ghost: function () { return ghostBox(0.55, CH, 0.55, c[0], SLAB + CH / 2, c[1]); },
            act: function () { return raiseColumn(c[0], c[1]); }
          };
        }),
        onDone: addBeams
      }]
    },
    {
      emoji: '🧱',
      focus: { y: 1.2, r: 15, phi: 1.05 },
      phases: [{
        mode: 'seq',
        items: seq(ROWS / 2, function (i) {
          var r = i * 2, g = new THREE.Group(), y = SLAB + (r + 1) * RH, h = 2 * RH + 0.02;
          g.add(ghostBox(2 * WX, h, 0.4, 0, y, WZ)); g.add(ghostBox(2 * WX, h, 0.4, 0, y, -WZ));
          g.add(ghostBox(0.4, h, 2 * WZ, WX, y, 0)); g.add(ghostBox(0.4, h, 2 * WZ, -WX, y, 0));
          return g;
        }, function (i) { return layRows(i * 2); })
      }]
    },
    {
      emoji: '🔺',
      focus: { y: 2.5, r: 17, phi: 0.95 },
      phases: [
        {
          mode: 'any',
          items: TRUSS_X.map(function (x) {
            return {
              ghost: function () { return ghostBox(0.3, RIDGE - BEAM_TOP, 2 * EZ - 0.6, x, (RIDGE + BEAM_TOP) / 2, 0); },
              act: function () { return placeTruss(x); }
            };
          }),
          onDone: addGables
        },
        {
          mode: 'seq',
          items: seq(TILE_ROWS, function (k) { var g = new THREE.Group(); tileRowMeshes(k, true).forEach(function (m) { g.add(m); }); return g; }, placeTileRow)
        }
      ]
    },
    {
      emoji: '🚪',
      focus: { y: 1.3, r: 14, phi: 1.1 },
      phases: [{
        mode: 'any',
        items: openings.map(function (op) {
          return { ghost: function () { return openingGhost(op.w, op.o); }, act: function () { return buildOpening(op.w, op.o); } };
        })
      }]
    },
    {
      emoji: '🎨',
      focus: { y: 1.8, r: 16, phi: 1.05 },
      paint: true,
      phases: []
    }
  ];

  // ------------------------------------------------------------------
  // UI
  // ------------------------------------------------------------------
  var $ = function (id) { return document.getElementById(id); };
  var progressEl = $('progress');
  var dots = STAGES.map(function (s) { var d = document.createElement('div'); d.className = 'dot'; d.textContent = s.emoji; progressEl.appendChild(d); return d; });
  var homeDot = document.createElement('div'); homeDot.className = 'dot'; homeDot.textContent = '🏠'; progressEl.appendChild(homeDot);

  var cardText = '';
  function setCard(emoji, title, text, speak) {
    $('cardEmoji').textContent = emoji; $('cardTitle').textContent = title; $('cardText').textContent = text;
    cardText = cardLine(title, text);
    if (speak) say(cardText);
  }
  $('speakBtn').addEventListener('click', function () { unlockAudio(); say(cardText); });
  $('soundBtn').addEventListener('click', function () {
    muted = !muted; $('soundBtn').textContent = muted ? '🔇' : '🔊';
    if (muted) stopTalking(); else { unlockAudio(); sfx.click(); }
  });

  var palette = $('palette');
  PAINTS.forEach(function (c, i) {
    var s = document.createElement('button'); s.className = 'swatch' + (i === 0 ? ' sel' : ''); s.style.background = c;
    s.addEventListener('click', function () {
      paintColor = c; sfx.click();
      var all = palette.querySelectorAll('.swatch'); for (var k = 0; k < all.length; k++) all[k].className = 'swatch';
      s.className = 'swatch sel';
    });
    palette.appendChild(s);
  });

  var labelEl = $('label'), labelTimer = 0;
  function showLabel(text, x, y) {
    labelEl.textContent = text; labelEl.style.left = x + 'px'; labelEl.style.top = y + 'px';
    labelEl.className = 'show'; labelTimer = now + 2000;
    if (!isTalking()) say(text);   // never cut off an explanation with a name
  }

  // ------------------------------------------------------------------
  // Game flow
  // ------------------------------------------------------------------
  function cardLine(title, text) { return title + (/[.!?]$/.test(title) ? ' ' : '. ') + text; }
  // every line the game can say in a language (make-voice.py builds the same list)
  function storyLines() {
    var t = TXT.en, out = [t.ui.hint, cardLine(t.ui.finaleTitle, t.ui.finaleText)];
    t.stages.forEach(function (st) {
      out.push(cardLine(st.title, st.text));
      if (st.more) out.push(cardLine(st.title, st.more));
      if (st.done) out.push(cardLine(t.ui.great, st.done));
    });
    Object.keys(t.labels).forEach(function (k) { out.push(t.labels[k]); });
    return out;
  }
  var stageIdx = -1, phaseIdx = 0, phase = null, mode = 'build';
  var ghosts = [];
  var missCount = 0, lastHint = -99999;

  function startStage(i) {
    stageIdx = i;
    var st = STAGES[i];
    dots.forEach(function (d, k) { d.className = 'dot' + (k < i ? ' done' : (k === i ? ' now' : '')); });
    $('nextBtn').className = 'bigBtn';
    var tx = T().stages[i];
    setCard(st.emoji, tx.title, tx.text, false);
    focus(st.focus);
    if (st.onStart) st.onStart();
    if (st.paint) {
      mode = 'paint';
      palette.className = 'show';
      $('finishBtn').className = 'bigBtn show';
      return;
    }
    startPhase(0);
  }
  function startPhase(p) {
    phaseIdx = p;
    var def = STAGES[stageIdx].phases[p];
    phase = { def: def, index: 0 };
    var tx = T().stages[stageIdx];
    if (p > 0 && tx.more) setCard(STAGES[stageIdx].emoji, tx.title, tx.more, false);
    if (def.onStart) def.onStart();
    var cur = phase;
    after(def.startDelay || 0, function () {
      if (phase !== cur) return;
      if (def.mode === 'any') def.items.forEach(addGhost);
      else addGhost(def.items[0]);
    });
  }
  function addGhost(item) {
    var g = item.ghost();
    g.userData.item = item;
    g.traverse(function (o) { o.userData.ghostRoot = g; });
    g.updateMatrixWorld(true);
    var bb = new THREE.Box3().setFromObject(g);
    g.userData.center = bb.getCenter(new THREE.Vector3());
    g.userData.top = bb.max.y;
    scene.add(g); ghosts.push(g);
    popIn(g, 400);
  }
  function hitGhost(g) {
    ghosts.splice(ghosts.indexOf(g), 1);
    scene.remove(g);
    missCount = 0;
    var cur = phase, def = cur.def;
    var ms = g.userData.item.act() || 600;
    cur.index++;
    if (def.mode === 'seq' && cur.index < def.items.length) {
      after(ms * 0.8, function () { if (phase === cur) addGhost(def.items[cur.index]); });
    }
    if (cur.index === def.items.length) {
      after(ms + 150, function () { if (phase === cur) phaseDone(); });
    }
  }
  function phaseDone() {
    var def = phase.def;
    var extra = def.onDone ? def.onDone() : 0;
    after(extra + 200, function () {
      var st = STAGES[stageIdx];
      if (phaseIdx + 1 < st.phases.length) startPhase(phaseIdx + 1);
      else stageDone();
    });
  }
  function stageDone() {
    phase = null;
    var st = STAGES[stageIdx];
    sfx.ding();
    dots[stageIdx].className = 'dot done';
    setCard('⭐', T().ui.great, T().stages[stageIdx].done, true);
    after(600, function () {
      whenQuiet(function () {
        $('nextBtn').textContent = T().ui.next;
        $('nextBtn').className = 'bigBtn show';
      });
    });
  }
  $('nextBtn').addEventListener('click', function () {
    unlockAudio(); sfx.click();
    if (mode === 'explore') { location.reload(); return; }
    if (stageIdx + 1 < STAGES.length) startStage(stageIdx + 1);
  });
  $('finishBtn').addEventListener('click', function () { unlockAudio(); finale(); });

  function finale() {
    mode = 'explore';
    palette.className = ''; $('finishBtn').className = 'bigBtn';
    dots.forEach(function (d) { d.className = 'dot done'; }); homeDot.className = 'dot now';
    sfx.fanfare();
    setCard('🏠', T().ui.finaleTitle, T().ui.finaleText, true);
    startConfetti(); buildGarden();
    focus({ y: 1.5, r: 21, phi: 1.0 });
    cam.autoSpin = true;
    after(2500, function () { whenQuiet(function () { $('nextBtn').textContent = T().ui.again; $('nextBtn').className = 'bigBtn show'; }); });
  }

  // ------------------------------------------------------------------
  // Camera (simple orbit, touch + mouse)
  // ------------------------------------------------------------------
  var cam = {
    target: new THREE.Vector3(0, 0, 0), dTarget: new THREE.Vector3(0, 0, 0),
    theta: 0.55, phi: 0.85, dPhi: 0.85, radius: 26, dRadius: 17, autoSpin: false, lastTouch: 0
  };
  function focus(f) { cam.dTarget.set(0, f.y, 0); cam.dRadius = f.r; cam.dPhi = f.phi; }
  function updateCamera(dt) {
    var k = 1 - Math.pow(0.04, dt);
    cam.target.lerp(cam.dTarget, k);
    cam.radius = Math.max(5, Math.min(40, cam.radius + (cam.dRadius - cam.radius) * k));
    if (now - cam.lastTouch > 1500) cam.phi += (cam.dPhi - cam.phi) * k * 0.5;
    if (cam.autoSpin && now - cam.lastTouch > 4000) cam.theta += dt * 0.12;
    var r = cam.radius * (camera.aspect < 1 ? 1.45 : 1);
    camera.position.set(
      cam.target.x + r * Math.sin(cam.phi) * Math.sin(cam.theta),
      cam.target.y + r * Math.cos(cam.phi),
      cam.target.z + r * Math.sin(cam.phi) * Math.cos(cam.theta)
    );
    camera.lookAt(cam.target);
  }
  function rotateBy(dx, dy) {
    cam.theta -= dx * 0.008;
    cam.phi = Math.max(0.3, Math.min(1.45, cam.phi - dy * 0.006));
    cam.dPhi = cam.phi;
    cam.lastTouch = now;
  }
  function zoomTo(r) { cam.dRadius = cam.radius = Math.max(7, Math.min(32, r)); cam.lastTouch = now; }

  var ts = { sx: 0, sy: 0, lx: 0, ly: 0, moved: false, multi: false, t0: 0, pd: 0, pr: 0 };
  function tdist(e) { var a = e.touches[0], b = e.touches[1]; return Math.sqrt(Math.pow(a.clientX - b.clientX, 2) + Math.pow(a.clientY - b.clientY, 2)); }
  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault(); unlockAudio();
    if (e.touches.length === 1) {
      var t = e.touches[0];
      ts.sx = ts.lx = t.clientX; ts.sy = ts.ly = t.clientY; ts.moved = false; ts.multi = false; ts.t0 = now;
    } else if (e.touches.length === 2) {
      ts.multi = true; ts.pd = tdist(e); ts.pr = cam.radius;
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    if (e.touches.length === 1 && !ts.multi) {
      var t = e.touches[0];
      if (!ts.moved && Math.abs(t.clientX - ts.sx) + Math.abs(t.clientY - ts.sy) > 12) ts.moved = true;
      if (ts.moved) rotateBy(t.clientX - ts.lx, t.clientY - ts.ly);
      ts.lx = t.clientX; ts.ly = t.clientY;
    } else if (e.touches.length === 2) {
      zoomTo(ts.pr * ts.pd / Math.max(1, tdist(e)));
    }
  }, { passive: false });
  canvas.addEventListener('touchend', function (e) {
    e.preventDefault(); unlockAudio();
    if (e.touches.length === 0) {
      if (!ts.moved && !ts.multi && now - ts.t0 < 800) onTap(ts.sx, ts.sy);
      ts.multi = false;
    }
  }, { passive: false });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('touchmove', function (e) { if (e.target === canvas || e.touches.length > 1) e.preventDefault(); }, { passive: false });

  var mouse = { down: false, sx: 0, sy: 0, lx: 0, ly: 0, moved: false };
  canvas.addEventListener('mousedown', function (e) { unlockAudio(); mouse.down = true; mouse.sx = mouse.lx = e.clientX; mouse.sy = mouse.ly = e.clientY; mouse.moved = false; });
  window.addEventListener('mousemove', function (e) {
    if (!mouse.down) return;
    if (!mouse.moved && Math.abs(e.clientX - mouse.sx) + Math.abs(e.clientY - mouse.sy) > 6) mouse.moved = true;
    if (mouse.moved) rotateBy(e.clientX - mouse.lx, e.clientY - mouse.ly);
    mouse.lx = e.clientX; mouse.ly = e.clientY;
  });
  window.addEventListener('mouseup', function (e) {
    if (mouse.down && !mouse.moved && e.target === canvas) onTap(e.clientX, e.clientY);
    mouse.down = false;
  });
  canvas.addEventListener('wheel', function (e) { e.preventDefault(); zoomTo(cam.radius * (1 + e.deltaY * 0.001)); }, { passive: false });

  // ------------------------------------------------------------------
  // Tapping
  // ------------------------------------------------------------------
  // three r128's raycaster ignores .visible, so skip hidden / removed things ourselves
  function isShown(o) {
    while (o) { if (!o.visible) return false; if (o === scene) return true; o = o.parent; }
    return false;
  }
  var raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), proj = new THREE.Vector3();
  function onTap(x, y) {
    if (stageIdx < 0) return;
    ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);

    if (ghosts.length) {
      var gh = raycaster.intersectObjects(ghosts, true);
      var g = gh.length ? gh[0].object.userData.ghostRoot : null;
      if (!g) {
        // forgiving fingers: accept taps near a ghost's centre
        var best = 80, bi = -1;
        for (var i = 0; i < ghosts.length; i++) {
          proj.copy(ghosts[i].userData.center).project(camera);
          var sx = (proj.x + 1) / 2 * window.innerWidth, sy = (1 - proj.y) / 2 * window.innerHeight;
          var d = Math.sqrt((sx - x) * (sx - x) + (sy - y) * (sy - y));
          if (d < best) { best = d; bi = i; }
        }
        if (bi >= 0) g = ghosts[bi];
      }
      if (g) { hitGhost(g); return; }
    }

    var hits = raycaster.intersectObjects(labelRoots, true).filter(function (h) { return isShown(h.object); });
    if (mode === 'paint' && tryPaint(hits)) { sfx.splash(); paintedSomething = true; return; }

    var lbl = null;
    for (var h = 0; h < hits.length && !lbl; h++) {
      var o = hits[h].object;
      while (o && !o.userData.label) o = o.parent;
      if (o) lbl = T().labels[o.userData.label] || o.userData.label;
    }
    if (ghosts.length) {
      missCount++;
      if (missCount >= 2 && now - lastHint > 6000) {
        lastHint = now; missCount = 0; arrowPulse = now;
        sfx.boing(); say(T().ui.hint);
        return;
      }
    }
    if (lbl) { sfx.click(); showLabel(lbl, x, y); }
  }

  // ------------------------------------------------------------------
  // Main loop
  // ------------------------------------------------------------------
  var last = performance.now();
  function loop(t) {
    requestAnimationFrame(loop);
    var dt = Math.max(0, Math.min(0.05, (t - last) / 1000)); last = t; now = t;
    runTimers(); runTweens();
    updateCamera(dt);

    ghostMat.opacity = 0.28 + 0.3 * (0.5 + 0.5 * Math.sin(t * 0.006));
    if (ghosts.length) {
      var g0 = ghosts[0];
      var pulse = now - arrowPulse < 1500 ? 1.6 : 1;
      arrow.visible = true;
      arrow.scale.set(pulse, pulse, pulse);
      arrow.position.set(g0.userData.center.x, g0.userData.top + 1.0 + Math.abs(Math.sin(t * 0.005)) * 0.6, g0.userData.center.z);
    } else arrow.visible = false;

    if (truck.visible) drum.rotation.y += dt * drumSpeed;
    for (var i = 0; i < clouds.length; i++) { clouds[i].position.x += dt * 0.4; if (clouds[i].position.x > 55) clouds[i].position.x = -55; }
    if (confetti.length) updateConfetti(dt);
    if (labelTimer && now > labelTimer) { labelEl.className = ''; labelTimer = 0; }

    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);

  function begin() {
    $('finishBtn').textContent = T().ui.finish;
    unlockAudio(); sfx.fanfare();
    $('start').style.display = 'none';
    startStage(0);
    preloadVoices(storyLines());
  }
  $('startEn').addEventListener('click', begin);

  // test hook (used for automated checks only)
  window.__builder = { stages: STAGES, ghosts: ghosts, hit: function () { if (ghosts.length) hitGhost(ghosts[0]); }, finale: finale, storyLines: storyLines, begin: begin, lineKey: lineKey, cam: cam, camera: camera, scene: scene };
})();
