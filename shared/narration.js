(function () {
  'use strict';

  // Matches the UTF-16 hash in make-voice.py.
  function lineKey(text) {
    var cleaned = text.replace(/[\uD800-\uDFFF\u2190-\u2BFF\uFE0F\u200D]/g, '').replace(/\s+/g, ' ').trim();
    var hash = 5381;
    for (var i = 0; i < cleaned.length; i++) hash = ((hash * 33) ^ cleaned.charCodeAt(i)) >>> 0;
    return hash.toString(36);
  }

  window.createGameNarrator = function () {
    var AudioContext = window.AudioContext || window.webkitAudioContext;
    var audio = null, playing = null, request = 0;
    var clips = {};

    function stop() {
      request++;
      if (playing) {
        playing.stop();
        playing = null;
      }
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

    function speak(lines) {
      if (!AudioContext || !lines) return;
      stop();
      try {
        if (!audio) audio = new AudioContext();
        if (audio.state !== 'running') {
          var resume = audio.resume();
          if (resume) resume.catch(function () {});
        }
      } catch (error) {
        return;
      }

      var queue = Array.isArray(lines) ? lines : [lines];
      var id = request;

      function play(index) {
        if (id !== request || index >= queue.length) return;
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

    window.addEventListener('pagehide', stop);
    return { speak: speak, stop: stop };
  };
}());
