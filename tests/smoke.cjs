// Smoke test: plays the games offline in English from the service worker cache.
// Run: cd tests && node smoke.cjs   (muted; see DESIGN.md)
const fs=require('fs'), path=require('path'), http=require('http'), assert=require('assert/strict');
const puppeteer=require('puppeteer-core');
const CHROME=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ROOT=path.join(__dirname,'..');
const server=http.createServer((req,res)=>{
 let file=new URL(req.url,'http://localhost').pathname.slice(1);
 if(file.endsWith('/')||!file) file+='index.html';
 fs.readFile(path.join(ROOT,file),(err,data)=>{res.writeHead(err?404:200,{'Content-Type':({'.js':'text/javascript','.html':'text/html','.mp3':'audio/mpeg','.png':'image/png','.css':'text/css'})[path.extname(file)]||'text/plain'});res.end(err?'':data);});
});
(async()=>{
 await new Promise(r=>server.listen(0,r));const url='http://localhost:'+server.address().port+'/';
 const browser=await puppeteer.launch({executablePath:CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
 try {
 const p=await browser.newPage(), errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))errs.push(r.url());});
 await p.setViewport({width:1024,height:768,hasTouch:true});
 await p.evaluateOnNewDocument(()=>{
   const context=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(t,...args){return t==='webgl2'?null:context.call(this,t,...args)};
   const raf=requestAnimationFrame.bind(window), origin=performance.now();
   window.requestAnimationFrame=cb=>raf(t=>cb(origin+(t-origin)*3));
   const decoded=new WeakSet();window.played=0;
   const decode=AudioContext.prototype.decodeAudioData;AudioContext.prototype.decodeAudioData=function(data,done,fail){return decode.call(this,data,buf=>{decoded.add(buf);done(buf)},fail);};
   const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){if(decoded.has(this.buffer))window.played++;return start.apply(this,a);};
 });
 await p.goto(url+'design-lab/'); await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await p.tap('[data-mode="A"]');await p.tap('.obj[data-id="rball"]');
 await p.waitForFunction(()=>window.__lab.state().stars===1);
 await p.setOfflineMode(true);await p.reload();assert.equal(await p.$$eval('[data-mode]',b=>b.length),3);
 async function playGrowthGames(){
   for(const name of ['pumpkin-patch','when-i-was-small','family-tree-detective']){
     await p.goto(url+name+'/');await require('./growth-games.cjs')(p,name);
     assert.ok(await p.evaluate(()=>played>0),'Offline voice in '+name);
   }
 }
 async function playPicnicGames(){
   const picnic=require('./picnic-games.cjs');
   for(const game of picnic.games){await p.goto(url+game+'/');await picnic.play(p,game,true);}
 }
 async function playToyGames(){
   const toy=require('./toy-games.cjs');
   for(const game of toy.games){
     await p.goto(url+game+'/');await toy.play(p,game);
     assert.ok(await p.evaluate(()=>played>0),'Offline voice in '+game);
   }
 }
 if(process.env.ONLY==='toy'){
   await playToyGames();assert.deepEqual(errs,[]);console.log('Toolkit games completed offline.');return;
 }
 if(process.env.ONLY==='picnic-games'){
   await playPicnicGames();assert.deepEqual(errs,[]);console.log('Four new games passed offline.');return;
 }
 if(process.env.ONLY==='growth'){
   await playGrowthGames();assert.deepEqual(errs,[]);console.log('Three growth games completed offline.');return;
 }
 for(const lang of ['en']){
   await p.goto(url+'sun-moon-earth/');
   await p.evaluate(()=>{window.coords={};THREE.Mesh.prototype.onBeforeRender=function(r,s,c){
     if(c.layers.mask!==7 || !this.userData.label)return;
     const v=this.getWorldPosition(new THREE.Vector3()).project(c);
     coords[this.userData.label]=[(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
   };});
   const tapBody=async name=>{const pt=await p.evaluate(n=>coords[n],name);await p.touchscreen.tap(...pt.map(Math.round));};
   const waitClue=word=>p.waitForFunction(w=>document.querySelector('#clue').textContent===w,{},word);
   await p.tap(lang==='en'?'#startEn':'#startGu');await waitClue('Touch and play.');
   assert.equal(await p.evaluate(()=>played),0);
   await p.waitForFunction(()=>!!coords.sun&&!!coords.earth);await new Promise(r=>setTimeout(r,700));
   if(lang==='en'){
     // The first tap can land before the scene settles: tap again until the label voice plays.
     for(let i=0;i<6&&!(await p.evaluate(()=>played>0));i++){await tapBody('earth');await p.waitForFunction(()=>played>0,{timeout:1500}).catch(()=>{});}
     await p.waitForFunction(()=>played>0,{timeout:3000});await tapBody('sun');}
   else await p.tap('#nextBtn');
   await waitClue('Find the Sun.');console.log(lang,'start');
   await tapBody('earth'); await tapBody('earth');
   await p.waitForFunction(()=>document.querySelector('#speakBtn').classList.contains('ready'));
   await tapBody('earth');await p.waitForFunction(()=>!document.querySelector('#guideHand').hidden);
   await p.tap('#speakBtn');await p.waitForSelector('#clue .reading');await tapBody('sun');await waitClue('Find the Earth.');
   await tapBody('earth');await waitClue('Find the Moon.');await tapBody('moon');
   await p.waitForSelector('#nextBtn.show',{visible:true,timeout:30000});await p.tap('#nextBtn');await waitClue('Spin the Earth.');
   await new Promise(r=>setTimeout(r,700));
   const [x,y]=await p.evaluate(()=>coords.earth);
   const c=await p.createCDPSession();
   await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+55,y}]});
   await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await p.waitForFunction(()=>document.querySelector('#cardText').textContent===window.GAME_TEXT[document.documentElement.lang].stages[1].steps[0]);
   for(const [stage,n] of [[1,3],[2,4],[3,4],[4,8]]){
     console.log(lang,stage);for(let j=0;j<n;j++){
       await p.waitForFunction(()=>window.__game.ghosts.length>0);
       await p.evaluate(()=>window.__game.hit());
     }
     await p.waitForSelector('#nextBtn.show',{visible:true,timeout:30000});
     if(stage===3)assert.match(await p.$eval('#counter',e=>e.textContent),/27$/);
     await p.tap('#nextBtn');
   }
   await p.waitForFunction(()=>document.querySelector('#cardTitle').textContent===window.GAME_TEXT[document.documentElement.lang].ui.finaleTitle);
   console.log(lang,'passed exploration, real taps/swipe, help, five lessons and offline voices');
 }
 const tapWhenShown=async sel=>{await p.waitForSelector(sel,{visible:true,timeout:30000});await p.tap(sel);};
 const game=async name=>{
   await p.goto(url+name+'/');assert.equal(await p.$('#startGu, #language'),null);
   await p.tap('#startEn');assert.equal(await p.evaluate(()=>document.documentElement.lang),'en');
 };
 await p.goto(url);assert.equal(await p.$$eval('.game', es=>es.length),17);
 assert.equal(await p.evaluate(()=>/[\u0a80-\u0aff]/.test(document.body.textContent)),false);
 await game('teddy-seesaw');
 const seat=i=>p.tap('[data-seat="'+i+'"]');
 for(const moves of [[3],[3,3],[2,3]]){
   for(const i of moves)await seat(i);
   assert.equal(await p.$eval('#beam',e=>e.style.transform),'rotate(0deg)');
   await tapWhenShown('#next');
 }
 await seat(0);await seat(3);
 assert.equal(await p.$eval('#prompt',e=>e.textContent),'They balance!');
 await p.tap('#lift');await seat(0);
 assert.equal(await p.$eval('#pool',e=>e.textContent),'5 to sit');
 await tapWhenShown('#again');
 await game('teddy-bear-picnic');
 const give=i=>p.tap('[data-plate="'+i+'"]');
 for(let j=0;j<7;j++)await give(0);
 await give(1); await give(1); await tapWhenShown('#next');
 for(let j=0;j<8;j++)await give(j%4);
 assert.equal(await p.$eval('#activityTitle',e=>e.textContent),'Two each!');
 await p.waitForFunction(()=>played>0);
 await game('shadow-detective');
 await p.tap('[data-choice="0"]');await tapWhenShown('#next');
 await p.tap('[data-time="50"][type="button"]');await p.tap('[data-time="100"][type="button"]');await tapWhenShown('#next');
 await p.tap('[data-time="100"][type="button"]');await tapWhenShown('#next');await tapWhenShown('#replay');await p.waitForFunction(()=>played>0);
 await game('house-builder');
 for(let stage=0;stage<7;stage++){
   await p.waitForFunction(()=>{
     if(document.getElementById('nextBtn').className.includes('show'))return true;
     if(window.__builder.ghosts.length)window.__builder.hit();
     return false;
   },{polling:80,timeout:30000});
   await p.tap('#nextBtn');
 }
 await tapWhenShown('#finishBtn');
 assert.equal(await p.$eval('#cardTitle',e=>e.textContent),'You built a house!');
 await playGrowthGames();
 await playPicnicGames();
 await playToyGames();
 console.log('All seventeen games completed offline in English.');
 assert.deepEqual(errs,[]);
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
