(function(){
  'use strict';
  var g=fieldGame(), phase=0, walked=[0,0], active=-1, print=0, generations=0;
  var branches=[[[174,82],[240,145],[322,187],[400,251]],[[625,82],[557,145],[483,187],[400,251]]];
  var prints=[[167,289],[300,232],[420,253],[542,171],[649,181]];
  function woods(){
    g.sky();
    for(var i=0;i<9;i++){g.rect(i*108-10,90,17,192,'#8ba984');g.oval(i*108,75,70,62,'#9bc8a6');}
    g.rect(0,277,800,113,'#c7d197');
  }
  function drawTree(){
    woods();g.line([[400,353],[400,251]],'#947356',19);
    branches.forEach(function(b,k){
      g.line(b,'#947356',14);
      if(walked[k]>1)g.line(b.slice(0,walked[k]),k?'#d87740':'#287e78',8);
      b.forEach(function(p,i){g.oval(p[0],p[1],8,8,i<walked[k]?'#fbca54':'#ead3a4');});
    });
    g.label('🧒',174,80,54);g.oval(626,56,25,24,'#493e35');
    [-1,1].forEach(function(side){g.oval(626+side*25,59,9,10,'#92705d');g.oval(626+side*8,56,11,9,'#b89477');g.oval(626+side*8,54,2,2,'#352f28');});
    g.oval(626,68,13,8,'#b89477');
    g.label('Human',111,123,23);g.label('Chimp',690,123,23);
    if(walked[0]===4 && walked[1]===4)g.label('One shared ancestor',400,318,26);
    else g.label('Long ago',400,378,23);
  }
  function family(){
    woods();
    var spacing=160;
    for(var col=0;col<=generations;col++){
      var x=145+col*spacing;
      if(col)g.line([[x-spacing+36,193],[x-36,193]],'#8e754f',7);
      for(var j=0;j<3;j++){
        var y=145+j*45;
        g.oval(x+(j%2)*9,y,19+col+j,22,'#ae7955');g.oval(x-5,y-12,18,10,['#4d3932','#664936','#533b2c'][(j+col)%3]);
        g.oval(x+7,y,2,2,'#473329');
      }
      g.label(col===0?'Parents':'Children',x,300,21);
    }
  }
  function trail(){
    woods();
    g.line([[38,335],[180,278],[310,225],[427,246],[561,164],[759,151]],'#dbb890',84);
    prints.forEach(function(p,i){
      var d=i%2?1:-1, color=i<print?'#795845':'#a47d5c';
      g.oval(p[0],p[1],12,22,color,d*.3);
      for(var j=0;j<5;j++)g.oval(p[0]-12+j*6,p[1]-20-Math.sin(j)*3,3,4,color);
    });
    if(print){
      var p=prints[print-1],x=p[0],y=p[1]-8,d=print%2?1:-1;
      g.line([[x,y-50],[x+d*12,y-30],[x+d*17,y]],'#565044',7);
      g.line([[x,y-50],[x-d*13,y-26],[x-d*24,y-15]],'#796b57',7);
      g.line([[x,y-80],[x,y-50]],'#75614a',15);
      g.line([[x,y-75],[x-d*11,y-60],[x-d*21,y-69]],'#75614a',6);g.oval(x+3,y-95,13,15,'#705641');
    }
  }
  function render(){
    var cue=['Trace both branches back.','Meet the next family.','Find the first footprint.','You walked the trail!'][phase];g.scene(cue);
    if(phase===0){
      drawTree();
      branches.forEach(function(b,k){
        if(walked[k]>=4)return;
        var n=walked[k],p=b[n];
        g.spot((k?'Chimp':'Human')+' '+(n+1),p[0],p[1],function(){follow(k);});
      });
    }else if(phase===1){
      family();g.action(generations<3?'Meet their children':'Find old footprints',function(){
        if(generations<3){generations++;render();if(generations===3)g.speak('change',render);}
        else{phase++;render();}
      });
    }else if(phase===2){
      trail();var pt=prints[print];if(print)document.getElementById('cue').textContent='Take the next step.';
      g.spot('Footprint '+(print+1),pt[0],pt[1],function(){
        print++;if(print===5){phase++;render();g.speak('feet',render);}else render();
      });
    }else{
      trail();g.action('Back to the tree',function(){
        phase=0;render();drawTree();g.speak('end',function(){walked=[0,0];active=-1;generations=print=0;render();});
      });
    }
  }
  function follow(k){
    if(g.busy() || phase!==0 || walked[k]>=4)return;
    active=k;walked[k]++;render();
    if(walked[0]===4 && walked[1]===4)g.speak('join',function(){phase++;render();});
  }
  // A child can trace a branch in one stroke or tap its knots one by one.
  function touch(e){
    if(phase!==0 || g.busy())return;
    var r=g.canvas.getBoundingClientRect(),t=e.touches[0],x=(t.clientX-r.left)*800/r.width,y=(t.clientY-r.top)*390/r.height;
    var choices=e.type==='touchstart'?[0,1]:[active];
    for(var i=0;i<choices.length;i++){
      var k=choices[i];if(k<0)continue;var p=branches[k][walked[k]];
      if(p && Math.abs(p[0]-x)<38 && Math.abs(p[1]-y)<36){e.preventDefault();follow(k);break;}
    }
  }
  g.spots.addEventListener('touchstart',function(e){
    if(phase!==0 || g.busy())return;
    // Touch events stay attached to the first knot even after the next knot appears.
    var first=e.target;
    function finish(){
      active=-1;
      first.removeEventListener('touchmove',touch);
      first.removeEventListener('touchend',finish);
      first.removeEventListener('touchcancel',finish);
    }
    first.addEventListener('touchmove',touch,{passive:false});
    first.addEventListener('touchend',finish);
    first.addEventListener('touchcancel',finish);
    touch(e);
  },{passive:false});
  render();
}());
