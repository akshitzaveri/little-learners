/* Sun, Moon & Earth - a space game for kids (day & night, a year, the Moon's trip, Moon shapes).
 * Written for old iPads too: Safari 12 (WebGL 1, no Pointer Events, ES2017 syntax only).
 * Uses three.js r128 (the last release that still supports WebGL 1).
 */
(function () {
  'use strict';

  var THREE = window.THREE;
  if (!THREE) { document.getElementById('loading').textContent = 'Could not load three.min.js'; return; }

  // ------------------------------------------------------------------
  // Sizes (not to scale! the real Sun is far bigger and farther away)
  // ------------------------------------------------------------------
  var SUN_R = 3, ORBIT_R = 13, EARTH_R = 1, MOON_R = 0.32, MOON_D = 2.6;
  var HOME_LAT = 22 * Math.PI / 180, HOME_LON = 72 * Math.PI / 180;   // Gujarat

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
  renderer.setClearColor(0x05060f);

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  camera.layers.enable(1);                       // layer 1 = the Sun, layer 2 = helpers (ghosts and paths):
  camera.layers.enable(2);                       // both hidden from the "view from home" window
  var eyeCam = new THREE.PerspectiveCamera(36, 1, 0.05, 500);

  scene.add(new THREE.AmbientLight(0x6677aa, 0.14));
  var sunLight = new THREE.PointLight(0xffffff, 1.5, 0);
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
    boing: function () { tone(300, 0.25, 'sine', 0.25, 600); },
    whoosh: function () { noise(0.9, 'bandpass', 900, 0.35); tone(220, 0.9, 'sine', 0.08, 440); }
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
  var pendingSince = 0;
  function isTalking() {
    if (muted) return false;
    if (narration) return true;
    if (pendingSince && now - pendingSince < 3000) return true;   // clip still loading
    return !!(synth && synth.speaking);
  }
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
  var speechTicket = 0;
  function stopTalking() {
    speechTicket++;
    var activeWord = document.querySelector('#clue .reading');
    if (activeWord) activeWord.className = '';
    wantKey = null;
    pendingSince = 0;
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
    var ticket = speechTicket;
    wantKey = key;
    pendingSince = now || 1;
    loadClip(key, function (ok) {
      if (ticket !== speechTicket) return;
      if (wantKey === key) pendingSince = 0;
      if (wantKey !== key || muted) return;   // something newer was said meanwhile
      if (!ok) { speakFallback(text); return; }
      var src = actx.createBufferSource(), g = actx.createGain();
      g.gain.value = 1.0;
      src.buffer = clips[key]; src.connect(g); g.connect(actx.destination);
      src.onended = function () { if (narration === src) narration = null; };
      src.start(0); narration = src; pendingSince = 0;
    });
  }
  function preloadVoices(lines) {
    var i = 0;
    (function next() { if (i < lines.length) loadClip(lineKey(lines[i++]), next); })();
  }

  // ------------------------------------------------------------------
  // Space: stars, Sun, Earth (with our home), Moon
  // ------------------------------------------------------------------
  (function stars() {
    var n = 700, pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      var u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = 180;
      var s = Math.sqrt(1 - u * u);
      pos[i * 3] = r * s * Math.cos(t); pos[i * 3 + 1] = r * u; pos[i * 3 + 2] = r * s * Math.sin(t);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false })));
  })();

  function canvasTex(w, h, draw) {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    return new THREE.CanvasTexture(cv);
  }

  // Sun + glow
  var sunTex = canvasTex(256, 128, function (c, w, h) {
    c.fillStyle = '#ffb703'; c.fillRect(0, 0, w, h);
    for (var i = 0; i < 160; i++) {
      c.fillStyle = Math.random() < 0.5 ? 'rgba(255,240,120,0.5)' : 'rgba(255,120,0,0.35)';
      c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 3 + Math.random() * 10, 0, Math.PI * 2); c.fill();
    }
  });
  var sun = new THREE.Mesh(new THREE.SphereGeometry(SUN_R, 32, 24), new THREE.MeshBasicMaterial({ map: sunTex }));
  sun.layers.set(1); scene.add(sun);
  var glowTex = canvasTex(128, 128, function (c) {
    var g = c.createRadialGradient(64, 64, 10, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,220,120,1)'); g.addColorStop(0.35, 'rgba(255,170,40,0.45)'); g.addColorStop(1, 'rgba(255,120,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.scale.set(SUN_R * 4.6, SUN_R * 4.6, 1); glow.layers.set(1); scene.add(glow);
  label(sun, 'sun');

  // Earth texture: crude continents drawn from a few lon/lat points each
  var LANDS = [
    [[-165,65],[-140,70],[-95,72],[-75,62],[-55,52],[-65,45],[-80,30],[-82,25],[-97,18],[-105,22],[-117,32],[-125,42],[-125,50],[-140,58],[-165,60]],
    [[-50,82],[-25,80],[-20,70],[-45,60],[-55,70]],
    [[-80,10],[-60,8],[-35,-5],[-40,-22],[-55,-35],[-68,-55],[-75,-45],[-72,-20],[-81,-5]],
    [[-10,36],[-10,44],[-5,48],[5,52],[10,58],[20,70],[40,68],[70,73],[100,77],[140,72],[180,68],[170,60],[160,58],[140,52],[135,40],[122,30],[120,22],[108,18],[105,10],[100,14],[92,22],[88,22],[80,15],[78,8],[73,18],[68,24],[58,25],[52,27],[48,30],[56,24],[60,22],[55,17],[44,12],[38,20],[34,28],[35,36],[28,41],[22,36],[12,38],[10,44],[3,42],[-5,36]],
    [[-17,21],[-10,30],[-5,36],[10,37],[32,31],[35,28],[43,12],[51,12],[40,-15],[35,-25],[20,-35],[15,-25],[12,-5],[9,4],[-8,5],[-17,14]],
    [[114,-22],[122,-18],[130,-12],[137,-12],[142,-11],[146,-19],[153,-28],[150,-37],[140,-38],[131,-31],[115,-34]],
    [[-6,50],[2,51],[-2,58],[-6,57]], [[130,31],[141,36],[142,44],[139,40]],
    [[95,5],[105,-6],[115,-8],[120,-5],[110,2]], [[44,-25],[50,-15],[49,-12],[43,-20]]
  ];
  var earthTex = canvasTex(1024, 512, function (c, w, h) {
    c.fillStyle = '#2f6fd6'; c.fillRect(0, 0, w, h);
    var X = function (lon) { return (lon + 180) / 360 * w; }, Y = function (lat) { return (90 - lat) / 180 * h; };
    c.fillStyle = '#4caf50'; c.strokeStyle = '#3d8b40'; c.lineWidth = 3; c.lineJoin = 'round';
    LANDS.forEach(function (pts) {
      c.beginPath(); pts.forEach(function (p, i) { if (i) c.lineTo(X(p[0]), Y(p[1])); else c.moveTo(X(p[0]), Y(p[1])); });
      c.closePath(); c.fill(); c.stroke();
    });
    c.fillStyle = '#d9c27a';                                     // deserts
    [[20, 24, 70, 34], [45, 22, 40, 26], [125, -25, 40, 24]].forEach(function (d) { c.beginPath(); c.ellipse(X(d[0]), Y(d[1]), d[2], d[3], 0, 0, Math.PI * 2); c.fill(); });
    c.fillStyle = '#f4f8ff'; c.fillRect(0, Y(-68), w, h); c.fillRect(0, 0, w, Y(82));   // ice caps
  });
  var earthPivot = new THREE.Group(); scene.add(earthPivot);     // moves around the Sun, never rotates
  var earth = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 40, 28), new THREE.MeshLambertMaterial({ map: earthTex }));
  earthPivot.add(earth); label(earth, 'earth');

  var homeTex = canvasTex(128, 128, function (c) {
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(64, 64, 60, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ff7f11'; c.lineWidth = 8; c.stroke();
    c.font = '72px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🏠', 64, 70);
  });
  var home = new THREE.Sprite(new THREE.SpriteMaterial({ map: homeTex }));
  home.scale.set(0.42, 0.42, 1);
  home.position.set(Math.cos(HOME_LAT) * Math.cos(HOME_LON), Math.sin(HOME_LAT), -Math.cos(HOME_LAT) * Math.sin(HOME_LON)).multiplyScalar(EARTH_R * 1.2);
  earth.add(home); label(home, 'home');

  var moonTex = canvasTex(256, 128, function (c, w, h) {
    c.fillStyle = '#c9c9c9'; c.fillRect(0, 0, w, h);
    for (var i = 0; i < 70; i++) {
      var r = 2 + Math.random() * 9, x = Math.random() * w, y = 10 + Math.random() * (h - 20);
      c.fillStyle = 'rgba(90,90,90,' + (0.15 + Math.random() * 0.3) + ')'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
  });
  var moonPivot = new THREE.Group(); earthPivot.add(moonPivot);  // its rotation.y is the Moon's place around Earth
  var moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, 28, 20), new THREE.MeshLambertMaterial({ map: moonTex }));
  moon.position.x = MOON_D; moonPivot.add(moon); label(moon, 'moon');

  function ring(r, opacity) {
    var m = new THREE.Mesh(new THREE.RingGeometry(r - 0.04, r + 0.04, 96),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: opacity, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.layers.set(2);
    return m;
  }
  var earthPath = ring(ORBIT_R, 0.25); scene.add(earthPath);
  var moonPath = ring(MOON_D, 0.3); earthPivot.add(moonPath);

  // positions are angles, counter-clockwise seen from above (north), like the real thing
  var orbitA = 0, moonA = 0;
  function placeEarth() { earthPivot.position.set(ORBIT_R * Math.cos(orbitA), 0, -ORBIT_R * Math.sin(orbitA)); }
  function noonSpin() { return orbitA + Math.PI - HOME_LON; }          // earth.rotation.y that puts home facing the Sun
  function placeMoon() { moonPivot.rotation.y = moonA; }
  earth.rotation.y = noonSpin() - Math.PI * 0.6; moonA = 2.2;
  placeEarth(); placeMoon();

  // ------------------------------------------------------------------
  // Ghosts: glowing "tap me" spheres
  // ------------------------------------------------------------------
  var ghostMat = new THREE.MeshBasicMaterial({ color: 0x8fe3ff, transparent: true, opacity: 0.4, depthWrite: false });
  var sphereGeo = new THREE.SphereGeometry(1, 24, 16);
  function ghostAround(obj, r) {
    var g = new THREE.Mesh(sphereGeo, ghostMat);
    obj.getWorldPosition(g.position); g.scale.set(r, r, r); g.layers.set(2);
    g.userData.body = obj;
    return g;
  }
  // ------------------------------------------------------------------
  // Actions
  // ------------------------------------------------------------------
  var counterEl = document.getElementById('counter');
  function showCounter(days) { counterEl.textContent = '📅 ' + T().ui.days + ': ' + days; counterEl.className = 'show'; }
  function hideCounter() { counterEl.className = ''; }
  function pulse(obj, amt) {
    var s = obj.scale.x;
    tween(700, function (k) { var f = s * (1 + Math.sin(k * Math.PI) * amt); obj.scale.set(f, f, f); }, linear);
  }
  function stepLine(i) { var st = T().stages[stageIdx]; $('cardText').textContent = st.steps[i]; cardText = st.steps[i]; say(cardText); }
  function easeInOut(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
  function spinTo(target, dur) {
    var from = earth.rotation.y;
    tween(dur, function (k) { earth.rotation.y = from + (target - from) * k; }, easeInOut);
  }
  function moonTo(target, dur) {
    var from = moonA;
    tween(dur, function (k) { moonA = from + (target - from) * k; placeMoon(); }, easeInOut);
  }
  // ------------------------------------------------------------------
  // Stages (all words live in text.js)
  // ------------------------------------------------------------------
  function seq(n, ghostFn, actFn) {
    var items = [];
    for (var i = 0; i < n; i++) (function (i) { items.push({ ghost: function () { return ghostFn(i); }, act: function () { return actFn(i); } }); })(i);
    return items;
  }
  var yearDays = 0, moonDays = 0;
  var STAGES = [
    {
      emoji: '☀️', focus: { at: new THREE.Vector3(6.5, 0, 0), r: 25, phi: 1.2, theta: 0 },
      items: [
        { ghost: function () { return ghostAround(sun, SUN_R * 1.2); }, act: function () { pulse(sun, 0.12); pulse(glow, 0.25); sfx.boing(); stepLine(0); return 800; } },
        { ghost: function () { return ghostAround(earth, 1.4); }, act: function () { pulse(earth, 0.25); sfx.pop(); stepLine(1); return 800; } },
        { ghost: function () { return ghostAround(moon, 0.6); }, act: function () { pulse(moon, 0.4); sfx.pop(); moonTo(moonA + Math.PI, 2500); stepLine(2); return 2500; } }
      ]
    },
    {
      emoji: '🌗', focus: { follow: earthPivot, r: 5.5, phi: 1.25, theta: 0 },
      onStart: function () { earth.rotation.y = noonSpin(); },
      items: seq(4, function () { return ghostAround(earth, 1.4); }, function (i) {
        spinTo(noonSpin() + (i + 1) * Math.PI / 2, 1600); sfx.boing(); after(1600, function () { stepLine(i); }); return 1700;
      })
    },
    {
      emoji: '🎂', focus: { at: new THREE.Vector3(0, 0, 0), r: 38, phi: 0.6, theta: 0 },
      onStart: function () { popIn(earthPath, 600); earthPath.visible = true; yearDays = 0; showCounter(0); },
      items: seq(4, function () { return ghostAround(earth, 1.6); }, function (i) {
        var a0 = orbitA, s0 = earth.rotation.y, d0 = yearDays;
        sfx.whoosh();
        tween(2800, function (k) {
          orbitA = a0 + k * Math.PI / 2; placeEarth();
          earth.rotation.y = s0 + k * Math.PI * 2 * 8;
          yearDays = Math.round(d0 + k * (i === 3 ? 365 - d0 : 91)); showCounter(yearDays);
        }, easeInOut);
        after(2800, function () { stepLine(i); });
        return 3000;
      }),
      onDone: function () { orbitA = 0; placeEarth(); return 0; }
    },
    {
      emoji: '🌙', focus: { follow: earthPivot, r: 8.5, phi: 0.8, theta: 0 },
      onStart: function () { earthPath.visible = false; moonPath.visible = true; popIn(moonPath, 600); moonDays = 0; showCounter(0); },
      items: seq(4, function () { return ghostAround(moon, 0.6); }, function (i) {
        var d0 = moonDays, m0 = moonA;
        sfx.whoosh();
        tween(2200, function (k) {
          moonA = m0 + k * Math.PI / 2; placeMoon();
          moonDays = Math.round(d0 + k * (i === 3 ? 27 - d0 : 7)); showCounter(moonDays);
        }, easeInOut);
        after(2200, function () { stepLine(i); });
        return 2400;
      })
    },
    {
      emoji: '🌓', focus: { follow: earthPivot, r: 8.5, phi: 0.75, theta: 0 },
      onStart: function () { moonA = orbitA + Math.PI; placeMoon(); setInset(true); },
      items: seq(8, function () { return ghostAround(moon, 0.6); }, function (i) {
        moonTo(moonA + Math.PI / 4, 1500); sfx.pop();
        after(1500, function () { stepLine(i); });
        return 1700;
      })
    }
  ];

  // ------------------------------------------------------------------
  // UI
  // ------------------------------------------------------------------
  var $ = function (id) { return document.getElementById(id); };
  var progressEl = $('progress');
  var dots = STAGES.map(function (s) { var d = document.createElement('div'); d.className = 'dot'; d.textContent = s.emoji; progressEl.appendChild(d); return d; });
  var endDot = document.createElement('div'); endDot.className = 'dot'; endDot.textContent = '🚀'; progressEl.appendChild(endDot);

  function cardLine(title, text) { return title + (/[.!?]$/.test(title) ? ' ' : '. ') + text; }
  var cardText = '';
  function setCard(emoji, title, text, speak) {
    $('cardEmoji').textContent = emoji; $('cardTitle').textContent = title; $('cardText').textContent = text;
    cardText = speak === false ? text : cardLine(title, text);
    if (speak) say(cardText);
  }
  function showPrompt(sentence) {
    var clue = $('clue');
    clue.textContent = '';
    if (!sentence) return;
    sentence.split(' ').forEach(function (word, index) {
      if (index) clue.appendChild(document.createTextNode(' '));
      var span = document.createElement('span');
      span.textContent = word;
      clue.appendChild(span);
    });
  }
  function readPrompt() {
    stopTalking();
    var ticket = speechTicket;
    var words = $('clue').children;
    function read(index) {
      if (ticket !== speechTicket || index >= words.length) return;
      var word = words[index];
      var key = lineKey(word.textContent.replace(/[.!?]$/, ''));
      loadClip(key, function (ok) {
        if (ticket !== speechTicket) return;
        if (!ok) { read(index + 1); return; }
        var src = actx.createBufferSource();
        src.buffer = clips[key]; src.connect(actx.destination);
        narration = src;
        word.className = 'reading';
        src.onended = function () {
          if (ticket !== speechTicket) return;
          word.className = ''; narration = null; read(index + 1);
        };
        src.start(0);
      });
    }
    read(0);
  }
  $('speakBtn').addEventListener('click', function () {
    unlockAudio();
    muted = false; $('soundBtn').textContent = '🔊';
    if ($('clue').children.length) readPrompt();
    else if (cardText) say(cardText);
  });
  $('soundBtn').addEventListener('click', function () {
    muted = !muted; $('soundBtn').textContent = muted ? '🔇' : '🔊';
    if (muted) stopTalking(); else { unlockAudio(); sfx.click(); }
  });

  var insetOn = false, insetEl = $('inset');
  function setInset(on) { insetOn = on; insetEl.className = on ? 'show' : ''; $('insetCap').textContent = T().ui.inset; }
  function insetRect() {
    var r = insetEl.getBoundingClientRect(), b = 5;  // inside the CSS border
    return { x: r.left + b, y: window.innerHeight - r.bottom + b, w: r.width - 2 * b, h: r.width - 2 * b };
  }

  var labelEl = $('label'), labelTimer = 0;
  function showLabel(text, x, y) {
    labelEl.textContent = text; labelEl.style.left = x + 'px'; labelEl.style.top = y + 'px';
    labelEl.className = 'show'; labelTimer = now + 2000;
    if (mode !== 'learn' || !isTalking()) say(text);   // never cut off an explanation with a name
  }

  // every line the game can say in a language (make-voice.py builds the same list)
  function storyLines() {
    var t = TXT.en, out = [cardLine(t.ui.finaleTitle, t.ui.finaleText)];
    if (t.ui.explore) t.ui.explore.split(' ').forEach(function (word) { out.push(word.replace(/[.!?]$/, '')); });
    t.stages.forEach(function (st) {
      (st.prompts || []).forEach(function (prompt) {
        prompt.split(' ').forEach(function (word) { out.push(word.replace(/[.!?]$/, '')); });
      });
      (st.steps || []).forEach(function (s) { out.push(s); });
      if (st.done) out.push(cardLine(t.ui.great, st.done));
    });
    Object.keys(t.labels).forEach(function (k) { out.push(t.labels[k]); });
    return out;
  }

  // ------------------------------------------------------------------
  // Game flow
  // ------------------------------------------------------------------
  var stageIdx = -1, mode = 'learn', ghosts = [], cur = null;
  var missCount = 0, idleSince = 0, nudgeUntil = 0;

  function resetHelp() {
    missCount = 0; idleSince = now; nudgeUntil = 0;
    $('speakBtn').classList.remove('ready');
    $('card').classList.remove('nudge');
    $('guideHand').hidden = true;
  }

  var explored = {};
  function exploreFirst() {
    mode = 'explore';
    stageIdx = 0;
    focus(STAGES[0].focus);
    cam.target.copy(cam.dTarget);
    cam.radius = cam.dRadius; cam.phi = cam.dPhi; cam.theta = cam.dTheta;
    updateCamera(0);
    setCard(STAGES[0].emoji, T().stages[0].title, '', false);
    showPrompt(TXT.en.ui.explore);
    $('nextBtn').textContent = T().ui.next;
    $('nextBtn').className = 'bigBtn show';
  }

  function startStage(i) {
    mode = 'learn';
    hideCounter();
    stageIdx = i;
    var st = STAGES[i], tx = T().stages[i];
    dots.forEach(function (d, k) { d.className = 'dot' + (k < i ? ' done' : (k === i ? ' now' : '')); });
    $('nextBtn').className = 'bigBtn';
    stopTalking();
    setCard(st.emoji, tx.title, '', false);
    focus(st.focus);
    if (st.onStart) st.onStart();
    cur = { st: st, index: 0 };
    addGhost(st.items[0]);
  }
  function addGhost(item) {
    var prompts = TXT.en.stages[stageIdx].prompts;
    showPrompt(prompts[cur.index] || prompts[0]);
    resetHelp();
    var g = item.ghost();
    g.userData.item = item;
    g.userData.center = g.position.clone();
    g.userData.top = g.position.y + g.scale.y;
    g.userData.size = g.scale.y;
    scene.add(g); ghosts.push(g);
    popIn(g, 400);
  }
  function whenQuiet(fn) { (function check() { if (isTalking()) after(250, check); else fn(); })(); }
  function hitGhost(g) {
    ghosts.splice(ghosts.indexOf(g), 1);
    scene.remove(g);
    resetHelp();
    stopTalking();
    showPrompt('');
    var c = cur, st = c.st;
    var ms = g.userData.item.act() || 600;
    c.index++;
    after(ms, function () {
      whenQuiet(function () {
        if (cur !== c) return;
        if (c.index < st.items.length) addGhost(st.items[c.index]);
        else stageDone();
      });
    });
  }
  function stageDone() {
    var st = STAGES[stageIdx];
    var extra = st.onDone ? st.onDone() : 0;
    cur = null;
    after(extra, function () {
      sfx.ding();
      dots[stageIdx].className = 'dot done';
      setCard('⭐', T().ui.great, T().stages[stageIdx].done, false);
      cardText = cardLine(T().ui.great, T().stages[stageIdx].done);
      say(cardText);
      after(600, function () {
        whenQuiet(function () {
          $('nextBtn').textContent = T().ui.next;
          $('nextBtn').className = 'bigBtn show';
        });
      });
    });
  }
  $('nextBtn').addEventListener('click', function () {
    unlockAudio(); sfx.click();
    if (mode === 'play') { location.reload(); return; }
    if (mode === 'explore') { startStage(0); return; }
    if (stageIdx + 1 < STAGES.length) startStage(stageIdx + 1);
    else finale();
  });

  function finale() {
    mode = 'play';
    stageIdx = STAGES.length;
    dots.forEach(function (d) { d.className = 'dot done'; }); endDot.className = 'dot now';
    sfx.fanfare();
    setCard('🚀', T().ui.finaleTitle, T().ui.finaleText, true);
    earthPath.visible = true; moonPath.visible = true;
    focus({ at: new THREE.Vector3(0, 0, 0), r: 36, phi: 0.75 });
    cam.autoSpin = true;
    $('nextBtn').className = 'bigBtn';
    after(3000, function () { $('nextBtn').textContent = T().ui.again; $('nextBtn').className = 'bigBtn show'; });
  }

  // ------------------------------------------------------------------
  // Camera (simple orbit, touch + mouse)
  // ------------------------------------------------------------------
  var cam = {
    target: new THREE.Vector3(0, 0, 0), dTarget: new THREE.Vector3(0, 0, 0),
    theta: 0.9, phi: 1.0, dPhi: 1.0, radius: 45, dRadius: 25, autoSpin: false, lastTouch: 0, follow: null, dTheta: null
  };
  function focus(f) {
    cam.follow = f.follow || null;
    if (f.at) cam.dTarget.copy(f.at);
    cam.dRadius = f.r; cam.dPhi = f.phi;
    if (f.theta !== undefined) cam.dTheta = f.theta + Math.round((cam.theta - f.theta) / (Math.PI * 2)) * Math.PI * 2;
  }
  function updateCamera(dt) {
    var k = 1 - Math.pow(0.04, dt);
    if (cam.follow) cam.follow.getWorldPosition(cam.dTarget);
    if (cam.dTheta !== null && now - cam.lastTouch > 1500) cam.theta += (cam.dTheta - cam.theta) * k * 0.6;
    cam.target.lerp(cam.dTarget, k);
    cam.radius = Math.max(3, Math.min(60, cam.radius + (cam.dRadius - cam.radius) * k));
    if (now - cam.lastTouch > 1500) cam.phi += (cam.dPhi - cam.phi) * k * 0.5;
    if (cam.autoSpin && now - cam.lastTouch > 4000) { cam.dTheta = null; cam.theta += dt * 0.08; }
    var r = cam.radius * (camera.aspect < 1 ? 1.45 : 1);
    camera.position.set(
      cam.target.x + r * Math.sin(cam.phi) * Math.sin(cam.theta),
      cam.target.y + r * Math.cos(cam.phi),
      cam.target.z + r * Math.sin(cam.phi) * Math.cos(cam.theta)
    );
    camera.lookAt(cam.target);
  }
  function rotateBy(dx, dy) {
    cam.theta -= dx * 0.008; cam.dTheta = null;
    cam.phi = Math.max(0.3, Math.min(1.45, cam.phi - dy * 0.006));
    cam.dPhi = cam.phi;
    cam.lastTouch = now;
  }
  function zoomTo(r) { cam.dRadius = cam.radius = Math.max(3, Math.min(60, r)); cam.lastTouch = now; }

  function dragTarget(x, y) {
    return stageIdx === 1 && pick(x, y).target;
  }
  function dragScene(gesture, dx, dy) {
    if (gesture.planet) {
      if (ghosts[0] === gesture.planet) hitGhost(gesture.planet);
    } else rotateBy(dx, dy);
  }
  var ts = { sx: 0, sy: 0, lx: 0, ly: 0, moved: false, multi: false, t0: 0, pd: 0, pr: 0 };
  function tdist(e) { var a = e.touches[0], b = e.touches[1]; return Math.sqrt(Math.pow(a.clientX - b.clientX, 2) + Math.pow(a.clientY - b.clientY, 2)); }
  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault(); unlockAudio();
    if (e.touches.length === 1) {
      var t = e.touches[0];
      ts.sx = ts.lx = t.clientX; ts.sy = ts.ly = t.clientY; ts.moved = false; ts.multi = false; ts.t0 = now; ts.planet = dragTarget(t.clientX, t.clientY);
    } else if (e.touches.length === 2) {
      ts.multi = true; ts.pd = tdist(e); ts.pr = cam.radius;
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    if (e.touches.length === 1 && !ts.multi) {
      var t = e.touches[0];
      if (!ts.moved && Math.abs(t.clientX - ts.sx) + Math.abs(t.clientY - ts.sy) > 12) ts.moved = true;
      if (ts.moved) dragScene(ts, t.clientX - ts.lx, t.clientY - ts.ly);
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
  canvas.addEventListener('mousedown', function (e) { unlockAudio(); mouse.down = true; mouse.sx = mouse.lx = e.clientX; mouse.sy = mouse.ly = e.clientY; mouse.moved = false; mouse.planet = dragTarget(e.clientX, e.clientY); });
  window.addEventListener('mousemove', function (e) {
    if (!mouse.down) return;
    if (!mouse.moved && Math.abs(e.clientX - mouse.sx) + Math.abs(e.clientY - mouse.sy) > 6) mouse.moved = true;
    if (mouse.moved) dragScene(mouse, e.clientX - mouse.lx, e.clientY - mouse.ly);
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
  function isShown(o) {
    while (o) { if (!o.visible) return false; if (o === scene) return true; o = o.parent; }
    return false;
  }
  var raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), proj = new THREE.Vector3();
  raycaster.layers.enable(1); raycaster.layers.enable(2);
  function pick(x, y) {
    ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    var hits = raycaster.intersectObjects(labelRoots, false);
    var object = hits.length && isShown(hits[0].object) ? hits[0].object : null;
    var g = ghosts[0];
    if (!g) return { object: object };
    // A direct touch on a different planet takes precedence over the generous hit area.
    if (object) return { object: object, target: (object === g.userData.body ||
      (object === home && g.userData.body === earth)) ? g : null };
    proj.copy(g.userData.center).project(camera);
    var dx = (proj.x + 1) * window.innerWidth / 2 - x;
    var dy = (1 - proj.y) * window.innerHeight / 2 - y;
    var near = proj.z >= -1 && proj.z <= 1 && dx * dx + dy * dy <= 40 * 40;
    return { target: near || raycaster.intersectObject(g).length ? g : null };
  }
  function onTap(x, y) {
    if (stageIdx < 0) return;
    var hit = pick(x, y);
    if (hit.target) { hitGhost(hit.target); return; }
    if (hit.object) {
      var label = T().labels[hit.object.userData.label];
      sfx.click(); showLabel(label, x, y);
      if (mode === 'explore') {
        explored[hit.object === home ? 'earth' : hit.object.userData.label] = true;
        if (Object.keys(explored).length === 2) after(1400, function () {
          whenQuiet(function () { if (mode === 'explore') startStage(0); });
        });
      }
    }
    if (ghosts.length) {
      missCount++; idleSince = now; nudgeUntil = now + 450;
    }
  }

  // ------------------------------------------------------------------
  // Main loop
  // ------------------------------------------------------------------
  var last = performance.now(), tmpV = new THREE.Vector3(), tmpE = new THREE.Vector3();
  function loop(t) {
    requestAnimationFrame(loop);
    var dt = Math.max(0, Math.min(0.05, (t - last) / 1000)); last = t; now = t;
    runTimers(); runTweens();

    sun.rotation.y += dt * 0.05;
    if (mode === 'play') {
      orbitA += dt * 0.05; placeEarth();
      earth.rotation.y += dt * 1.2;
      moonA += dt * 0.35; placeMoon();
    }
    updateCamera(dt);

    ghostMat.opacity = 0.22 + 0.3 * (0.5 + 0.5 * Math.sin(t * 0.006));
    if (ghosts.length) {
      var elapsed = now - idleSince;
      $('speakBtn').classList.toggle('ready', missCount >= 2 || elapsed >= 10000);
      $('card').classList.toggle('nudge', now < nudgeUntil);
      var hand = $('guideHand');
      hand.hidden = missCount < 3 && elapsed < 20000;
      if (!hand.hidden) {
        proj.copy(ghosts[0].userData.center).project(camera);
        hand.style.left = ((proj.x + 1) * window.innerWidth / 2) + 'px';
        hand.style.top = ((1 - proj.y) * window.innerHeight / 2 + 6) + 'px';
      }
    }
    if (labelTimer && now > labelTimer) { labelEl.className = ''; labelTimer = 0; }

    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    renderer.render(scene, camera);

    if (insetOn) {
      // what the Moon looks like from our home: a camera on Earth's surface looking at the Moon
      moon.getWorldPosition(tmpV); earthPivot.getWorldPosition(tmpE);
      eyeCam.position.copy(tmpV).sub(tmpE).normalize().multiplyScalar(EARTH_R * 1.08).add(tmpE);
      eyeCam.lookAt(tmpV);
      var r = insetRect();
      renderer.setScissorTest(true);
      renderer.setScissor(r.x, r.y, r.w, r.h); renderer.setViewport(r.x, r.y, r.w, r.h);
      renderer.render(scene, eyeCam);
      renderer.setScissorTest(false);
    }
  }
  requestAnimationFrame(loop);

  function begin() {
    unlockAudio();
    $('start').style.display = 'none';
    exploreFirst();
    preloadVoices(storyLines());
  }
  $('startEn').addEventListener('click', begin);

  // test hook (used for automated checks only)
  window.__game = { hit: function () { if (ghosts.length) hitGhost(ghosts[0]); }, ghosts: ghosts, storyLines: storyLines, lineKey: lineKey,
    next: function () { $('nextBtn').click(); }, quiet: function () { return !isTalking(); }, state: function () { return { mode: mode, stage: stageIdx, ghosts: ghosts.length, next: $('nextBtn').className.indexOf('show') >= 0, ctx: actx && actx.state }; } };
})();
