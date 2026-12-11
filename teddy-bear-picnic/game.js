(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  var text = window.PICNIC_TEXT;
  var narrator = window.createGameNarrator();
  var bears = $('plateButtons').querySelectorAll('button');
  var progress = $('progress').querySelectorAll('li');
  var lang = 'en', muted = false, round = 0;
  var tray, plates, splits;
  var needsFix = false, solved = false;
  var draw;

  try {
    draw = window.createPicnicScene($('picnic'));
  } catch (error) {
    $('board').classList.add('flat');
    draw = function () {};
  }

  function syncSound() {
    var ui = text[lang].ui;
    var label = muted ? ui.soundOff : ui.soundOn;
    $('sound').textContent = muted ? '🔇' : '🔊';
    $('sound').setAttribute('aria-label', label);
    $('sound').title = label;
  }

  function localize() {
    var data = text[lang], ui = data.ui;
    document.documentElement.lang = lang;
    document.title = ui.gameTitle;
    $('gameTitle').textContent = ui.gameTitle;
    $('home').textContent = ui.home;
    $('language').textContent = ui.language;
    $('language').lang = lang === 'en' ? 'gu' : 'en';
    $('replay').title = ui.replay;
    $('replay').setAttribute('aria-label', ui.replay);
    $('basketLabel').textContent = ui.basket;
    $('collectionTitle').textContent = ui.splits;
    for (var i = 0; i < progress.length; i++) progress[i].textContent = data.stages[i].short;
    syncSound();
  }

  function instructions() {
    var data = text[lang], stage = data.stages[round];
    return solved
      ? [data.ui.finaleTitle, data.ui.finaleText]
      : [stage.title, stage.text];
  }

  function feedback() {
    var data = text[lang];
    if (round === 0 && tray.length === 0) {
      return splits.length >= 3 ? data.narration.ready : data.stages[0].steps[0];
    }
    return needsFix && !solved ? data.stages[1].steps[tray.length ? 1 : 0] : '';
  }

  function speak(lines) {
    if (!muted) narrator.speak(lines);
  }

  function speakTitle() {
    var card = instructions();
    var separator = /[.!?]$/.test(card[0]) ? ' ' : '. ';
    speak(card[0] + separator + card[1]);
  }

  function speakCurrent() {
    if (round === 0 && !tray.length) {
      speak([text[lang].narration[plates[0].length], feedback()]);
    } else if (feedback()) {
      speak(feedback());
    } else {
      speakTitle();
    }
  }

  function render(options) {
    var ui = text[lang].ui;
    var labels = window.picnicPlatePositions(round);
    var splitting = round === 0 && tray.length === 0;
    var ready = splitting && splits.length >= 3;
    var prompt = instructions();

    $('activityTitle').textContent = prompt[0];
    $('activityText').textContent = prompt[1];
    $('remaining').textContent = tray.length;
    $('basketStatus').setAttribute('aria-label', tray.length + ' ' + ui.basket);
    $('equation').hidden = !splitting && !solved;
    $('equation').textContent = solved ? '2 + 2 + 2 + 2 = 8'
      : (splitting ? plates[0].length + ' + ' + plates[1].length + ' = 7' : '');
    $('equation').className = solved ? 'equation fair' : 'equation';
    $('collection').hidden = splits.length === 0;
    var list = $('splits');
    while (list.children.length < splits.length) list.appendChild(document.createElement('li'));
    while (list.children.length > splits.length) list.removeChild(list.lastElementChild);
    splits.forEach(function (split, index) {
      list.children[index].textContent = split.left + ' + ' + split.right;
    });

    var message = feedback();
    $('feedback').hidden = !message;
    $('feedback').textContent = message;
    $('feedback').className = ready ? 'feedback ready' : 'feedback';
    $('next').hidden = !ready && !solved;
    $('next').textContent = solved ? ui.again : ui.next;

    for (var i = 0; i < progress.length; i++) {
      progress[i].className = i === round && !solved ? 'current' : (i < round || solved ? 'done' : '');
      if (i === round && !solved) progress[i].setAttribute('aria-current', 'step');
      else progress[i].removeAttribute('aria-current');
    }

    for (var bear = 0; bear < bears.length; bear++) {
      var button = bears[bear], plate = plates[bear];
      button.hidden = !plate;
      if (!plate) continue;
      var count = plate.length;
      button.style.left = labels[bear] + '%';
      button.querySelector('.bear-name').textContent = ui.bears[bear];
      button.querySelector('b').textContent = count;
      button.setAttribute('aria-label', ui.bears[bear] + ', ' + count + ' ' + (count === 1 ? ui.berry : ui.berries));
      button.className = needsFix && count > 2 ? 'bear extra' : 'bear';
      button.disabled = solved;
    }

    draw(round, tray, plates, options || {});
  }

  function reset(next) {
    round = next;
    tray = round === 0 ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5, 6, 7];
    plates = round === 0 ? [[], []] : [[], [], [], []];
    splits = [];
    needsFix = solved = false;
    render({ reset: true });
  }

  function enter(next) {
    reset(next);
    $('activityTitle').focus();
    speakTitle();
  }

  function begin(language) {
    lang = language;
    localize();
    $('landing').hidden = true;
    $('activity').hidden = $('basketStatus').hidden = $('plateButtons').hidden = $('toolbar').hidden = false;
    $('lesson').setAttribute('aria-labelledby', 'activityTitle');
    enter(0);
  }

  function rememberSplit() {
    var left = plates[0].length, right = plates[1].length;
    var key = Math.min(left, right);
    if (!splits.some(function (split) { return split.key === key; })) {
      splits.push({ key: key, left: left, right: right });
    }
  }

  function share(index) {
    if (solved) return;
    var chosen = plates[index];
    var before = splits.length;
    var firstSplit = round === 0 && tray.length === 1;

    if (tray.length) {
      chosen.push(tray.pop());
    } else if (round === 0) {
      var other = plates[1 - index];
      if (!other.length) return;
      chosen.push(other.pop());
    } else if (chosen.length > 2) {
      tray.push(chosen.pop());
      speak(feedback());
    } else {
      speakCurrent();
      return;
    }

    if (!tray.length) {
      if (round === 0) {
        rememberSplit();
        var equation = text[lang].narration[plates[0].length];
        var hitGoal = before < 3 && splits.length === 3;
        speak(firstSplit || hitGoal ? [equation, feedback()] : equation);
      } else {
        solved = plates.every(function (plate) { return plate.length === 2; });
        needsFix = !solved;
        if (solved) speakTitle();
        else speak(feedback());
      }
    }
    render({ celebrate: solved });
  }

  for (var i = 0; i < bears.length; i++) {
    bears[i].addEventListener('click', function () { share(Number(this.getAttribute('data-plate'))); });
  }
  $('startGu').addEventListener('click', function () { begin('gu'); });
  $('startEn').addEventListener('click', function () { begin('en'); });
  $('next').addEventListener('click', function () { enter(solved ? 0 : 1); });
  $('replay').addEventListener('click', function () {
    muted = false;
    syncSound();
    speakCurrent();
  });
  $('sound').addEventListener('click', function () {
    muted = !muted;
    syncSound();
    if (muted) narrator.stop();
    else speakCurrent();
  });
  $('language').addEventListener('click', function () {
    lang = lang === 'en' ? 'gu' : 'en';
    localize();
    render();
    speakCurrent();
  });
  reset(0);
}());
