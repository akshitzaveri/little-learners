(function () {
  'use strict';
  var g=fieldGame(), c=g.ctx, stage=0, blocks=0, stamps=[], pages=[], pictures=[], title='';
  var prompts=['Dig a small hole.','Plant a seed.','Give it a drink.','Move the sun.','Stack blocks by the shoot.',
    'Move the sun again.','Visit the first flower.','Fly to the next flower.','Watch the green bump.','Pick your pumpkin!',
    'Finish the pattern.','What came first?','Name your book.','Your pumpkin story'];
  function leaf(x,y,tilt){g.oval(x,y,22,9,'#3c8753',tilt);g.line([[x-10,y],[x+9,y]],'#78ac64',2);}
  function flower(x,y){
    for(var i=0;i<5;i++){var a=i*Math.PI*2/5;g.oval(x+12*Math.cos(a),y+12*Math.sin(a),13,9,'#ffc634',a);}
    g.oval(x,y,8,8,'#b57528');
  }
  function pumpkin(x,y,r){
    [-.48,0,.48].forEach(function(offset){g.oval(x+r*offset,y,r*.58,r*.78,offset===0?'#feaa36':'#ed872f');});
    g.line([[x,y-r*.72],[x+3,y-r*.99],[x+10,y-r]],'#537744',5);
  }
  function garden(t){
    t=t || 0;
    g.sky();
    g.label('🧸',105,251,83);g.label('🧺',167,274,52);
    if(stage>=10) pumpkin(169,239,20);
    g.rect(0,283,800,107,'#9c6749');g.rect(0,281,800,9,'#735642');
    for(var i=0;i<18;i++)g.oval(18+i*46,318+(i%3)*19,5,3,'#bc8962');
    g.oval(405,284,stage?31:14,7,'#614d39');
    if(stage>=2)g.oval(405,296,12,6,'#ead19b',-.45);
    if(stage>=3){g.line([[405,300],[401,320],[410,336],[402,355]],'#f4dfaa',5);g.line([[407,333],[424,342]],'#f4dfaa',3);}
    if(stage>=4){
      g.line([[405,282],[397,258],[409,234],[406,210]],'#438052',7);leaf(389,248,.5);leaf(425,225,-.45);
      for(var j=0;j<blocks;j++){g.rect(324,258-24*j,24,23,['#eb996d','#6baba3','#ecbc57'][j]);}
    }
    if(stage>=6){
      g.line([[406,214],[470,198],[539,204],[595,191]],'#438052',7);leaf(498,189,-.45);
      flower(452,192);
      if(stage===8 && t){pumpkin(595,198,10+29*t);}
      else if(stage<9){g.oval(595,198,10,9,'#72a844');flower(597,180);}
      else if(stage===9)pumpkin(595,195,39);
      if(stage===6 || stage===7){
        var beeX=stage===6?349+99*t:448+146*t;
        g.label('🐝',beeX,159-27*Math.sin(t*Math.PI),38);
        if(stage===7)g.oval(beeX+5,155-27*Math.sin(t*Math.PI),4,4,'#e3a923');
      }
    }
    var sunX=stage===3?697-154*t:(stage===4?543:(stage===5?543+154*t:697));
    g.label('☀️',sunX,87-28*Math.sin(t*Math.PI),52);
    if(stage===2)g.label('💧',491,265,44);
    if(stage===10){
      ['🍃','🌼'].concat(stamps).forEach(function(s,k){g.label(s,281+k*57,370,33);});
    }
  }
  function snapshot(i){
    var thumb=document.createElement('canvas');thumb.width=240;thumb.height=117;
    thumb.getContext('2d').drawImage(g.canvas,0,0,240,117);pictures[i]=thumb;
  }
  function advance(){stage++;render();}
  function move(done){g.animate(garden,done);}
  function note(key){stage++;render();g.speak(key,render);}
  function stamp(icon){
    if(icon!==['🍃','🌼'][stamps.length%2]){document.getElementById('cue').textContent='Look at the last stamp.';return;}
    stamps.push(icon);if(stamps.length===4)advance();else render();
  }
  function book(){
    g.rect(0,0,800,390,'#e9caa6');g.rect(21,22,758,345,'#fff7dd');
    g.label(title || 'My pumpkin book',400,83,36);
    var order=stage===11?[2,0,1]:[0,1,2];
    order.forEach(function(id,i){
      var x=47+241*i;
      c.drawImage(pictures[id],x,125,224,110);
      g.label(['Seed','Flower','Fruit'][id],x+112,275,26);
      if(stage===11){
        if(pages.indexOf(id)!==-1)g.label('✓',x+112,328,34);
        else g.spot(['Seed','Flower','Fruit'][id],x+112,184,function(){
          if(id!==pages.length){document.getElementById('cue').textContent=['Find the seed.','Find the flower.','Find the fruit.'][pages.length];return;}
          pages.push(id);if(pages.length===3)advance();else render();
        });
      }
    });
  }
  function render(){
    g.scene(stage===11 && pages.length?'What came next?':prompts[stage]);
    if(stage<11)garden();else book();
    switch(stage){
      case 0: case 1:g.spot(stage?'Seed':'Soil',405,282,advance);break;
      case 2:snapshot(0);g.spot('Water',490,246,function(){note('root');});break;
      case 3: case 5:g.spot('Sun',stage===5?543:697,62,function(){move(advance);});break;
      case 4:g.action('Add a block',function(){blocks++;if(blocks===3)advance();else render();});break;
      case 6:snapshot(1);g.spot('First flower',452,191,function(){move(advance);});break;
      case 7:g.spot('Next flower',598,181,function(){move(function(){note('bee');});});break;
      case 8:g.spot('Green bump',596,198,function(){move(function(){note('fruit');});});break;
      case 9:snapshot(2);g.spot('Pumpkin',596,194,advance);break;
      case 10:g.action('Leaf 🍃',function(){stamp('🍃');});g.action('Flower 🌼',function(){stamp('🌼');});break;
      case 12:
        var input=document.createElement('input');input.type='text';input.maxLength=28;input.placeholder='My big pumpkin';input.setAttribute('aria-label','Book title');g.desk.appendChild(input);
        g.action('Open my book',function(){title=input.value.trim() || 'My big pumpkin';advance();g.speak('end',render);});break;
      case 13:g.action('Plant again',function(){stage=blocks=0;stamps=[];pages=[];title='';render();});break;
    }
  }
  render();
}());
