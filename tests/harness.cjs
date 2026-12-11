// Audio test harness (see DESIGN.md, "Audio test criteria").
// Shared harness: serves the site, records every voice clip that starts / is cut short / falls back to robot speech.
const fs=require('fs'), path=require('path'), http=require('http');
const puppeteer=require('puppeteer-core');
const CHROME=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ROOT=path.join(__dirname,'..');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function run(game, drive){
 const server=http.createServer((req,res)=>{let f=new URL(req.url,'http://x').pathname.slice(1);if(!f||f.endsWith('/'))f+='index.html';
  fs.readFile(path.join(ROOT,f),(e,d)=>{res.writeHead(e?404:200,{'Content-Type':({'.js':'text/javascript','.html':'text/html','.css':'text/css','.mp3':'audio/mpeg'})[path.extname(f)]||'text/plain'});res.end(e?'':d);});});
 await new Promise(r=>server.listen(0,r));
 const b=await puppeteer.launch({executablePath:CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
 try{
 const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))errs.push(r.status()+' '+r.url())});
 await p.setViewport({width:1024,height:768,hasTouch:true});
 await p.evaluateOnNewDocument(()=>{
  window.alog=[];const T0=performance.now();const t=()=>Math.round(performance.now()-T0);
  const xo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){const x=this;x.addEventListener('load',()=>{if(x.response)x.response.__u=u});return xo.apply(this,arguments)};
  const AC=window.AudioContext;const dec=AC.prototype.decodeAudioData;
  AC.prototype.decodeAudioData=function(d,ok,fail){const u=d.__u;const tag=buf=>{buf.__key=String(u||'').replace(/^.*voice\//,'').replace('.mp3','');return buf};
    const r=dec.call(this,d,ok?buf=>ok(tag(buf)):undefined,fail);return r&&r.then?r.then(tag):r};
  window.__ctxs=[];window.AudioContext=window.webkitAudioContext=function(){const c=new AC();__ctxs.push(c);return c};window.AudioContext.prototype=AC.prototype;
  const st=AudioBufferSourceNode.prototype.start, sp=AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.start=function(){if(this.buffer&&this.buffer.__key){this.__t=t();this.__d=this.buffer.duration*1000;alog.push({t:t(),ev:'start',key:this.buffer.__key});}return st.apply(this,arguments)};
  AudioBufferSourceNode.prototype.stop=function(){if(this.__d&&t()-this.__t<this.__d-50)alog.push({t:t(),ev:'cut',key:this.buffer.__key,after:t()-this.__t,of:Math.round(this.__d)});return sp.apply(this,arguments)};
  if(window.speechSynthesis){const s=speechSynthesis.speak.bind(speechSynthesis);speechSynthesis.speak=u=>{alog.push({t:t(),ev:'robot',text:u.text});return s(u)}}
 });
 await p.goto('http://localhost:'+server.address().port+'/'+game+'/');
 const mark=m=>p.evaluate(m=>alog.push({t:Math.round(performance.now()),ev:'--',text:m}),m);
 await drive(p,{sleep,mark});
 await sleep(4500);
 const lines=await p.evaluate(()=>{const objs=[window.GAME_TEXT,window.PICNIC_TEXT,window.SHADOW_TEXT].filter(Boolean);const out=[];
   (function walk(o){if(typeof o==='string')out.push(o);else if(o&&typeof o==='object')Object.keys(o).forEach(k=>walk(o[k]))})(objs);
   const words=[];out.forEach(s=>s.split(' ').forEach(w=>words.push(w.replace(/[.!?]$/,''))));
   const lk=s=>{const c=s.replace(/[\uD800-\uDFFF←-⯿️‍]/g,'').replace(/\s+/g,' ').trim();let h=5381;for(let i=0;i<c.length;i++)h=((h*33)^c.charCodeAt(i))>>>0;return h.toString(36)};
   const kt={};
   // also combined "Title. text" card lines
   const flat=out.slice();for(let i=0;i+1<out.length;i++)flat.push(out[i]+(/[.!?]$/.test(out[i])?' ':'. ')+out[i+1]);
   flat.concat(words).forEach(s=>kt[lk(s)]=s);
   return {kt,ctx:__ctxs.map(c=>c.state)};});
 const log=(await p.evaluate(()=>alog)).map(e=>Object.assign(e,{text:e.text||lines.kt[e.key]||e.key}));
 return {log,errs,ctx:lines.ctx};
 }finally{await b.close();server.close();}
}
const lk=s=>{const c=s.replace(/[\uD800-\uDFFF\u2190-\u2BFF\uFE0F\u200D]/g,'').replace(/\s+/g,' ').trim();let h=5381;for(let i=0;i<c.length;i++)h=((h*33)^c.charCodeAt(i))>>>0;return h.toString(36)};
function report(name,{log,errs,ctx},opts={}){
 const km={};(opts.must||[]).concat(opts.instructions||[]).forEach(s=>km[lk(s)]=s);log.forEach(e=>{if(km[e.text])e.text=km[e.text]});
 console.log('\n##### '+name);
 if(process.env.V)for(const e of log)console.log(e.ev==='--'?'   -- '+e.text:`${String(e.t).padStart(6)} ${e.ev.padEnd(5)} ${(e.after!=null?e.after+'/'+e.of+'ms':'').padEnd(12)} ${e.text}`);
 const spoken=log.filter(e=>e.ev==='start').map(e=>e.text);
 const must=(opts.must||[]);
 const starts=log.filter(e=>e.ev==='start');
 const cuts=log.filter(e=>e.ev==='cut');
 const replaced=e=>starts.some(s=>s.t>=e.t&&s.t-e.t<=100);
 const res=[
  ['1. Every success / "why" line is spoken', must.concat(opts.heard||[]).filter(x=>!spoken.includes(x))],
  ['2. Success / "why" lines always play to the end', cuts.filter(e=>must.includes(e.text)).map(e=>`${e.text} (${e.after}/${e.of}ms)`)],
  ['3. The voice never goes silent mid-line (a line is only cut by a newer line)', cuts.filter(e=>!must.includes(e.text)&&!replaced(e)).map(e=>`${e.text} (${e.after}/${e.of}ms)`)],
  ['4. Recorded voice only (no robot voice, no missing clips, no errors)', log.filter(e=>e.ev==='robot').map(e=>e.text).concat(errs)],
  ['5. Instructions are not read aloud unless she taps the speaker', spoken.filter(x=>(opts.instructions||[]).includes(x)||(opts.isInstruction&&opts.isInstruction(x)))],
  ['6. Sound still works at the end', ctx.filter(s=>s!=='running')],
 ];
 for(const [n,bad] of res)console.log((bad.length?'FAIL ':'PASS ')+n+(bad.length?'\n     '+bad.join('\n     '):''));
 return res.some(r=>r[1].length);
}
module.exports={run,report,sleep};
