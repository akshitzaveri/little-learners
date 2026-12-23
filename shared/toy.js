/* Little Learners "toy" toolkit: a full-screen 2D canvas the child plays with, plus the page furniture
 * every game shares (home, sound, progress stars, sentence card with a speaker button, Next button,
 * guide hand, start screen, ending card). Written for iOS 12 Safari: ES5 style, touch events, no blur.
 *
 * A game page loads: shared/toy.css, shared/narration.js, <game>/text.js, shared/toy.js, <game>/game.js.
 * All words live in text.js (see DESIGN.md and sun-moon-earth/make-voice.py):
 *   every sentence given to toy.prompt()  must be listed in GAME_TEXT.en.stages[].prompts
 *   every line given to toy.explain()/toy.say() must be a GAME_TEXT.en.narration value (two words or more)
 * The toolkit logs console.error for a sentence or line that is not there (it would have no voice clip).
 *
 * COORDINATES. Game code and input use a logical 1024 x 768 space, scaled uniformly to fit the screen and
 * centred. With { portrait: true } the space becomes 768 x 1024 while the screen is upright; read toy.W,
 * toy.H and toy.portrait inside toy.onResize(). The card and buttons are DOM overlays: keep the bottom
 * ~150 logical px (and the top ~70) free of anything essential, or ask toy.safe().
 *
 * API
 *   var toy = createToy({ title, emoji, stars: 5, sky: '#0b1030' | function (ctx, t, dt), portrait: false });
 *   toy.W, toy.H, toy.portrait       logical size now
 *   toy.view()                       { x, y, w, h } logical rect of the whole screen (a sky function must fill it)
 *   toy.safe()                       { x, y, w, h } logical rect not covered by the top bar or the card
 *   toy.onResize(fn)                 called now and after every resize / rotation
 *   toy.onStart(fn)                  called once, when she presses Play
 *   toy.draw(fn(ctx, t, dt))         called every frame; t and dt in seconds, dt is never more than 0.05
 *   toy.onTap(fn(x, y))              a touch that moved less than 12 px
 *   toy.onDrag({ start(x, y), move(x, y), end(x, y) })
 *                                    start gets the point where the finger went down, once it has moved 12 px;
 *                                    return true to capture the drag. One finger is tracked.
 *   toy.tween(ms, step(k), done, ease)   k runs 0..1 (eased; default toy.ease.inOut). Returns { cancel() }.
 *   toy.after(ms, fn)                a timer on the game clock. Returns { cancel() }.
 *   toy.ease                         { linear, inOut, out, outBack }
 *   toy.ball(ctx, x, y, r, '#hex', alpha)   shaded ball from a cached sprite
 *   toy.glow(ctx, x, y, r, '#hex', alpha)   soft glow from a cached sprite
 *   toy.sprite(key, w, h, paint(ctx))       cached offscreen picture, w x h logical px; draw with ctx.drawImage(s, x, y, w, h)
 *   toy.rrect(ctx, x, y, w, h, r)    rounded-rectangle path (then fill or stroke)
 *   toy.text(ctx, str, x, y, size, color, { align, weight, baseline })   centred by default
 *   toy.rgba('#hex', a), toy.shade('#hex', f)   colour helpers (f: -1 black .. 1 white)
 *   toy.burst(x, y, { count, colors, speed, size, life, gravity })       little reward stars
 *   toy.prompt('Add one proton.')    put the instruction on the card and reset the help timers
 *   toy.hint(function () { return null | { x, y } | { x, y, toX, toY }; })   where the hand should point now
 *   toy.miss()                       a wrong try: the card flashes, the miss counter goes up
 *   toy.progress()                   a right move inside a longer step: resets the idle timer
 *   toy.explain(line, done)          the "why": always spoken to the end, shown on the card; done() when quiet
 *   toy.say(line)                    everyday feedback ("Three protons."): a newer line replaces it
 *   toy.busy()                       true while an explanation is being spoken
 *   toy.stage(i)                     tell the toolkit which stage she is on (highlights that star)
 *   toy.star(i)                      light star i
 *   toy.next(label, fn)              show the Next button once the voice is quiet; fn runs when pressed
 *   toy.finale(title, text, { again: fn, play: fn })   ending card: "Play again" and, with play, "Just play"
 *   toy.debug(fn)                    extra info for window.__toy.state()
 *
 * Help (DESIGN.md): after 2 misses or 10 s idle the speaker button glows; pressing it reads the sentence
 * word by word. After 3 misses or 20 s the hand points at toy.hint() (and slides along a drag).
 *
 * Tests drive every game through window.__toy = { hint(), nextVisible(), done(), state(), stage() }.
 * hint() is in page pixels. It must be correct whenever she is expected to act, and null while the voice
 * explains or an animation runs (the toolkit returns null by itself during explanations).
 *
 * Skeleton:
 *   var T = window.GAME_TEXT.en;
 *   var toy = createToy({ title: T.ui.title, emoji: '🧸', stars: 2, sky: '#22306b' });
 *   var stage = 0, got = false, bounce = 0;
 *   toy.draw(function (ctx, t, dt) {
 *     bounce = Math.max(0, bounce - dt * 3);
 *     toy.ball(ctx, 512, 330 - Math.sin(t * 2) * 8, 80 * (1 + bounce * 0.2), '#e94b3c');
 *   });
 *   toy.hint(function () { return got ? null : { x: 512, y: 330 }; });
 *   toy.onTap(function (x, y) {
 *     bounce = 1;                                   // always react
 *     if (got || toy.busy()) return;                // never change the lesson while the voice explains
 *     if (Math.abs(x - 512) > 90 || Math.abs(y - 330) > 90) { toy.miss(); return; }
 *     got = true; toy.star(stage); toy.burst(x, y);
 *     toy.explain(T.narration.ball, function () { toy.next(T.ui.next, nextStage); });
 *   });
 *   function nextStage() {
 *     stage++; got = false;
 *     if (stage === 2) { toy.finale(T.ui.finaleTitle, T.ui.finaleText, { again: restart }); return; }
 *     toy.stage(stage); toy.prompt(T.stages[stage].prompts[0]);
 *   }
 *   function restart() { stage = 0; got = false; toy.stage(0); toy.prompt(T.stages[0].prompts[0]); }
 *   toy.onStart(restart);
 */
