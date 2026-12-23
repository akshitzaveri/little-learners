// Plays every game the way an impatient 6-year-old would and checks the narration.
// Run:  cd tests && npm install && node audio.cjs      (ONLY=seesaw|sun|teddy|shadow|house, V=1 for the full log)
const {run,report}=require('./harness.cjs');
const waitFor=async(p,fn,arg,ms=40000)=>p.waitForFunction(fn,{timeout:ms,polling:100},arg);
(async()=>{
 let failed=false;const only=process.env.ONLY;

 // ---------------- Sun, Moon & Earth ----------------
 if(!only||only==='sun'){
 const r=await run('sun-moon-earth',async(p,{sleep,mark})=>{
  await p.evaluate(()=>{window.coords={};THREE.Mesh.prototype.onBeforeRender=function(r,s,c){if(c.layers.mask!==7||!this.userData.label)return;const v=this.getWorldPosition(new THREE.Vector3()).project(c);coords[this.userData.label]=[(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2]}});
  const G=()=>p.evaluate(()=>window.__game.state());
  const tapBody=async n=>{const pt=await p.evaluate(n=>coords[n],n);await p.touchscreen.tap(Math.round(pt[0]),Math.round(pt[1]));};
  const until=async fn=>{for(let i=0;i<400;i++){if(await fn())return;await sleep(100);}throw new Error('timeout');};
  await p.tap('#startEn');await sleep(1200);
  await mark('explore: two quick touches');await tapBody('sun');await sleep(300);await tapBody('earth');
  await until(async()=>(await G()).mode==='learn');
  const bodies=['sun','earth','moon'];
  for(let stage=0;stage<5;stage++){
    await mark('stage '+stage);
    const n=await p.evaluate(s=>GAME_TEXT.en.stages[s].steps.length,stage);
    for(let i=0;i<n;i++){
      await until(async()=>(await G()).ghosts>0);
      if(stage===0)await tapBody(bodies[i]);else await p.evaluate(()=>window.__game.hit());
      await sleep(900);await tapBody(bodies[(i+stage)%3]);      // extra touch while the voice explains
    }
    await until(async()=>(await G()).next);await p.tap('#nextBtn');
  }
 });
 const t=JSON.parse((s=>s.slice(s.indexOf("=")+1).trim().replace(/;$/,""))(require("fs").readFileSync(require("path").join(__dirname,"..","sun-moon-earth","text.js"),"utf8"))).en;
 const must=[];t.stages.forEach(s=>{s.steps.forEach(x=>must.push(x));must.push(t.ui.great+' '+s.done)});must.push(t.ui.finaleTitle+' '+t.ui.finaleText);
 failed|=report('Sun, Moon & Earth',r,{must,isInstruction:x=>/^\w+$/.test(x)});
 }
 // ---------------- Teddy Bear Picnic ----------------
 if(!only||only==='teddy'){
 const r=await run('teddy-bear-picnic',async(p,{sleep,mark})=>{
  await p.tap('#startEn');await sleep(800);
  const bear=async i=>{await p.tap(`[data-plate="${i}"]`);};
  await mark('7 quick taps on Pip');for(let i=0;i<7;i++){await bear(0);await sleep(250);}
  await sleep(1200);await mark('move to Poppy x2, fast');await bear(1);await sleep(700);await bear(1);await sleep(500);
  await waitFor(p,()=>!document.getElementById('next').hidden);await mark('Next immediately');await p.tap('#next');
  await sleep(600);await mark('deal 8 unevenly, fast');for(const i of [0,0,0,1,1,1,2,3]){await bear(i);await sleep(250);}
  await sleep(900);await mark('fix');for(const i of [0,2,1,3]){await bear(i);await sleep(900);}
 });
 const T=require('fs').readFileSync(require('path').join(__dirname,'..','teddy-bear-picnic/text.js'),'utf8');const t=JSON.parse(T.slice(T.indexOf('=')+1).trim().replace(/;$/,'')).en;
 failed|=report('Teddy Bear Picnic',r,{must:[t.narration.ready,t.ui.finaleTitle+' '+t.ui.finaleText],
   instructions:[t.stages[0].title+' '+t.stages[0].text,t.stages[1].title+' '+t.stages[1].text]});
 }
 if(!only||only==='seesaw'){
   const r=await run('teddy-seesaw',async(p)=>{
     await p.tap('#startEn');
     for(const moves of [[2,2,3],[3,3],[2,3]]){
       for(const i of moves) await p.tap('[data-seat="'+i+'"]');
       await p.tap('[data-seat="3"]');
       await p.waitForSelector('#next',{visible:true});await p.tap('#next');
     }
   });
   const data=require('fs').readFileSync(require('path').join(__dirname,'../teddy-seesaw/text.js'),'utf8');
   const t=JSON.parse(data.slice(data.indexOf('=')+1).trim().replace(/;$/,'')).en;
   failed|=report('Teddy Seesaw',r,{must:[t.narration.pair,t.narration.three,t.ui.finaleTitle+' '+t.ui.finaleText],instructions:[t.narration.place,t.narration.lift]});
 }
 // ---------------- Shadow Detective ----------------
 if(!only||only==='shadow'){
 const r=await run('shadow-detective',async(p,{sleep,mark})=>{
  await p.tap('#startEn');await sleep(800);
  await mark('wrong guess then right guess');await p.tap('[data-choice="2"]');await sleep(700);await p.tap('[data-choice="0"]');
  await waitFor(p,()=>!document.getElementById('next').hidden);await sleep(300);await mark('Next immediately');await p.tap('#next');
  await sleep(600);await mark('three times, fast');for(const v of [0,50,100]){await p.tap(`[data-time="${v}"][type="button"]`);await sleep(700);}
  await waitFor(p,()=>!document.getElementById('next').hidden);await mark('Next immediately');await p.tap('#next');
  await sleep(600);await mark('match: wrong then right');await p.tap('[data-time="0"][type="button"]');await sleep(700);await p.tap('[data-time="100"][type="button"]');
  await waitFor(p,()=>!document.getElementById('next').hidden);await sleep(300);await mark('Next immediately (free play)');await p.tap('#next');
 });
 const T=require('fs').readFileSync(require('path').join(__dirname,'..','shadow-detective/text.js'),'utf8');const t=JSON.parse(T.slice(T.indexOf('=')+1).trim().replace(/;$/,'')).en;
 failed|=report('Shadow Detective',r,{must:[t.stages[0].steps[1],t.stages[2].steps[1]],heard:t.stages[1].steps,
   instructions:t.stages.map(s=>s.title+' '+s.text)});
 }
 // ---------------- Build a House ----------------
 if(!only||only==='house'){
 const r=await run('house-builder',async(p,{sleep,mark})=>{
  await p.tap('#startEn');await sleep(1500);
  for(let s=0;s<7;s++){
    await mark('stage '+s);
    await waitFor(p,()=>{if(document.getElementById('nextBtn').className.includes('show'))return true;if(window.__builder.ghosts.length)window.__builder.hit();return false;},null,60000);
    await sleep(500);await mark('tap middle of house while Great job plays');await p.touchscreen.tap(512,420);await sleep(300);
    await p.tap('#nextBtn');
  }
  await mark('paint + finish');await sleep(500);await p.tap('#finishBtn');await sleep(1500);await p.touchscreen.tap(512,420);
 });
 const T=require('fs').readFileSync(require('path').join(__dirname,'..','house-builder/text.js'),'utf8');const t=JSON.parse(T.slice(T.indexOf('=')+1).trim().replace(/;$/,'')).en;
 failed|=report('Build a House',r,{must:t.stages.filter(s=>s.done).map(s=>t.ui.great+' '+s.done).concat([t.ui.finaleTitle+' '+t.ui.finaleText]),
   instructions:t.stages.map(s=>s.title+(/[.!?]$/.test(s.title)?' ':'. ')+s.text)});
 }
 for(const game of ['pumpkin-patch','when-i-was-small','family-tree-detective']){
   if(only && only!==game && only!=='growth')continue;
   const r=await run(game,p=>require('./growth-games.cjs')(p,game));
   const raw=require('fs').readFileSync(require('path').join(__dirname,'..',game,'text.js'),'utf8');
   const t=JSON.parse(raw.slice(raw.indexOf('=')+1).trim().replace(/;$/,'')).en;
   failed|=report(game,r,{must:Object.values(t.narration).concat(t.ui.finaleTitle+' '+t.ui.finaleText)});
 }
 const picnic=require('./picnic-games.cjs');
 for(const game of picnic.games){
   if(only && only!==game && only!=='picnic-games')continue;
   const r=await run(game,p=>picnic.play(p,game));
   const raw=require('fs').readFileSync(require('path').join(__dirname,'..',game,'text.js'),'utf8');
   const t=JSON.parse(raw.slice(raw.indexOf('=')+1).trim().replace(/;$/,'')).en;
   failed|=report(game,r,{must:Object.values(t.narration).concat(t.ui.finaleTitle+' '+t.ui.finaleText)});
 }
 // ---------------- games built on shared/toy.js (ONLY=toy for all of them) ----------------
 const toy=require('./toy-games.cjs');
 for(const game of toy.games){
   if(only && only!==game && only!=='toy')continue;
   const r=await run(game,p=>toy.play(p,game));
   const raw=require('fs').readFileSync(require('path').join(__dirname,'..',game,'text.js'),'utf8');
   const t=JSON.parse(raw.slice(raw.indexOf('=')+1).trim().replace(/;$/,'')).en;
   // "optional" lines are only heard in free play, on mistakes, or as replaceable chatter
   const optional=t.optional||[];
   const must=Object.keys(t.narration).filter(k=>!optional.includes(k)).map(k=>t.narration[k]).concat(t.ui.finaleTitle+' '+t.ui.finaleText);
   failed|=report(game,r,{must,isInstruction:x=>/^\w+$/.test(x)});
 }
 process.exitCode=failed?1:0;
})().catch(e=>{console.error(e);process.exit(1)});
