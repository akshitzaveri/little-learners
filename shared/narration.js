(function () {
  'use strict';

  // Matches the UTF-16 hash in make-voice.py.
  function lineKey(text) {
    var cleaned = text.replace(/[\uD800-\uDFFF←-⯿️‍]/g, '').replace(/\s+/g, ' ').trim();
    var hash = 5381;
    for (var i = 0; i < cleaned.length; i++) hash = ((hash * 33) ^ cleaned.charCodeAt(i)) >>> 0;
    return hash.toString(36);
  }

  // speak(lines)                      everyday feedback: a newer line replaces it, so the voice follows her hand
  // speak(lines, { important: true }) a "you did it / here's why" line: always plays to the end; anything said
  //                                   meanwhile waits, and only the newest waiting line is kept
  // whenQuiet(fn)                     run fn once nothing is being said (e.g. before showing the Next button)
  window.createGameNarrator = function () {
    var AudioContext = window.AudioContext || window.webkitAudioContext;
    var audio = null, playing = null, request = 0;
    var active = false, important = false, pending = null, waiters = [];
    var clips = {};

    function halt() {
      request++;
      if (playing) {
        try { playing.stop(); } catch (e) { /* already stopped */ }
        playing = null;
      }
    }

    function settle() {
      active = important = false;
      if (pending) {
        var next = pending;
        pending = null;
        speak(next.lines, next.opts);
        return;
      }
      var run = waiters;
      waiters = [];
      run.forEach(function (fn) { fn(); });
    }

    function stop() {
      halt();
      pending = null;
      settle();
    }

    function whenQuiet(fn) {
      if (active) waiters.push(fn);
      else fn();
    }

    function load(key) {
      if (!clips[key]) {
        clips[key] = new Promise(function (resolve, reject) {
          var xhr = new XMLHttpRequest();
          xhr.open('GET', 'voice/' + key + '.mp3');
          xhr.responseType = 'arraybuffer';
          xhr.timeout = 8000;
          xhr.onerror = xhr.ontimeout = reject;
          xhr.onload = function () {
            if (xhr.status !== 200) {
              reject();
              return;
            }
            // iOS 12 supports the callback form of decodeAudioData.
            audio.decodeAudioData(xhr.response, resolve, reject);
          };
          xhr.send();
        }).catch(function () {
          delete clips[key];
          return null;
        });
      }
      return clips[key];
    }

    function wake() {
      if (!AudioContext) return false;
      try {
        if (!audio) audio = new AudioContext();
        // iOS can leave the context 'suspended' or 'interrupted'; every tap gets a chance to wake it.
        if (audio.state !== 'running') {
          var resume = audio.resume();
          if (resume) resume.catch(function () {});
        }
        return true;
      } catch (error) {
        return false;
      }
    }

    function speak(lines, opts) {
      if (!AudioContext || !lines) return;
      var isImportant = !!(opts && opts.important);
      if (active && important && !isImportant) {
        pending = { lines: lines, opts: opts };
        return;
      }
      halt();
      if (!wake()) return;

      var queue = Array.isArray(lines) ? lines : [lines];
      var id = request;
      active = true;
      important = isImportant;

      function play(index) {
        if (id !== request) return;
        if (index >= queue.length) {
          settle();
          return;
        }
        load(lineKey(queue[index])).then(function (buffer) {
          if (id !== request) return;
          if (!buffer) {
            play(index + 1);
            return;
          }
          var source = audio.createBufferSource();
          source.buffer = buffer;
          source.connect(audio.destination);
          playing = source;
          source.onended = function () {
            if (playing === source) playing = null;
            play(index + 1);
          };
          source.start();
        });
      }
      play(0);
    }

    // Fetch and decode clips ahead of time so a line starts the moment it is asked for.
    function preload(lines) {
      if (!lines || !wake()) return;
      (Array.isArray(lines) ? lines : [lines]).forEach(function (line) { load(lineKey(line)); });
    }

    window.addEventListener('pagehide', stop);
    return { wake: wake, speak: speak, stop: stop, whenQuiet: whenQuiet, preload: preload };
  };
}());
