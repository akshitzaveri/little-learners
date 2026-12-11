(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  var text = window.SHADOW_TEXT;
  var directionButtons = $('directions').querySelectorAll('button');
  var timeButtons = $('times').querySelectorAll('button');
  var progressItems = $('progress').querySelectorAll('li');
  var timeNames = ['morning', 'noon', 'afternoon'];
  var icons = ['🌅', '☀️', '🌇'];
  var lang = 'en', stage = -1, time = 0, guess = -1, result = -1, visits = 0;
  var userDragging = false;
  var drawScene;

  try {
    drawScene = window.createShadowPlayground($('playground'));
  } catch (error) {
    $('sceneError').hidden = false;
    $('startGu').disabled = $('startEn').disabled = true;
    return;
  }

  var narrator = window.createGameNarrator();
  var muted = false;

  function cardLine(title, body) {
    return title + (/[.!?]$/.test(title) ? ' ' : '. ') + body;
  }

  function currentTitle() {
    return stage === 3 ? text[lang].ui.finaleTitle : text[lang].stages[stage].title;
  }

  function currentBody() {
    return stage === 3 ? text[lang].ui.finaleText : text[lang].stages[stage].text;
  }

  function observation() {
    if (result === -1) return '';
    var steps = text[lang].stages[stage === 3 ? 1 : stage].steps;
    return steps[result];
  }

  function speakCurrent() {
    if (!muted) narrator.speak(observation() || cardLine(currentTitle(), currentBody()));
  }

  function nearestTime(value) {
    return value < 25 ? 0 : (value < 75 ? 1 : 2);
  }

  function draw(animate) {
    var position = nearestTime(time);
    var missingSun = stage === 2 && guess === -1;
    $('scene').setAttribute('data-time', timeNames[position]);
    $('timeTag').hidden = stage < 0 || missingSun;
    $('timeTag').textContent = icons[position] + ' ' + text[lang].ui[timeNames[position]];
    drawScene({
      time: time,
      sun: !missingSun,
      shadow: (stage === 0 && result !== -1) || stage === 1 || (stage === 2 && !missingSun) || stage === 3,
      clue: stage === 2 && result !== 1,
      animate: animate
    });
  }

  function syncChoices(buttons, selected, correct, enabled) {
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', String(i === selected));
      buttons[i].className = i === correct ? 'correct' : '';
      buttons[i].disabled = !enabled;
    }
  }

  function render(animate) {
    var t = text[lang], ui = t.ui;
    var exploring = stage === 1 || stage === 3;
    var found = (stage === 0 || stage === 2) && result === 1;
    var canAdvance = found || (stage === 1 && visits === 7) || stage === 3;
    var timeIndex = nearestTime(time);

    $('activityTitle').textContent = currentTitle();
    $('activityText').textContent = currentBody();
    $('directions').hidden = stage !== 0;
    $('timeControl').hidden = stage === 0;
    $('time').hidden = !exploring;
    $('time').value = time;
    $('time').setAttribute('aria-valuetext', ui[timeNames[timeIndex]]);
    $('times').setAttribute('aria-label', stage === 2 ? ui.chooseTime : ui.time);
    $('feedback').hidden = result === -1;
    $('feedback').textContent = observation();
    $('feedback').className = found ? 'feedback success' : 'feedback';
    $('next').hidden = !canAdvance;
    $('next').textContent = stage === 2 ? ui.freePlay : (stage === 3 ? ui.again : ui.next);

    syncChoices(directionButtons, stage === 0 ? guess : -1, stage === 0 && found ? 0 : -1, !found);
    syncChoices(timeButtons, exploring ? timeIndex : guess, stage === 2 && found ? 2 : -1, !found);
    for (var i = 0; i < progressItems.length; i++) {
      var step = progressItems[i];
      step.className = i === stage ? 'current' : (i < stage ? 'done' : '');
      if (i === stage) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
      if (stage === 1 && (visits & (1 << i))) timeButtons[i].className = 'visited';
    }
    draw(animate);
  }

  function localize() {
    var t = text[lang], ui = t.ui;
    document.documentElement.lang = lang;
    document.title = ui.gameTitle;
    $('gameTitle').textContent = ui.gameTitle;
    $('homeLabel').textContent = ui.home;
    $('language').textContent = ui.language;
    $('language').lang = lang === 'en' ? 'gu' : 'en';
    $('replay').setAttribute('aria-label', ui.replay);
    $('replay').title = ui.replay;
    $('progress').setAttribute('aria-label', ui.progress);
    $('playground').setAttribute('aria-label', ui.scene);
    $('directions').setAttribute('aria-label', ui.chooseSide);
    $('time').setAttribute('aria-label', ui.time);
    var names = [ui.left, ui.behind, ui.right];
    for (var i = 0; i < 3; i++) {
      directionButtons[i].querySelector('b').textContent = names[i];
      timeButtons[i].querySelector('b').textContent = ui[timeNames[i]];
      progressItems[i].querySelector('b').textContent = t.stages[i].short;
    }
    syncSound();
  }

  function syncSound() {
    var label = muted ? text[lang].ui.soundOff : text[lang].ui.soundOn;
    $('sound').textContent = muted ? '🔇' : '🔊';
    $('sound').setAttribute('aria-label', label);
    $('sound').title = label;
  }

  function enter(next) {
    stage = next;
    time = next === 3 ? 100 : 0;
    guess = result = -1;
    visits = next === 1 ? 1 : 0;
    userDragging = false;
    render(false);
    $('activityTitle').focus();
    speakCurrent();
  }

  function begin(language) {
    lang = language;
    localize();
    $('landing').hidden = true;
    $('activity').hidden = $('progress').hidden = $('toolbar').hidden = false;
    $('lesson').setAttribute('aria-labelledby', 'activityTitle');
    enter(0);
  }

  function observe(value, index, animate, narrate) {
    time = value;
    result = index;
    if (index !== -1) visits |= 1 << index;
    render(animate);
    if (narrate && index !== -1) speakCurrent();
  }

  for (var i = 0; i < 3; i++) {
    directionButtons[i].addEventListener('click', function () {
      guess = Number(this.getAttribute('data-choice'));
      result = guess === 0 ? 1 : 0;
      render(false);
      speakCurrent();
    });
    timeButtons[i].addEventListener('click', function () {
      var value = Number(this.getAttribute('data-time'));
      if (stage === 2) {
        var firstGuess = guess === -1;
        time = value;
        guess = nearestTime(value);
        result = value === 100 ? 1 : 0;
        render(!firstGuess);
        speakCurrent();
      } else {
        observe(value, nearestTime(value), true, true);
      }
    });
  }

  $('time').addEventListener('input', function () {
    if (!userDragging) {
      narrator.stop();
      userDragging = true;
    }
    var value = Number(this.value);
    var index = nearestTime(value);
    observe(value, Math.abs(value - index * 50) <= 12 ? index : -1, false, false);
  });
  $('time').addEventListener('change', function () {
    userDragging = false;
    if (result !== -1) speakCurrent();
  });
  $('startEn').addEventListener('click', function () { begin('en'); });
  $('startGu').addEventListener('click', function () { begin('gu'); });
  $('next').addEventListener('click', function () { enter((stage + 1) % 4); });
  $('replay').addEventListener('click', function () {
    if (muted) {
      muted = false;
      syncSound();
    }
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
    render(false);
    speakCurrent();
  });
  draw(false);
}());
