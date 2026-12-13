(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var seats = Array.prototype.slice.call(document.querySelectorAll('[data-seat]'));
  var toysAt = document.querySelectorAll('#beam .seat');
  var arms = [-2, -1, 1, 2];
  var starts = [[1,0,0,0], [3,0,0,1], [0,2,1,0], [0,0,0,0]];
  var totals = [2,6,3,6];
  var names = ['Left end','Near left','Near right','Right end'];
  var text = window.GAME_TEXT.en;
  var wins = [text.narration.pair, text.narration.three, text.ui.finaleTitle + ' ' + text.ui.finaleText];
  var narrator = window.createGameNarrator();
  var stage = -1, counts = [1,0,0,1], pool = 0, picking = false, won = false, sound = true, timer;
  function bearCount(n) { return n + (n === 1 ? ' bear' : ' bears'); }
  function moment() { return counts.reduce(function (sum, n, i) { return sum + n * arms[i]; }, 0); }
  function hintSeat() {
    if (picking) return counts[2] ? 2 : 3;
    return 3;
  }
  function render() {
    clearTimeout(timer);
    $('park').classList.toggle('level', won || (stage === 3 && !moment() && pool < totals[3]));
    $('beam').style.transform = 'rotate(' + Math.max(-12, Math.min(12, moment() * 4)) + 'deg)';
    seats.forEach(function (seat, i) {
      toysAt[i].classList.remove('hint');
      seat.disabled = stage < 0 || won || (stage < 3 && i < 2) || (picking && !counts[i]);
      seat.setAttribute('aria-label', names[i] + ', ' + bearCount(counts[i]));
      var toys = '';
      for (var n = 0; n < counts[i]; n++) toys += '<span class="bear"><i></i></span>';
      if (!toys && !seat.disabled) toys = '<span class="empty">+</span>';
      toysAt[i].innerHTML = '<span class="pad"></span><span class="bears" aria-hidden="true">' + toys + '</span>';
    });
    $('left').textContent = bearCount(counts[0] + counts[1]);
    $('right').textContent = bearCount(counts[2] + counts[3]);
    $('pool').textContent = pool + ' to sit';
    $('lift').textContent = picking ? 'Add a bear' : 'Pick up';
    $('lift').disabled = picking ? !pool : !counts.some(function (n, i) { return n && (stage === 3 || i >= 2); });
    $('lift').hidden = $('help').hidden = won;
    if (stage < 0) return;
    if (won) $('prompt').textContent = ['One on each end!', 'Three on each end!', 'Two can balance one!'][stage];
    else if (stage === 3 && !moment() && pool < totals[3]) $('prompt').textContent = 'They balance!';
    else $('prompt').textContent = picking ? 'Pick up a bear.' : ['Make both ends level.', 'Add two bears.', 'Try a new seat.', 'Try any seat.'][stage];
    if (!won && stage < 3) timer = setTimeout(function () { toysAt[hintSeat()].classList.add('hint'); }, 10000);
  }
  function begin(nextStage) {
    stage = nextStage;
    counts = starts[stage].slice();
    pool = totals[stage] - counts.reduce(function (a,b) { return a+b; }, 0);
    picking = !pool;
    won = false;
    $('welcome').hidden = true;
    $('tools').hidden = false;
    $('next').hidden = true;
    $('again').hidden = stage !== 3;
    render();
  }
  seats.forEach(function (seat, i) {
    seat.onclick = function () {
      if (seat.disabled) return;
      if (picking) { counts[i]--; pool++; picking = false; }
      else { counts[i]++; pool--; picking = !pool; }
      won = stage < 3 && !pool && moment() === 0;
      render();
      if (won) {
        if (sound) narrator.speak(wins[stage], {important:true});
        narrator.whenQuiet(function () {
          $('next').textContent = stage === 2 ? 'Just play ›' : 'Next ›';
          $('next').hidden = false;
        });
      }
    };
  });
  $('startEn').onclick = $('again').onclick = function () { begin(0); };
  $('sandbox').onclick = function () { begin(3); };
  $('next').onclick = function () { begin(stage + 1); };
  $('lift').onclick = function () { picking = !picking; render(); };
  $('help').onclick = function () {
    if (stage < 3) toysAt[hintSeat()].classList.add('hint');
    if (sound) narrator.speak(picking ? text.narration.lift : text.narration.place);
  };
  $('sound').onclick = function () {
    sound = !sound;
    if (!sound) narrator.stop();
    this.textContent = sound ? 'Sound on' : 'Sound off';
    this.setAttribute('aria-pressed', String(sound));
  };
  render();
}());