(function () {
  'use strict';

  var FONT = '"Avenir Next", "Helvetica Neue", Arial, sans-serif';
  var LONG = 1024, SHORT = 768, TAP_SLOP = 12, MAX_DPR = 1.5;

  var ease = {
    linear: function (k) { return k; },
    inOut: function (k) { return k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k); },
    out: function (k) { return 1 - (1 - k) * (1 - k) * (1 - k); },
    outBack: function (k) { var c = 1.70158, u = k - 1; return 1 + (c + 1) * u * u * u + c * u * u; }
  };

  function rgb(hex) {
    var n = parseInt(hex.charAt(0) === '#' ? hex.slice(1) : hex, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(hex, a) {
    var c = rgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }
  // f < 0 mixes towards black, f > 0 towards white
  function shade(hex, f) {
    var c = rgb(hex), to = f < 0 ? 0 : 255, k = Math.abs(f);
    return 'rgb(' + Math.round(c[0] + (to - c[0]) * k) + ',' + Math.round(c[1] + (to - c[1]) * k) + ',' +
      Math.round(c[2] + (to - c[2]) * k) + ')';
  }
  function make(tag, id, parent, text) {
    var node = document.createElement(tag);
    if (id) node.id = id;
    if (text) node.textContent = text;
    (parent || document.body).appendChild(node);
    return node;
  }
  // Same joining rule as card_line() in make-voice.py, so the finale line finds its clip.
  function cardLine(title, text) {
    return title + (/[.!?]$/.test(title) ? ' ' : '. ') + text;
  }

  window.createToy = function (cfg) {
    cfg = cfg || {};
    var T = (window.GAME_TEXT && window.GAME_TEXT.en) || {};
    var ui = T.ui || {};
    var narrator = window.createGameNarrator();
    var toy = { W: LONG, H: SHORT, portrait: false, ease: ease, rgba: rgba, shade: shade };

    // ---------- words that have voice clips ----------
    var knownPrompts = {}, knownLines = {};
    (T.stages || []).forEach(function (st) {
      (st.prompts || []).forEach(function (p) { knownPrompts[p] = true; });
    });
    Object.keys(T.narration || {}).forEach(function (key) { knownLines[T.narration[key]] = true; });
    if (ui.finaleTitle) knownLines[cardLine(ui.finaleTitle, ui.finaleText || '')] = true;

    // ---------- page furniture ----------
    var canvas = make('canvas', 'c');
    var ctx = canvas.getContext('2d');
    var progress = make('div', 'progress', make('div', 'top'));
    var dots = [], i;
    for (i = 0; i < (cfg.stars || 0); i++) {
      dots.push(make('div', null, progress, '⭐'));
      dots[i].className = 'dot';
    }
    var homeBtn = make('a', 'homeBtn', null, '🏠');
    homeBtn.href = '../';
    homeBtn.setAttribute('aria-label', 'All games');
    var soundBtn = make('button', 'soundBtn', null, '🔊');
    soundBtn.setAttribute('aria-label', 'Sound on or off');
    var card = make('div', 'card');
    var cardBody = make('div', 'cardBody', card);
    var clue = make('div', 'clue', cardBody);
    clue.lang = 'en';
    var cardText = make('div', 'cardText', cardBody);
    var speakBtn = make('button', 'speakBtn', card, '🔊');
    speakBtn.setAttribute('aria-label', 'Read aloud');
    var nextBtn = make('button', 'nextBtn');
    nextBtn.className = 'bigBtn';
    var hand = make('div', 'guideHand', null, '👆');
    hand.setAttribute('aria-hidden', 'true');
    var finaleEl = make('div', 'finale');
    var finaleCard = make('div', 'finaleCard', finaleEl);
    make('div', 'finaleEmoji', finaleCard, cfg.emoji || '⭐');
    var finaleTitle = make('div', 'finaleTitle', finaleCard);
    var finaleText = make('div', 'finaleText', finaleCard);
    var finaleBtns = make('div', 'finaleBtns', finaleCard);
    var againBtn = make('button', 'againBtn', finaleBtns, ui.again || 'Play again');
    var playBtn = make('button', 'playBtn', finaleBtns, ui.play || 'Just play');
    againBtn.className = playBtn.className = 'endBtn';
    var startEl = make('div', 'start');
    make('div', null, startEl, cfg.emoji || '').className = 'big';
    make('h1', null, startEl, cfg.title || '');
    var startBtn = make('button', 'startEn', startEl, '▶ Play');

    // ---------- state ----------
    var dpr = 1, scale = 1, offX = 0, offY = 0;
    var time = 0, last = null;
    var started = false, sound = true;
    var drawFn = null, tapFn = null, dragFns = null, hintFn = null, debugFn = null, startFn = null;
    var resizeFns = [], tweens = [], timers = [], sparks = [], sprites = {};
    var promptText = '', rewardText = '', misses = 0, idle = 0, readTicket = 0;
    var explaining = false, explainQueue = [];
    var nextWanted = null, nextShown = false, quietAsked = false;
    var finaleOn = false, finaleOpts = null, stageNow = 0;

    // ---------- layout ----------
    function layout() {
      var w = window.innerWidth, h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      toy.portrait = !!cfg.portrait && h > w;
      toy.W = toy.portrait ? SHORT : LONG;
      toy.H = toy.portrait ? LONG : SHORT;
      scale = Math.min(w / toy.W, h / toy.H);
      offX = (w - toy.W * scale) / 2;
      offY = (h - toy.H * scale) / 2;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      sprites = {};
      resizeFns.forEach(function (fn) { fn(); });
    }
    function toPage(p) {
      var out = { x: Math.round(p.x * scale + offX), y: Math.round(p.y * scale + offY) };
      if (p.toX != null) {
        out.toX = Math.round(p.toX * scale + offX);
        out.toY = Math.round(p.toY * scale + offY);
      }
      return out;
    }
    toy.view = function () {
      return { x: -offX / scale, y: -offY / scale, w: window.innerWidth / scale, h: window.innerHeight / scale };
    };
    toy.safe = function () {
      var top = (homeBtn.getBoundingClientRect().bottom + 8 - offY) / scale;
      var bottom = (card.getBoundingClientRect().top - 8 - offY) / scale;
      top = Math.max(0, top);
      bottom = Math.min(toy.H, bottom);
      return { x: 0, y: top, w: toy.W, h: Math.max(0, bottom - top) };
    };
    toy.onResize = function (fn) { resizeFns.push(fn); fn(); };
    window.addEventListener('resize', layout);
    window.addEventListener('orientationchange', function () { setTimeout(layout, 300); });

    // ---------- clock: tweens and timers ----------
    toy.tween = function (ms, step, done, easing) {
      var tw = { t0: time, ms: Math.max(1, ms), step: step, done: done, ease: easing || ease.inOut, dead: false };
      tweens.push(tw);
      return { cancel: function () { tw.dead = true; } };
    };
    toy.after = function (ms, fn) {
      var timer = { at: time + ms / 1000, fn: fn, dead: false };
      timers.push(timer);
      return { cancel: function () { timer.dead = true; } };
    };
    function runClock() {
      var n, item, k;
      for (n = 0; n < timers.length; n++) {
        item = timers[n];
        if (!item.dead && time >= item.at) { item.dead = true; item.fn(); }
      }
      for (n = 0; n < tweens.length; n++) {
        item = tweens[n];
        if (item.dead) continue;
        k = Math.min(1, (time - item.t0) * 1000 / item.ms);
        if (item.step) item.step(item.ease(k));
        if (k >= 1) { item.dead = true; if (item.done) item.done(); }
      }
      timers = timers.filter(function (x) { return !x.dead; });
      tweens = tweens.filter(function (x) { return !x.dead; });
    }

    // ---------- drawing helpers ----------
    toy.sprite = function (key, w, h, paint) {
      var s = sprites[key];
      if (!s) {
        var px = dpr * scale;
        s = document.createElement('canvas');
        s.width = Math.max(1, Math.ceil(w * px));
        s.height = Math.max(1, Math.ceil(h * px));
        var sctx = s.getContext('2d');
        sctx.scale(s.width / w, s.height / h);
        paint(sctx);
        sprites[key] = s;
      }
      return s;
    };
    var BALL_SIZES = [24, 48, 96, 192];
    toy.ball = function (c, x, y, r, color, alpha) {
      if (r <= 0) return;
      var R = BALL_SIZES[BALL_SIZES.length - 1], n;
      for (n = 0; n < BALL_SIZES.length; n++) if (BALL_SIZES[n] >= r) { R = BALL_SIZES[n]; break; }
      var size = 2 * R + 4, mid = R + 2;
      var s = toy.sprite('ball|' + color + '|' + R, size, size, function (g) {
        var grad = g.createRadialGradient(mid - R * 0.35, mid - R * 0.4, R * 0.06, mid, mid, R);
        grad.addColorStop(0, shade(color, 0.7));
        grad.addColorStop(0.4, color);
        grad.addColorStop(1, shade(color, -0.5));
        g.fillStyle = grad;
        g.beginPath(); g.arc(mid, mid, R, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.beginPath(); g.ellipse(mid - R * 0.36, mid - R * 0.46, R * 0.2, R * 0.12, -0.6, 0, Math.PI * 2); g.fill();
      });
      var k = r / R, before = c.globalAlpha;
      if (alpha != null) c.globalAlpha = before * alpha;
      c.drawImage(s, x - mid * k, y - mid * k, size * k, size * k);
      c.globalAlpha = before;
    };
    toy.glow = function (c, x, y, r, color, alpha) {
      if (r <= 0) return;
      var R = 64;
      var s = toy.sprite('glow|' + color, 2 * R, 2 * R, function (g) {
        var grad = g.createRadialGradient(R, R, 0, R, R, R);
        grad.addColorStop(0, rgba(color, 0.9));
        grad.addColorStop(0.4, rgba(color, 0.3));
        grad.addColorStop(1, rgba(color, 0));
        g.fillStyle = grad;
        g.fillRect(0, 0, 2 * R, 2 * R);
      });
      var before = c.globalAlpha;
      if (alpha != null) c.globalAlpha = before * alpha;
      c.drawImage(s, x - r, y - r, 2 * r, 2 * r);
      c.globalAlpha = before;
    };
    toy.rrect = function (c, x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    };
    toy.text = function (c, str, x, y, size, color, opts) {
      opts = opts || {};
      c.font = (opts.weight || '800') + ' ' + size + 'px ' + FONT;
      c.textAlign = opts.align || 'center';
      c.textBaseline = opts.baseline || 'middle';
      c.fillStyle = color || '#fff';
      c.fillText(str, x, y);
    };
    toy.burst = function (x, y, opts) {
      opts = opts || {};
      var colors = opts.colors || ['#ffd84d', '#ffffff', '#7df9ff', '#ff9ecb'];
      var count = opts.count || 14, speed = opts.speed || 260, n, a, v;
      for (n = 0; n < count && sparks.length < 80; n++) {
        a = Math.random() * Math.PI * 2;
        v = speed * (0.4 + Math.random() * 0.6);
        sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3,
          g: opts.gravity == null ? 380 : opts.gravity, age: 0, life: (opts.life || 0.8) * (0.7 + Math.random() * 0.5),
          size: (opts.size || 11) * (0.7 + Math.random() * 0.6), color: colors[n % colors.length] });
      }
    };
    function starSprite(color) {
      return toy.sprite('star|' + color, 32, 32, function (g) {
        var n, a, r;
        g.fillStyle = color;
        g.beginPath();
        for (n = 0; n < 10; n++) {
          a = -Math.PI / 2 + n * Math.PI / 5;
          r = n % 2 ? 6.5 : 15;
          g.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r);
        }
        g.closePath(); g.fill();
      });
    }
    function drawSparks(dt) {
      var n, s, k, size;
      for (n = 0; n < sparks.length; n++) {
        s = sparks[n];
        s.age += dt;
        s.vy += s.g * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        k = 1 - s.age / s.life;
        if (k <= 0) continue;
        size = s.size * (0.5 + k);
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.drawImage(starSprite(s.color), s.x - size, s.y - size, size * 2, size * 2);
      }
      ctx.globalAlpha = 1;
      sparks = sparks.filter(function (p) { return p.age < p.life; });
    }

    // ---------- the frame loop ----------
    toy.draw = function (fn) { drawFn = fn; };
    function frame(ms) {
      window.requestAnimationFrame(frame);
      if (last === null) last = ms;
      var dt = (ms - last) / 1000;
      last = ms;
      if (!(dt > 0)) dt = 0;
      if (dt > 0.05) dt = 0.05;
      time += dt;
      runClock();
      tickButtons();
      help(dt);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      if (typeof cfg.sky !== 'function') {
        ctx.fillStyle = cfg.sky || '#0b1030';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, offX * dpr, offY * dpr);
      if (typeof cfg.sky === 'function') cfg.sky(ctx, time, dt);
      if (drawFn) drawFn(ctx, time, dt);
      drawSparks(dt);
    }

    // ---------- input: one finger, tap or drag ----------
    var touchId = null, down = null, mouseDown = false;
    function wake() { if (sound) narrator.wake(); }
    function logical(px, py) { return { x: (px - offX) / scale, y: (py - offY) / scale }; }
    function pressStart(px, py) {
      wake();
      var p = logical(px, py);
      down = { px: px, py: py, x0: p.x, y0: p.y, x: p.x, y: p.y, drag: false, captured: false };
    }
    function pressMove(px, py) {
      if (!down) return;
      var p = logical(px, py), dx = px - down.px, dy = py - down.py;
      down.x = p.x; down.y = p.y;
      if (!down.drag) {
        if (dx * dx + dy * dy < TAP_SLOP * TAP_SLOP) return;
        down.drag = true;
        down.captured = !!(started && dragFns && dragFns.start && dragFns.start(down.x0, down.y0));
      }
      if (down.captured && dragFns.move) dragFns.move(p.x, p.y);
    }
    function pressEnd(cancelled) {
      if (!down) return;
      var d = down;
      down = null;
      wake();
      if (d.drag) {
        if (d.captured && dragFns.end) dragFns.end(d.x, d.y);
      } else if (!cancelled && started && tapFn) {
        tapFn(d.x0, d.y0);
      }
    }
    function findTouch(list) {
      for (var n = 0; n < list.length; n++) if (list[n].identifier === touchId) return list[n];
      return null;
    }
    var active = { passive: false };
    canvas.addEventListener('touchstart', function (e) {
      e.preventDefault();
      if (touchId !== null) return;
      var t = e.changedTouches[0];
      touchId = t.identifier;
      pressStart(t.clientX, t.clientY);
    }, active);
    canvas.addEventListener('touchmove', function (e) {
      e.preventDefault();
      var t = findTouch(e.changedTouches);
      if (t) pressMove(t.clientX, t.clientY);
    }, active);
    function touchDone(e) {
      e.preventDefault();
      if (!findTouch(e.changedTouches)) return;
      touchId = null;
      pressEnd(e.type === 'touchcancel');
    }
    canvas.addEventListener('touchend', touchDone, active);
    canvas.addEventListener('touchcancel', touchDone, active);
    canvas.addEventListener('mousedown', function (e) {
      if (e.button !== 0 || touchId !== null) return;
      mouseDown = true;
      pressStart(e.clientX, e.clientY);
    });
    window.addEventListener('mousemove', function (e) { if (mouseDown) pressMove(e.clientX, e.clientY); });
    window.addEventListener('mouseup', function () { if (mouseDown) { mouseDown = false; pressEnd(false); } });
    // no rubber-band scrolling or pinch zoom anywhere on the page
    document.addEventListener('touchmove', function (e) { e.preventDefault(); }, active);
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    // iOS only lets sound start inside a touch: give every touch on the page the chance
    document.addEventListener('touchend', wake, true);
    document.addEventListener('click', wake, true);

    toy.onTap = function (fn) { tapFn = fn; };
    toy.onDrag = function (fns) { dragFns = fns; };

    // ---------- the sentence card ----------
    function stopReading() {
      readTicket++;
      for (var n = 0; n < clue.children.length; n++) clue.children[n].className = '';
    }
    function hideHand() { hand.style.display = 'none'; }
    toy.prompt = function (sentence) {
      if (!knownPrompts[sentence]) console.error('toy.prompt: not in text.js stages[].prompts: "' + sentence + '"');
      stopReading();
      promptText = sentence;
      rewardText = '';
      misses = 0;
      idle = 0;
      clue.innerHTML = '';
      sentence.split(' ').forEach(function (word, index) {
        if (index) clue.appendChild(document.createTextNode(' '));
        make('span', null, clue, word);
      });
      clue.style.display = '';
      cardText.textContent = '';
      card.className = '';
      speakBtn.className = '';
      hideHand();
    };
    toy.hint = function (fn) { hintFn = fn; };
    toy.miss = function () {
      misses++;
      idle = 0;
      card.className = '';
      void card.offsetWidth;            // restart the shake
      card.className = 'nudge';
      toy.after(450, function () { if (card.className === 'nudge') card.className = ''; });
    };
    toy.progress = function () { idle = 0; };

    function currentHint() {
      if (!started || explaining || finaleOn || !hintFn) return null;
      return hintFn() || null;
    }
    function help(dt) {
      if (!started || !promptText || explaining || finaleOn) { hideHand(); return; }
      idle += dt;
      speakBtn.classList.toggle('ready', misses >= 2 || idle >= 10);
      var h = (misses >= 3 || idle >= 20) ? currentHint() : null;
      if (!h) { hideHand(); return; }
      var x = h.x, y = h.y + Math.sin(time * 5) * 5, k;
      if (h.toX != null) {
        k = (time % 1.8) / 1.4;              // slide, then rest at the end for a moment
        k = ease.inOut(k > 1 ? 1 : k);
        x = h.x + (h.toX - h.x) * k;
        y = h.y + (h.toY - h.y) * k;
      }
      hand.style.display = 'block';
      hand.style.left = (x * scale + offX) + 'px';
      hand.style.top = (y * scale + offY) + 'px';
    }

    // Speaker button: read the sentence one recorded word at a time, lighting each word.
    function readPrompt() {
      stopReading();
      var ticket = readTicket, spans = clue.children;
      function read(index) {
        if (ticket !== readTicket) return;
        if (index) spans[index - 1].className = '';
        if (index >= spans.length) return;
        var began = time;
        spans[index].className = 'reading';
        narrator.speak(spans[index].textContent.replace(/[.!?]+$/, ''));
        narrator.whenQuiet(function () {
          var wait = 350 - (time - began) * 1000;   // still show each word when there is no sound
          if (wait > 0) toy.after(wait, function () { read(index + 1); });
          else read(index + 1);
        });
      }
      read(0);
    }
    function setSound(on) {
      sound = on;
      soundBtn.textContent = on ? '🔊' : '🔇';
      if (on) narrator.wake();
      else { stopReading(); narrator.stop(); }
    }
    speakBtn.addEventListener('click', function () {
      setSound(true);
      idle = 0;
      if (explaining) return;                        // the "why" is already being said
      if (promptText) readPrompt();
      else if (rewardText) narrator.speak(rewardText, { important: true });
    });
    soundBtn.addEventListener('click', function () { setSound(!sound); });

    // ---------- voice ----------
    function checkLine(line, who) {
      if (!knownLines[line]) console.error(who + ': not in text.js narration: "' + line + '"');
      else if (line.indexOf(' ') < 0) console.error(who + ': a narration line needs two words or more: "' + line + '"');
    }
    function readingTime(line) { return 1500 + 60 * line.length; }

    // One explanation at a time; each waits for the voice to be quiet, so nothing is ever cut.
    function runExplain() {
      if (explaining || !explainQueue.length) return;
      var job = explainQueue.shift(), finished = false;
      explaining = true;
      function finish() {
        if (finished) return;
        finished = true;
        explaining = false;
        if (job.done) job.done();
        runExplain();
      }
      if (job.show) job.show();
      if (!sound) { toy.after(readingTime(job.line), finish); return; }
      narrator.whenQuiet(function () {
        if (finished) return;
        if (!sound) { toy.after(readingTime(job.line), finish); return; }
        var began = time;
        narrator.speak(job.line, { important: true });
        narrator.whenQuiet(function () {
          // back at once means nothing was played (no clip, no audio): leave time to read it instead
          if (time - began < 0.3) toy.after(readingTime(job.line), finish);
          else finish();
        });
        // safety net: sound that never ends (an interrupted iOS audio session) must not freeze the game
        toy.after(6000 + 150 * job.line.length, finish);
      });
    }
    toy.explain = function (line, done) {
      checkLine(line, 'toy.explain');
      hideNext();
      explainQueue.push({ line: line, done: done, show: function () {
        stopReading();
        hideHand();
        promptText = '';
        rewardText = line;
        clue.style.display = 'none';
        cardText.textContent = line;
        card.className = 'reward';
        speakBtn.className = '';
      } });
      runExplain();
    };
    toy.say = function (line) {
      checkLine(line, 'toy.say');
      if (!sound || explaining || explainQueue.length) return;   // never queue chatter behind the "why"
      stopReading();
      narrator.speak(line);
    };
    toy.busy = function () { return explaining || explainQueue.length > 0; };

    // ---------- Next button ----------
    function hideNext() {
      nextShown = false;
      nextBtn.className = 'bigBtn';
    }
    function showWhenQuiet(show) {
      if (quietAsked) return;
      quietAsked = true;
      narrator.whenQuiet(function () {
        quietAsked = false;
        if (!toy.busy()) show();
      });
    }
    function tickButtons() {
      if (toy.busy()) return;
      if (nextWanted && !nextShown && !finaleOn) {
        showWhenQuiet(function () {
          if (!nextWanted || finaleOn) return;
          nextShown = true;
          nextBtn.textContent = nextWanted.label;
          nextBtn.className = 'bigBtn show';
        });
      }
      if (finaleOn && againBtn.className === 'endBtn') {
        showWhenQuiet(function () {
          if (!finaleOn) return;
          againBtn.className = 'endBtn show';
          if (finaleOpts.play) playBtn.className = 'endBtn show';
        });
      }
    }
    toy.next = function (label, fn) {
      hideNext();
      nextWanted = { label: label || ui.next || 'Next ▶', fn: fn };
    };
    nextBtn.addEventListener('click', function () {
      if (!nextShown || !nextWanted) return;
      var fn = nextWanted.fn;
      nextWanted = null;
      hideNext();
      if (fn) fn();
    });

    // ---------- progress and ending ----------
    function paintDots() {
      dots.forEach(function (dot, n) {
        if (dot.className.indexOf('done') < 0) dot.className = n === stageNow ? 'dot now' : 'dot';
      });
    }
    toy.stage = function (n) { stageNow = n; paintDots(); };
    toy.star = function (n) { if (dots[n]) dots[n].className = 'dot done'; };
    toy.finale = function (title, text, opts) {
      var line = cardLine(title, text);
      checkLine(line, 'toy.finale');
      finaleOn = true;
      finaleOpts = opts || {};
      nextWanted = null;
      hideNext();
      hideHand();
      finaleTitle.textContent = title;
      finaleText.textContent = text;
      againBtn.className = playBtn.className = 'endBtn';
      finaleEl.className = 'show';
      explainQueue.push({ line: line });
      runExplain();
    };
    function closeFinale(fn, resetStars) {
      if (!finaleOn) return;
      finaleOn = false;
      finaleEl.className = '';
      if (resetStars) {
        dots.forEach(function (dot) { dot.className = 'dot'; });
        stageNow = 0;
        paintDots();
      }
      if (fn) fn();
    }
    againBtn.addEventListener('click', function () { closeFinale(finaleOpts.again, true); });
    playBtn.addEventListener('click', function () { closeFinale(finaleOpts.play, false); });

    // ---------- start ----------
    toy.onStart = function (fn) { startFn = fn; };
    toy.debug = function (fn) { debugFn = fn; };
    function preloadVoices() {
      if (!narrator.preload || !T.narration) return;
      var optional = T.optional || [];
      var keys = Object.keys(T.narration);
      // the "why" lines first, then the chatter; one at a time so an old iPad is not swamped
      var lines = keys.filter(function (k) { return optional.indexOf(k) < 0; })
        .concat(keys.filter(function (k) { return optional.indexOf(k) >= 0; }))
        .map(function (k) { return T.narration[k]; });
      if (ui.finaleTitle) lines.push(cardLine(ui.finaleTitle, ui.finaleText || ''));
      lines.forEach(function (line, n) {
        toy.after(200 + n * 120, function () { if (sound) narrator.preload(line); });
      });
    }
    startBtn.addEventListener('click', function () {
      if (started) return;
      started = true;
      narrator.wake();
      startEl.className = 'gone';
      preloadVoices();
      if (startFn) startFn();
    });

    window.__toy = {
      hint: function () { var h = currentHint(); return h ? toPage(h) : null; },
      nextVisible: function () { return nextShown; },
      done: function () { return finaleOn; },
      stage: function () { return stageNow; },
      state: function () {
        return { started: started, stage: stageNow, prompt: promptText, reward: rewardText, misses: misses,
          idle: Math.round(idle * 10) / 10, explaining: toy.busy(), sound: sound, portrait: toy.portrait,
          game: debugFn ? debugFn() : null };
      }
    };

    layout();
    window.requestAnimationFrame(frame);
    return toy;
  };
}());
