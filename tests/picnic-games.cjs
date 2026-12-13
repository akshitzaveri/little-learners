const assert = require('assert/strict');
const games = ['teddy-rangoli','teddy-water-play','missing-strawberry','puppet-show'];

async function play(p, game, reloadShow=false) {
  const ready=()=>p.waitForFunction(()=>!document.querySelector('#actions').hasAttribute('aria-busy'));
  async function tap(name, scene) {
    await ready();
    const selector=scene?'#spots button':'#actions button';
    const buttons=await p.$$(selector);
    for(const b of buttons){
      if(await b.evaluate(el=>(el.getAttribute('aria-label') || el.textContent))===name){
        await b.tap();return;
      }
    }
    throw new Error('Missing '+name+' in '+game);
  }
  const spot=name=>tap(name,true);
  const cue=()=>p.$eval('#cue',el=>el.textContent);
  if(game==='teddy-rangoli'){
    const row=['Leaf','Sun','Flower'],icons={'Leaf':'🍃','Sun':'☀️','Flower':'🌸'};
    for(const name of row)await tap(icons[name]+' '+name);
    await tap('Check Teddy’s copy');await ready();
    const tiles=await p.$$eval('.spot',bs=>bs.map(b=>b.getAttribute('aria-label')));
    assert.equal(tiles.length,12);
    const bad=tiles.findIndex((label,i)=>!label.endsWith(row[i%3]));
    assert.ok(bad>=3);
    await spot(tiles[0]);await spot(tiles[bad]);
    const correct=row[bad%3];await tap(icons[correct]+' '+correct);await tap('New blanket');
    await tap('🌸 Flower');await tap('🍃 Leaf');await tap('Finish my border');await tap('New blanket');
  } else if(game==='teddy-water-play'){
    await spot('Big cup');await tap('2');
    for(let i=0;i<3;i++)await spot('Pour cup');
    await tap('Try the other cup');await tap('6');
    for(let i=0;i<6;i++)await spot('Pour cup');
    await spot('Small cup');assert.match(await cue(),/smaller/);
    await spot('Big cup');await tap('Fill it again');
  } else if(game==='missing-strawberry'){
    for(const name of ['Basket','Plate','Red marks','Red marks','Red marks','Blanket','Rabbit'])await spot(name);
    await spot('Rabbit');assert.match(await cue(),/first/);
    for(const name of ['Plate','Trail','Rabbit'])await spot(name);
    await ready();await p.type('[aria-label="My story"]','Rabbit shared.');
    await tap('My story');assert.equal(await p.$eval('#actions p',el=>el.textContent),'Rabbit shared.');
    await tap('Hide the berry');
  } else {
    await spot('Cat');await spot('Frog');await tap('Make my show');
    const client=await p.createCDPSession();
    const r=await p.$eval('canvas',el=>{const b=el.getBoundingClientRect();return [b.x,b.y,b.width,b.height];});
    for(const [i,x] of [250,295,399].entries()){
      await client.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:r[0]+r[2]*x/800,y:r[1]+r[3]*222/390}]});
    }
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    for(const [i,words] of ['Hi Frog!','We hop.','We nap.'].entries()){
      await p.type('input[type=text]',words);await tap(i===2?'Play my show':'Next scene');
    }
    const show=await p.evaluate(()=>JSON.parse(localStorage.getItem('little-learners-puppet-show-v1')));
    assert.deepEqual(show.cast,[2,3]);assert.ok(show.scenes[0].paths[0].length>1);
    for(const words of ['Hi Frog!','We hop.','We nap.']){
      await p.waitForFunction(w=>document.querySelector('#cue').textContent===w,{},words);
    }
    await p.waitForSelector('#actions button');await p.waitForFunction(()=>document.querySelector('#actions').textContent.includes('Watch again'));
    if(reloadShow){await p.reload();await tap('Watch my last show');}
    else await tap('Watch again');
    assert.equal(await cue(),'Hi Frog!');
    await tap('Edit scene');
  }
}
module.exports={games,play};
