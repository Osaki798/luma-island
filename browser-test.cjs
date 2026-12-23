// Real browser layout and gesture tests. No interaction with the runner's devices.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('Preview.html','utf8');
async function run(){
 const browser=await chromium.launch({channel:'msedge'});
 try{
  const page=await browser.newPage({viewport:{width:570,height:376},deviceScaleFactor:1.5,reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  await page.route('**/*',route=>route.request().url()==='https://luma.example/index.html'?
    route.fulfill({contentType:'text/html; charset=utf-8',body:html}):route.abort());
  await page.addInitScript(()=>{
   window.sent=[];
   window.chrome.webview={postMessage:s=>sent.push(s),addEventListener:(k,fn)=>window.receive=s=>fn({data:s})};
   localStorage.setItem('luma_v1',JSON.stringify({options:{hover:false,autoClose:false,motion:false},
    weather:{time:Date.now(),temp:18,day:true,code:1,days:[]}}));
  });
  await page.goto('https://luma.example/index.html');
  assert(await page.evaluate(()=>sent.includes('ready')));
  await page.evaluate(()=>{
   receive('radios:1:0');receive('light:72');receive('sound:54:0');
   const art=new Image();
   return new Promise(resolve=>{
    art.onload=()=>{
     const canvas=document.createElement('canvas');canvas.width=canvas.height=320;
     canvas.getContext('2d').drawImage(art,0,0,320,320);
     window.state={title:'Afterglow',artist:'Luma Radio',source:'Music',album:'Horizon',playing:true,
      cover:canvas.toDataURL(),duration:176,position:72,prev:true,next:true,play:true,seek:true,sources:['Music','Browser']};
     receive('media:'+JSON.stringify(state));resolve()
    };
    art.src=cover(0)
   });
  });
  fs.mkdirSync('screens',{recursive:true});
  async function shot(name){
   await page.locator('#island').screenshot({path:'screens/'+name+'.png',animations:'disabled'})
  }
  await shot('mini');
  await page.click('#capsule [data-a="play"]');
  await page.click('#capsule [data-a="next"]');
  assert(await page.locator('#island.small').count());
  await page.click('#capsule .song');
  await shot('home');
  await page.click('.songOpen');
  await page.hover('.wide .art');
  await shot('player');
  const coverBox=await page.locator('.wide .art').boundingBox();
  const trackBox=await page.locator('.wide .track').boundingBox();
  assert(trackBox.x>coverBox.x+coverBox.width,'Artwork and title must not overlap on hover');
  assert(await page.locator('.wide').count());
  await page.click('#seek',{position:{x:50,y:8}});
  await page.click('[data-a="forward10"]');
  await page.hover('.wide .art');await page.mouse.wheel(0,-100);
  await page.mouse.down();await page.mouse.move(8,145,{steps:10});await page.mouse.up();
  await page.waitForTimeout(360);
  await page.click('.sourcePick');await page.click('[data-a="pick:2"]');
  await page.click('.growPlayer');
  await page.click('#wifi');await page.click('#bt');
  await page.click('#brightness',{position:{x:42,y:10}});
  await page.click('#volume',{position:{x:110,y:10}});
  await page.click('[data-a="mixer"]');
  await page.evaluate(()=>receive('mixer:'+JSON.stringify({device:'Headphones',apps:[{id:2,name:'Music',level:42},{id:4,name:'Browser',level:76}]})));
  await page.click('#app-2',{position:{x:100,y:8}});
  await page.waitForTimeout(200);
  await shot('mixer');
  await page.keyboard.press('Escape');
  const sent=await page.evaluate(()=>window.sent);
  for(const key of ['media:play','media:next','media:prev','media:seek:','media:pick:2','wifi:0','bt:1','light:','volume:','mixer:1','app:2:','mixer:0']){
   assert(sent.some(x=>x.startsWith(key)),key+' missing in '+sent.join(', '));
  }
  assert.equal(sent.filter(x=>x==='media:next').length,2);
  assert(!sent.some(x=>x.startsWith('settings:')));
  await page.evaluate(()=>{receive('media:'+JSON.stringify({...state,title:'<i> & "test"',artist:'X'.repeat(250),next:false,seek:false,cover:''}));receive('radios:-1:-1');receive('light:-1')});
  assert.equal(await page.textContent('.songOpen b'),'<i> & "test"');
  for(const sel of ['#seek','#wifi','#bt','#brightness','.player [data-a="next"]'])assert(await page.isDisabled(sel),sel);
  await page.evaluate(()=>receive('media:{}'));
  assert(await page.locator('.silent').count());
  await page.click('.tryRadio');await page.click('.player [data-a="next"]');
  assert.equal(await page.textContent('.songOpen b'),'Northern Lights');
  await page.click('#gear');
  await shot('settings');
  await page.click('[data-a="startup"]');
  assert(await page.evaluate(()=>sent.includes('startup:on')));
  await page.evaluate(()=>receive('startup:1'));
  assert.equal(await page.getAttribute('[data-a="startup"]','aria-checked'),'true');
  await page.click('[data-a="models"]');
  await page.selectOption('#provider','free');
  await page.fill('#apiKey','fixture');
  await page.click('#keyForm button[type=submit]');
  assert(await page.evaluate(()=>!JSON.stringify(localStorage).includes('fixture')));
  await page.evaluate(()=>receive('key:1'));
  await page.waitForSelector('#toast.show',{state:'hidden'});
  await page.selectOption('#provider','paid');
  await shot('models');
  await page.selectOption('#provider','local');
  await page.fill('#modelId','test-llm');
  await page.click('[data-a="goAsk"]');
  await page.click('[data-a="dictate"]');
  assert(await page.evaluate(()=>sent.includes('dictate')));
  await page.fill('#question','Где находится Эльбрус?');
  await page.click('#askForm .go');
  const sentLocal=await page.evaluate(()=>JSON.parse(sent.find(v=>v.startsWith('ask:')).slice(4)));
  assert.equal(sentLocal.model,'test-llm');assert.equal(sentLocal.mode,'local');assert.equal(sentLocal.search,false);
  await page.evaluate(()=>receive('answer:'+JSON.stringify({id:pendingId,text:'Эльбрус находится на Северном Кавказе. Высота западной вершины — 5642 м.',sources:[{id:'25',title:'Эльбрус'}]})));
  assert(await page.evaluate(()=>sent.some(s=>s.startsWith('say:low:'))));
  await shot('answer');
  await page.click('[data-a="mode:web"]');
  await page.fill('#question','');
  await shot('assistant');
  await page.click('#phone');await page.click('[data-a="startShare"]');
  assert(await page.evaluate(()=>sent.includes('share:start:0')));
  const url='http://192.168.10.121:49120/#'+'a'.repeat(32);
  await page.evaluate(url=>receive('share:'+JSON.stringify({name:'Wi-Fi',more:true,url})),url);
  await shot('transfer');
  const qr=await page.evaluate(async()=>{
    const svg=document.querySelector('.qrImage');
    const source=svg.outerHTML.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="410" height="410" ');
    const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(source);
    await image.decode();
    const c=document.createElement('canvas');c.width=c.height=410;
    const g=c.getContext('2d');g.drawImage(image,0,0,410,410);
    return Array.from(g.getImageData(0,0,410,410).data);
  });
  assert.equal(require('jsqr')(Uint8ClampedArray.from(qr),410,410).data,url);
  await page.evaluate(()=>receive('arrived:1:Файл.mp4'));
  assert.match(await page.textContent('#arrivals'),/Файл.mp4/);
  await page.click('[data-a="stopShare"]');
  assert(await page.evaluate(()=>sent.includes('share:stop')));
  await page.evaluate(()=>{receive('share:off');weatherErr='';data.weather={...demoWeather,time:Date.now()}});
  await page.click('[data-a="page:weather"]');
  await shot('day');assert.equal(await page.locator('.skySlot').count(),6);
  await page.click('[data-a="forecastMode:week"]');
  await shot('week');assert.equal(await page.locator('.skySlot').count(),7);
  assert(await page.evaluate(()=>document.querySelector('.skyLine').scrollWidth<=document.querySelector('.skyLine').clientWidth));
  console.log('Settings, model selection, narration, QR decode, session status and day/week forecasts OK');

  // Capture the two real layouts side by side with the original demo wallpaper.
  await page.setViewportSize({width:1060,height:510});
  await page.evaluate(()=>{
   stopMusic();options.system=true;receive('media:'+JSON.stringify(state));
   receive('radios:1:0');brightness=72;volume=54;muted=false;render('home');
   scene(1);
   const mini=island.cloneNode(true);
   mini.classList.add('small');
   mini.querySelector('#panel').remove();
   mini.querySelector('#capsule').inert=false;
   const box=document.createElement('aside');
   box.innerHTML=`<div class="brandMark">${icon('brand',38)} Luma Island</div>`;
   box.append(mini);
   document.body.append(box);
  });
  await page.addStyleTag({content:`
   .desktop #sky{display:block}
   .stage{position:absolute;left:45px;top:67px;padding:0}
   aside{position:absolute;right:47px;top:64px;width:352px;display:grid;gap:22px}
   .brandMark{display:flex;align-items:center;justify-content:center;gap:10px;font-weight:600;letter-spacing:-1.6px;color:white;font-size:39px;text-shadow:0 2px 15px #16102333}
   .brandMark svg{color:#ffede1}
   .desktop #island,.desktop #island.small{box-shadow:0 21px 45px -8px #1a153661,0 6px 12px #1b153727}
  `});
  await page.screenshot({path:'screens/preview.png',animations:'disabled'});

  assert.deepEqual(errors,[]);
  console.log('Mini player, expanded player, swipe, wheel, seek, radios, brightness, app volumes and fallbacks OK');
 } finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});

