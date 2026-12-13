(function () {
  'use strict';
  var g = fieldGame();
  var row = [], mode = 'stamp', mistake = 0;
  var names = ['Flower', 'Leaf', 'Sun'];
  var symbols = ['🌸', '🍃', '☀️'];
  var border = [[104,61],[251,61],[400,61],[549,61],[696,61],[696,192],
    [696,325],[549,325],[400,325],[251,325],[104,325],[104,192]];
  var cloth = '#802e51', cream = '#ffe2b0';

  function stamp(id,x,y,size) {
    var c=g.ctx;
    c.save();c.translate(x,y);c.scale(size,size);
    if(id===0){
      for(var i=0;i<8;i++){c.rotate(Math.PI/4);g.oval(0,-15,9,15,'#ffabc0');}
      g.oval(0,0,9,9,'#f2c65a');
    } else if(id===1){
      g.oval(0,0,15,29,'#92d5a2',.68);
      g.line([[-16,19],[13,-18]],'#226658',3);
    } else {
      for(var j=0;j<10;j++){c.rotate(Math.PI/5);g.line([[0,-21],[0,-29]],'#ffcb63',4);}
      g.oval(0,0,15,15,'#ffc35a');
    }
    c.restore();
  }
  function blanket(){
    g.rect(0,0,800,390,'#eccd97');
    for(var i=0;i<38;i++)g.line([[22+i*20,7],[30+i*20,29]],'#c79373',3);
    g.rect(25,18,750,353,cloth);
    g.rect(42,32,716,326,'#d28573');g.rect(48,38,704,314,cloth);
    g.rect(153,106,494,173,'#a44664');
    for(var n=0;n<24;n++)g.oval(165+n*20,116,2,2,cream);
    g.label('🧸',400,196,62);
    row.forEach(function(id,k){stamp(id,400+(k-(row.length-1)/2)*60,239,.65);});
  }
  function tile(i){
    var id=row[i%row.length];
    return (mode==='find' || mode==='fix') && i===mistake?(id+1)%names.length:id;
  }
  function draw(limit){
    blanket();
    border.forEach(function(p,i){
      g.oval(p[0],p[1],32,32,'#65324c');
      if(i<limit)stamp(tile(i),p[0],p[1],.85);
      else g.oval(p[0],p[1],4,4,cream);
    });
  }
  function copy(){
    mode='copy';
    g.scene('Watch Teddy stamp.');
    g.animate(function(t){draw(Math.ceil(t*12));},function(){
      // The first repeat stays intact as a reference for repairs.
      mistake=row.length+Math.floor(Math.random()*(12-row.length));
      mode='find';render();
    });
  }
  function finishRow(){
    mode='done';g.scene('Teddy knows your pattern.');
    g.animate(function(t){draw(row.length+Math.floor((12-row.length)*t));},function(){
      g.speak('end',function(){
        g.scene('Your blanket is ready!');draw(12);
        g.action('New blanket',restart);
      });
    });
  }
  function render(){
    var cues={stamp:'Make a little row.',find:'Spot Teddy’s mix-up.',fix:'Which stamp fits?',done:'Your blanket is ready!'};
    g.scene(cues[mode]);
    draw(mode==='stamp'?row.length:12);
    if(mode==='stamp' || mode==='fix'){
      names.forEach(function(name,id){
        g.action(symbols[id]+' '+name,function(){
          if(mode==='fix'){
            if(id!==row[mistake%row.length]){document.getElementById('cue').textContent='Look at your little row.';return;}
            mode='done';render();g.speak('fix',render);
          } else {
            if(row.length<4)row.push(id);
            render();
          }
        }).disabled=mode==='stamp' && row.length===4;
      });
    }
    if(mode==='stamp'){
      if(row.length)g.action('Undo',function(){row.pop();render();});
      if(row.length>=2){
        g.action('Check Teddy’s copy',copy);
        g.action('Finish my border',finishRow);
      }
    }
    if(mode==='find')border.forEach(function(p,i){
      g.spot('Tile '+(i+1)+', '+names[tile(i)],p[0],p[1],function(){
        if(i===mistake){mode='fix';render();}
        else document.getElementById('cue').textContent='That tile fits. Try another.';
      });
    });
    if(mode==='fix')g.oval(border[mistake][0],border[mistake][1]+36,13,3,cream);
    if(mode==='done'){
      g.action('New blanket',restart);
    }
  }
  function restart(){row=[];mode='stamp';render();}
  render();
}());
