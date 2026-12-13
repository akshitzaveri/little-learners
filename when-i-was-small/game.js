(function(){
  'use strict';
  var g=fieldGame(), step=0, age=0, marks=[], cells=1, reaching=false;
  var heights=[79,136,192], ages=['Baby','Age 3','Age 7'], floor=330;
  function room(){
    g.rect(0,0,800,390,'#f6dfc7');g.rect(0,315,800,75,'#bf8d70');
    g.rect(46,35,168,149,'#fff6db');g.rect(54,43,152,133,'#acd9db');g.oval(92,77,22,22,'#f9d67b');
    g.rect(127,43,6,133,'#fff6db');g.rect(54,107,152,6,'#fff6db');
    g.oval(386,334,148,18,'#dbaf91');g.rect(523,65,25,265,'#bb8161');
    for(var i=0;i<13;i++)g.rect(523,325-i*19,i%2?8:14,2,'#795644');
    marks.forEach(function(a){g.rect(510,floor-heights[a],60,4,'#40796f');g.label(ages[a],612,floor-heights[a]+8,20);});
    g.rect(401,141,93,11,'#845e4b');g.label('🧸',reaching?431:445,reaching?143:139,38);
  }
  function child(){
    var c=g.ctx, h=heights[age];c.save();c.translate(380,floor);c.scale(h/160,h/160);
    var baby=age===0, face='#ab6f50',head=baby?27:22;
    g.line([[-12,-49],[-15,-19],[-18,-5]],'#455e74',14);g.line([[12,-49],[16,-19],[20,-5]],'#455e74',14);
    g.oval(-19,-4,13,5,'#65473d');g.oval(22,-4,13,5,'#65473d');
    g.oval(0,-77,24,37,'#498a85');g.line([[-21,-96],[-32,-73],[-29,-57]],face,10);
    var hand=reaching?[42,-157]:[32,-64];
    g.line([[19,-96],reaching?[32,-121]:[31,-80],hand],face,10);
    g.oval(0,-160+head,head,head,face);g.oval(-2,-150,head*.93,10,'#45342f');
    g.oval(9,-135,2.3,3,'#392e2a');g.line([[7,-123],[12,-122],[15,-125]],'#784936',2);
    c.restore();
  }
  function cellsView(split){
    g.rect(0,0,800,390,'#dce9e4');g.line([[93,316],[233,104]],'#fff8df',46);
    [[75,310],[106,329],[220,89],[250,111]].forEach(function(p){g.oval(p[0],p[1],21,21,'#fff8df');});
    g.line([[203,187],[344,153]],'#669391',3);g.oval(505,194,164,151,'#628f8e');g.oval(505,194,154,141,'#fbebd8');
    var t=typeof split==='number'?split:cells-1;
    var centers=t===0?[[505,194]]:[[505-48*t,194-11*t],[505+45*t,194+13*t]];
    centers.forEach(function(p){g.oval(p[0],p[1],49,42,'#db948a',-.25);g.oval(p[0],p[1],42,35,'#f4b6a1',-.25);g.oval(p[0]-5,p[1],11,10,'#9a6171');});
  }
  function render(){
    var cues=['Meet baby Sam.','Mark how tall Sam is.','Slide to age three.','Mark the new height.','Slide to age seven.','Mark the new height.','Can Sam reach Teddy?','Look inside a bone.','Tap the cell.','Count the cells.','Watch Sam grow again.'];
    g.scene(cues[step]);
    if(step===8 || step===9)cellsView();else{room();child();}
    function next(){step++;render();}
    function notice(key){next();g.speak(key,render);}
    if(step===0)g.spot('Baby Sam',380,285,function(){notice('baby');});
    if(step===1 || step===3 || step===5){
      [0,1,2].forEach(function(a){
        g.spot('Height '+(a+1),534,floor-heights[a],function(){
          if(a!==age){document.getElementById('cue').textContent='Level with Sam’s head.';return;}
          marks.push(age);next();
        }).style.height='12%';
      });
    }
    if(step===2 || step===4 || step===10){
      var slider=document.createElement('input');slider.type='range';slider.min=0;slider.max=2;slider.step=1;slider.value=age;
      slider.setAttribute('aria-label','Sam’s age');g.desk.appendChild(slider);
      var tag=document.createElement('span');tag.textContent=ages[age];g.desk.appendChild(tag);
      slider.oninput=function(){age=Number(slider.value);tag.textContent=ages[age];room();child();};
      if(step<10)g.action('Mark my height',function(){
        if(age!==(step===2?1:2)){document.getElementById('cue').textContent=cues[step];return;}next();
      });
      else g.action('Start again',function(){step=age=0;marks=[];cells=1;reaching=false;render();});
    }
    if(step===6)g.spot('Teddy',445,117,function(){reaching=true;notice('shelf');});
    if(step===7)g.spot('Leg bone',365,300,next);
    if(step===8)g.spot('Cell',505,194,function(){g.animate(cellsView,function(){cells=2;notice('cells');});});
    if(step===9){
      g.action('One cell',function(){document.getElementById('cue').textContent='Count both pink shapes.';});
      g.action('Two cells',function(){reaching=false;next();g.speak('end',render);});
    }
  }
  render();
}());
