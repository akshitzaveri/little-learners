/* Small canvas scenes share the same coordinate system and native touch controls. */
window.fieldGame = function () {
  'use strict';
  var canvas = document.querySelector('canvas'), ctx = canvas.getContext('2d');
  var desk = document.getElementById('actions'), spots = document.getElementById('spots');
  var narrator = window.createGameNarrator(), sound = true, busy = false;
  var data = window.GAME_TEXT.en;
  function oval(x,y,rx,ry,color,angle) {
    ctx.beginPath(); ctx.ellipse(x,y,rx,ry,angle || 0,0,Math.PI*2); ctx.fillStyle=color; ctx.fill();
  }
  function rect(x,y,w,h,color) { ctx.fillStyle=color; ctx.fillRect(x,y,w,h); }
  function line(points,color,width) {
    ctx.beginPath(); ctx.lineCap='round'; ctx.lineJoin='round';
    points.forEach(function(p,i){ if(i) ctx.lineTo(p[0],p[1]); else ctx.moveTo(p[0],p[1]); });
    ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
  }
  function label(content,x,y,size,color) {
    ctx.font='bold '+size+'px Trebuchet MS, sans-serif'; ctx.textAlign='center';
    ctx.fillStyle=color || '#243f33'; ctx.fillText(content,x,y);
  }
  function sky() {
    var sky=ctx.createLinearGradient(0,0,0,320);
    sky.addColorStop(0,'#9fd9df');sky.addColorStop(1,'#fff0bd');rect(0,0,800,390,sky);
    oval(104,275,280,84,'#98c6a0'); oval(674,270,310,100,'#7db598');rect(0,270,800,120,'#a6cd81');
    [[114,61],[466,45],[691,75]].forEach(function(p){oval(p[0],p[1],43,9,'#fff6de');oval(p[0]-10,p[1]-7,20,12,'#fff6de');});
  }
  function scene(prompt) {
    ctx.clearRect(0,0,800,390); spots.innerHTML=''; desk.innerHTML='';
    document.getElementById('cue').textContent=prompt;
  }
  function button(parent,name,fn) {
    var b=document.createElement('button'); b.type='button'; b.textContent=name;
    b.onclick=function(){if(!busy) fn();}; parent.appendChild(b);return b;
  }
  function spot(name,x,y,fn) {
    var b=button(spots,'',fn);b.className='spot';b.setAttribute('aria-label',name);
    b.style.left=x/8+'%';b.style.top=y/3.9+'%';return b;
  }
  function speak(key,done) {
    var words=data.narration[key] || data.ui.finaleTitle+' '+data.ui.finaleText;
    busy=true;desk.setAttribute('aria-busy','true');document.getElementById('cue').textContent=words;
    if(sound)narrator.speak(words,{important:true});
    narrator.whenQuiet(function(){busy=false;desk.removeAttribute('aria-busy');if(done)done();});
  }
  function animate(draw, done) {
    var start=performance.now();
    var duration=window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600;
    busy=true;
    desk.setAttribute('aria-busy','true');
    function frame(now) {
      var t=duration ? Math.min(1,(now-start)/duration) : 1;
      draw(t);
      if(t<1)requestAnimationFrame(frame);
      else {busy=false;desk.removeAttribute('aria-busy');done();}
    }
    requestAnimationFrame(frame);
  }
  // Resume during a user gesture, including when a discovery follows an animation.
  function wake() { if(sound)narrator.wake(); }
  document.addEventListener('touchend',wake,true);
  document.addEventListener('click',wake,true);
  document.getElementById('sound').onclick=function(){
    sound=!sound;if(!sound)narrator.stop();this.textContent=sound?'Sound on':'Sound off';this.setAttribute('aria-pressed',String(sound));
  };
  return {ctx:ctx,canvas:canvas,spots:spots,desk:desk,scene:scene,sky:sky,oval:oval,rect:rect,line:line,label:label,
    spot:spot,action:function(n,f){return button(desk,n,f);},speak:speak,animate:animate,busy:function(){return busy;}};
};
