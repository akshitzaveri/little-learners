// Use the same touch playthroughs for the recorded-audio and offline checks.
const assert = require('assert/strict');
module.exports = async function playGrowthGame(p, game) {
  const ready = () => p.waitForFunction(() => !document.querySelector('#actions').hasAttribute('aria-busy'));
  async function tap(selector) {
    await ready();
    await p.waitForSelector(selector,{visible:true});
    await p.tap(selector);
  }
  const spot = name => tap('.spot[aria-label="'+name+'"]');
  async function action(name) {
    await ready();
    const buttons = await p.$$('#actions button');
    for (const b of buttons) {
      if (await p.evaluate(el=>el.textContent,b) === name) { await b.tap(); return; }
    }
    throw new Error('Missing action '+name);
  }
  if (game==='pumpkin-patch') {
    for(const name of ['Soil','Seed','Water'])await spot(name);
    await p.tap('[aria-label="Sun"]'); // Impatient tap while the root line plays.
    await spot('Sun');
    for(let i=0;i<3;i++)await action('Add a block');
    for(const name of ['Sun','First flower','Next flower','Green bump','Pumpkin'])await spot(name);
    await action('Flower 🌼');
    for(const name of ['Leaf 🍃','Flower 🌼','Leaf 🍃','Flower 🌼'])await action(name);
    await spot('Fruit');
    for(const name of ['Seed','Flower','Fruit'])await spot(name);
    await p.type('[aria-label="Book title"]','My seed');
    await action('Open my book');await action('Plant again');await p.waitForSelector('[aria-label="Soil"]');
  } else if(game==='when-i-was-small') {
    await spot('Baby Sam');await p.tap('[aria-label="Height 1"]');await spot('Height 3');await spot('Height 1');
    for(let age=1;age<=2;age++) {
      await p.focus('input[type=range]');await p.keyboard.press('ArrowRight');
      await action('Mark my height');await spot('Height '+(age+1));
    }
    await spot('Teddy');await spot('Leg bone');await spot('Cell');
    await action('One cell');await action('Two cells');await action('Start again');await p.waitForSelector('[aria-label="Baby Sam"]');
  } else {
    // Drag along the human branch, then tap each knot on the chimp branch.
    const r=await p.$eval('canvas',c=>{const b=c.getBoundingClientRect();return [b.x,b.y,b.width,b.height];});
    const session=await p.createCDPSession();
    for(const [i,xy] of [[174,82],[240,145],[322,187],[400,251]].entries()){
      await session.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:r[0]+xy[0]*r[2]/800,y:r[1]+xy[1]*r[3]/390}]});
    }
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal(await p.$('[aria-label^="Human "]'),null,'One continuous stroke completes the human branch');
    for(let i=1;i<=4;i++)await spot('Chimp '+i);
    for(let i=0;i<3;i++)await action('Meet their children');
    await action('Find old footprints');
    for(let i=1;i<=5;i++)await spot('Footprint '+i);
    await action('Back to the tree');await ready();await p.waitForSelector('[aria-label="Human 1"]');
  }
};
