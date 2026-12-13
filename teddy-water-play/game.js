(function () {
  'use strict';
  var g=fieldGame(), cup=0, scoops=0, guess=0, mode='pick', results={};
  var sizes=[1,2], capacity=6;
  function jug(level){
    var c=g.ctx;
    g.sky();g.rect(0,310,800,80,'#c59060');
    for(var i=0;i<5;i++)g.line([[0,319+i*17],[800,319+i*17]],'#b78057',2);
    g.label('🧸',120,290,93);
    g.line([[540,114],[603,114],[618,139],[610,202],[574,216]],'#527c7e',9);
    c.save();c.beginPath();c.moveTo(362,64);c.lineTo(555,64);c.lineTo(580,305);
    c.lineTo(374,305);c.lineTo(389,95);c.closePath();c.clip();
    g.rect(350,58,236,253,'#e4f4e7');
    var top=298-level*34;
    g.rect(350,top,240,305-top,'#58b9cf');g.oval(472,top,110,6,'#91e2e3');
    for(var k=1;k<=6;k++)g.line([[524,298-k*34],[552,298-k*34]],k===6?'#ae533c':'#638b91',k===6?5:2);
    c.restore();
    g.line([[362,64],[555,64],[580,305],[374,305],[389,95],[362,64]],'#456971',5);
    g.label('Full',634,97,21);
  }
  function drawCup(x,y,size,tilt){
    var c=g.ctx, scale=size===1?.76:1.12;
    c.save();c.translate(x,y);c.rotate(tilt || 0);c.scale(scale,scale);
    g.line([[34,-12],[53,-13],[55,3],[39,12]],'#985746',6);
    g.rect(-35,-22,73,48,size===1?'#e58969':'#d79b32');
    g.oval(1,26,36,7,size===1?'#d4765a':'#bb8429');
    g.oval(1,-22,37,7,'#fff1cf');g.oval(1,-22,29,4,'#5faec3');c.restore();
  }
  function choose(size){cup=size;scoops=guess=0;mode='guess';render();}
  function pour(){
    g.animate(function(t){
      var amount=scoops*cup+cup*t;
      jug(amount);drawCup(330,77,cup,t*.9);
      if(t>.12 && t<.9)g.line([[352,70],[392,100],[413,298-amount*34]],'#6bc5dc',6);
    },function(){
      scoops++;
      if(scoops*cup===capacity){
        results[cup]=scoops;mode=results[1] && results[2]?'compare':'full';render();
        g.speak('full',render);
      } else render();
    });
  }
  function render(){
    var cue={pick:'Pick a cup.',guess:'Guess how many scoops.',pour:'Pour a scoop.',full:'The jug is full!',compare:'Which cup took fewer scoops?',done:'Same jug. Fewer scoops!'};
    g.scene(cue[mode]);jug(scoops*cup);
    if(mode==='pick' || mode==='compare' || mode==='done'){
      drawCup(217,244,1);drawCup(697,236,2);
      if(mode!=='pick'){g.label(results[1]+' scoops',217,300,22);g.label(results[2]+' scoops',697,300,22);}
      if(mode!=='done')sizes.forEach(function(size,i){
        g.spot(size===1?'Small cup':'Big cup',i?697:217,240,function(){
          if(mode==='pick')choose(size);
          else if(size===2){mode='done';render();g.speak('end',render);}
          else document.getElementById('cue').textContent='Which number is smaller?';
        });
      });
    } else {
      drawCup(266,235,cup);
      if(guess)g.label('My guess: '+guess,175,71,24);
      if(mode==='pour' || mode==='full')g.label(scoops+(scoops===1?' scoop':' scoops'),475,360,28);
      if(mode==='guess')for(var n=1;n<=6;n++)(function(value){
        g.action(String(value),function(){guess=value;mode='pour';render();});
      }(n));
      if(mode==='pour')g.spot('Pour cup',266,228,pour);
      if(mode==='full')g.action('Try the other cup',function(){choose(cup===1?2:1);});
    }
    if(mode==='done')g.action('Fill it again',function(){cup=scoops=guess=0;results={};mode='pick';render();});
  }
  render();
}());
