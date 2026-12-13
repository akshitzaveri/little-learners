(function () {
  'use strict';
  var g=fieldGame(), mode='picnic', trailStep=0, order=[], cards=[], memories=[], words='';
  var captions=['The plate was empty.','Red marks made a trail.','Rabbit shared the berry.'];
  function berry(x,y,r){
    g.oval(x,y,r,r*1.13,'#c84845');g.oval(x-3,y-r,8,3,'#427749',-.4);
    [[-.3,0],[.35,-.28],[.18,.5]].forEach(function(p){g.oval(x+p[0]*r,y+p[1]*r,1.4,2,'#ffdc8b');});
  }
  function scene(frame,lift){
    g.sky();
    g.oval(730,286,212,61,'#6da578');g.rect(0,299,800,91,'#a8c97c');
    g.rect(55,216,329,128,'#f7e2b8');
    for(var i=0;i<6;i++)g.rect(61+i*57,216,18,128,'#edbb99');
    for(var j=0;j<3;j++)g.rect(55,223+j*46,329,11,'rgba(187,89,65,.35)');
    g.label('🧸',130,231,92);g.oval(260,271,54,18,'#788e86');g.oval(260,267,52,16,'#fff6d8');
    g.label('🧺',208,234,44);
    if(frame>=1){
      for(var k=0;k<5;k++){
        var x=335+k*60,y=293-12*(k%2)-8*k;
        g.oval(x,y,10-k,4,'#b25153',k%2?.25:-.2);
        if(k%2===0 && k/2<trailStep)g.oval(x,y+11,5,2,'#efc15c');
      }
      berry(402,277,6);
    }
    lift=lift || 0;
    if(frame>=2 || lift){
      g.label('🐇',634,261,66);g.label('🐰',688,275,34);berry(661,270,12);
    }
    // Fold the cover back to reveal the rabbits underneath.
    var c=g.ctx;c.save();c.translate(582,268);c.rotate(-lift*1.3);
    c.beginPath();c.moveTo(-13,7);c.quadraticCurveTo(11,-77,76,-78);
    c.quadraticCurveTo(125,-73,144,8);c.closePath();c.fillStyle='#497f88';c.fill();
    for(var stripe=0;stripe<4;stripe++)g.line([[24+stripe*22,-43],[4+stripe*31,1]],'#88b5ad',4);
    c.restore();
  }
  function snap(n){
    var card=document.createElement('canvas');card.width=288;card.height=140;
    card.getContext('2d').drawImage(g.canvas,0,0,288,140);memories[n]=card;
  }
  function page(){
    g.rect(0,0,800,390,'#eed8ad');g.rect(20,20,760,348,'#fffae9');
    g.label(mode==='order'?'What happened?':'My berry story',400,72,35);
    (mode==='order'?cards:[0,1,2]).forEach(function(id,i){
      var x=47+i*240;
      g.ctx.drawImage(memories[id],x,114,226,111);
      g.label(['Plate','Trail','Rabbit'][id],x+113,260,24);
      if(mode==='order'){
        var place=order.indexOf(id);
        if(place>=0)g.label(['First','Next','Last'][place],x+113,306,22,'#37754d');
        else g.spot(['Plate','Trail','Rabbit'][id],x+113,169,function(){
          if(id!==order.length){document.getElementById('cue').textContent=['What did Teddy see first?','What led to Rabbit?','Who had the berry?'][order.length];return;}
          order.push(id);
          if(order.length===3){mode='tell';render();g.speak('end',render);}
          else render();
        });
      }
    });
  }
  function restart(){mode='picnic';trailStep=0;order=[];memories=[];words='';render();}
  function render(){
    var cues={picnic:'Find the last berry.',trail:'Follow the red marks.',blanket:'Peek under the blanket.',found:'Who has the berry?',order:['What came first?','What came next?','What came last?'][order.length],tell:'Tell Teddy the story.',book:'Your story for Teddy'};
    g.scene(cues[mode]);
    if(mode==='picnic'){
      scene(0);snap(0);
      g.spot('Basket',208,216,function(){document.getElementById('cue').textContent='The basket is empty.';});
      g.spot('Plate',260,266,function(){mode='trail';render();});
    } else if(mode==='trail'){
      scene(1);snap(1);
      g.spot('Red marks',335+trailStep*120,293-trailStep*16,function(){
        trailStep++;if(trailStep===3)mode='blanket';render();
      });
    } else if(mode==='blanket'){
      scene(1);g.spot('Blanket',652,227,function(){
        g.animate(function(t){scene(2,t);},function(){mode='found';render();g.speak('found',render);});
      });
    } else if(mode==='found'){
      scene(2,1);snap(2);g.spot('Rabbit',638,242,function(){mode='order';cards=[2,0,1];render();});
    } else {
      page();
      if(mode==='tell'){
        var input=document.createElement('input');input.type='text';input.placeholder='Rabbit had a berry.';input.maxLength=80;
        input.setAttribute('aria-label','My story');g.desk.appendChild(input);
        g.action('My story',function(){words=input.value.trim();mode='book';render();});
      }
      if(mode==='book'){
        var line=document.createElement('p');line.textContent=words || captions.join(' ');g.desk.appendChild(line);
        g.action('Hide the berry',restart);
      }
    }
  }
  render();
}());
