(function () {
  'use strict';
  var g=fieldGame(), c=g.ctx, cast=[], scenes=[], current=0, chosen=0, mode='cast';
  var puppets=['Bear','Rabbit','Cat','Frog'], faces=['🧸','🐰','🐱','🐸'];
  var key='little-learners-puppet-show-v1', saved=null, drag=null, clock=0, ticket=0;
  function validPoint(p){return Array.isArray(p) && p.length===2 && p.every(function(n){return typeof n==='number' && isFinite(n);});}
  try{
    var old=JSON.parse(localStorage.getItem(key));
    if(old && Array.isArray(old.cast) && old.cast.length===2 && old.cast[0]!==old.cast[1] &&
      old.cast.every(function(id){return puppets[id]!==undefined;}) && Array.isArray(old.scenes) && old.scenes.length===3 &&
      old.scenes.every(function(s){return typeof s.words==='string' && Array.isArray(s.paths) && s.paths.length===2 &&
        s.paths.every(function(path){return Array.isArray(path) && path.length && path.every(validPoint);});}))saved=old;
  }catch(e){/* Playback also works when private browsing does not allow storage. */}
  function save(){
    saved=JSON.parse(JSON.stringify({cast:cast,scenes:scenes}));
    try{localStorage.setItem(key,JSON.stringify(saved));}catch(e){/* Keep this performance in memory. */}
  }
  function newScene(points){return {words:'',paths:points.map(function(p){return [p.slice()];})};}
  function endPoints(){return scenes[current].paths.map(function(path){return path[path.length-1];});}
  function stage(){
    var sky=c.createLinearGradient(0,0,0,330);sky.addColorStop(0,'#40496d');sky.addColorStop(1,'#c19cac');
    g.rect(0,0,800,390,'#382d41');g.rect(34,26,732,276,sky);
    g.oval(625,85,28,28,'#ffe2a8');
    for(var i=0;i<20;i++)g.oval(90+i*32,60+(i*43)%78,2,2,'#f7dfab');
    g.oval(240,306,237,90,'#53786e');g.oval(671,305,299,79,'#688a79');
    g.rect(0,287,800,35,'#b67a50');g.rect(0,320,800,70,'#643f48');
    for(var k=0;k<12;k++)g.oval(33+67*k,351,6,6,'#eac286');
    for(var side=0;side<2;side++){
      c.save();c.translate(side?800:0,0);c.scale(side?-1:1,1);
      c.beginPath();c.moveTo(0,0);c.lineTo(134,0);c.quadraticCurveTo(123,106,54,172);
      c.lineTo(81,294);c.lineTo(0,294);c.closePath();c.fillStyle='#992f52';c.fill();
      g.line([[11,19],[25,87],[40,157]],'#c1566a',7);g.line([[14,174],[54,161]],'#eac286',6);c.restore();
    }
    for(var j=0;j<9;j++)g.oval(50+89*j,4,58,26,'#ad3e59');
  }
  function puppet(id,p,selected){
    var x=p[0],y=p[1];
    g.line([[x,18],[x,y-29]],'#dbcbb7',2);
    g.oval(x,y+35,32,7,'rgba(43,39,51,.17)');g.label(faces[id],x,y+25,66);
    if(selected)g.oval(x,y+39,11,3,'#f4c977');
  }
  function draw(points){
    stage();points.forEach(function(p,i){puppet(cast[i],p,mode==='edit' && chosen===i);});
  }
  function button(name,fn){return g.action(name,fn);}
  function begin(){
    current=chosen=0;scenes=[newScene([[250,222],[550,222]])];mode='edit';edit();
  }
  function casting(){
    mode='cast';g.scene(cast.length===2?'Put on a show.':'Pick two puppets.');stage();
    puppets.forEach(function(name,id){
      var x=165+id*153;puppet(id,[x,200],cast.indexOf(id)>=0);g.label(name,x,275,22,'#fff2c9');
      g.spot(name,x,196,function(){
        var n=cast.indexOf(id);
        if(n>=0)cast.splice(n,1);else if(cast.length<2)cast.push(id);
        casting();
      }).setAttribute('aria-pressed',String(cast.indexOf(id)>=0));
    });
    if(cast.length===2)button('Make my show',begin);
    if(saved)button('Watch my last show',function(){cast=saved.cast.slice();scenes=JSON.parse(JSON.stringify(saved.scenes));play();});
  }
  function addPoint(point){
    var path=scenes[current].paths[chosen],last=path[path.length-1];
    if(Math.abs(point[0]-last[0])+Math.abs(point[1]-last[1])<6)return;
    path.push(point);
    if(path.length>64){
      // Keep both ends and thin older samples so long drags fit on the iPad.
      for(var i=path.length-3;i>=2;i-=2)path.splice(i,1);
    }
    draw(endPoints());
  }
  function position(e){
    var r=g.canvas.getBoundingClientRect();
    return [Math.max(95,Math.min(705,(e.clientX-r.left)*800/r.width)),
      Math.max(90,Math.min(255,(e.clientY-r.top)*390/r.height))];
  }
  function down(e){
    if(mode!=='edit')return;
    var touch=e.touches?e.touches[0]:e;
    var p=position(touch),ends=endPoints();
    var dist=ends.map(function(q){return Math.pow(q[0]-p[0],2)+Math.pow(q[1]-p[1],2);});
    if(Math.min.apply(null,dist)<55*55)chosen=dist[0]<=dist[1]?0:1;
    drag=touch.identifier===undefined?'mouse':touch.identifier;
    e.preventDefault();addPoint(p);selectButtons();draw(endPoints());
  }
  function move(e){
    if(drag===null)return;
    var touch=e.touches?Array.prototype.find.call(e.touches,function(t){return t.identifier===drag;}):e;
    if(touch){e.preventDefault();addPoint(position(touch));}
  }
  g.spots.addEventListener('touchstart',down,{passive:false});g.spots.addEventListener('mousedown',down);
  window.addEventListener('touchmove',move,{passive:false});window.addEventListener('mousemove',move);
  ['mouseup','touchend','touchcancel','blur'].forEach(function(ev){window.addEventListener(ev,function(){drag=null;});});
  function selectButtons(){
    Array.prototype.forEach.call(g.desk.querySelectorAll('[data-puppet]'),function(b){b.setAttribute('aria-pressed',String(Number(b.dataset.puppet)===chosen));});
  }
  function edit(){
    mode='edit';g.scene(['First, move your puppets.','What happens next?','How does it end?'][current]);draw(endPoints());
    cast.forEach(function(id,i){
      var b=button(faces[id]+' '+puppets[id],function(){chosen=i;selectButtons();draw(endPoints());});b.dataset.puppet=i;
    });selectButtons();
    ['Left','Middle','Right'].forEach(function(name,i){button(name,function(){addPoint([180+220*i,220]);});});
    var input=document.createElement('input');input.type='text';input.maxLength=70;input.placeholder=['We met.','Then we…','At last…'][current];
    input.value=scenes[current].words;input.setAttribute('aria-label','Scene '+(current+1)+' words');
    input.oninput=function(){scenes[current].words=input.value;};g.desk.appendChild(input);
    if(current)button('Go back',function(){current--;edit();});
    button(current===2?'Play my show':'Next scene',function(){
      if(current===2){save();play();return;}
      if(!scenes[current+1])scenes.push(newScene(endPoints()));
      current++;edit();
    });
  }
  function stop(){ticket++;cancelAnimationFrame(clock);}
  function play(){
    stop();mode='play';current=0;perform();
  }
  function perform(){
    var s=scenes[current],token=++ticket,started=performance.now();
    g.scene(s.words || ['First…','Then…','The end.'][current]);draw(s.paths.map(function(p){return p[0];}));
    button('Edit scene',function(){stop();edit();});
    button(current===2?'Curtain call':'Next scene',finish);
    function finish(){
      if(token!==ticket)return;stop();
      if(current<2){current++;perform();}else bow();
    }
    function frame(){
      if(token!==ticket)return;
      var elapsed=performance.now()-started,t=Math.min(1,elapsed/1800);
      draw(s.paths.map(function(path){
        var n=t*(path.length-1),a=path[Math.floor(n)],b=path[Math.ceil(n)],f=n%1;
        return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
      }));
      if(elapsed>=Math.max(3800,s.words.length*160))finish();else clock=requestAnimationFrame(frame);
    }
    clock=requestAnimationFrame(frame);
  }
  function bow(){
    mode='bow';g.scene('Take a bow!');draw(endPoints());
    g.speak('end',function(){
      button('Watch again',play);button('Change my show',function(){current=0;edit();});
      button('New show',function(){cast=[];casting();});
    });
  }
  casting();
}());
