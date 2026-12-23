const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
process.chdir(__dirname);
const html=fs.readFileSync("Preview.html","utf8");
const parts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n');
const views=[];
async function check(desktop){
 let elements={},sent=[],events={},storage={},msg;
 let time=0,seq=0;
 const jobs=new Map();
 function later(fn,ms){jobs.set(++seq,{fn,t:time+ms});return seq}
 function advance(delta){
  const limit=time+delta;
  while(true){
   let next=[...jobs.entries()].sort((a,b)=>a[1].t-b[1].t)[0];
   if(!next||next[1].t>limit)break;
   jobs.delete(next[0]);time=next[1].t;next[1].fn();
  }time=limit
 }
 function element(id){
   if(!elements[id]){
    const c=new Set();
    elements[id]={id,style:{setProperty(k,v){this[k]=v}},dataset:{},addEventListener(e,fn){events[id+':'+e]=fn},
    set innerHTML(x){this.html=x;if(this.id==='#content')delete elements['.dialog']},get innerHTML(){return this.html||''},value:'',classList:{add(x){c.add(x)},remove(x){c.delete(x)},toggle(x,b){if(b)c.add(x);else c.delete(x)},contains(x){return c.has(x)}},
    querySelector(x){return element(x)},parentElement:{},setAttribute(k,v){this[k]=v},getBoundingClientRect(){return c.has('small')?{x:176,y:0,width:218,height:44}:{x:0,y:0,width:570,height:376}},scrollTop:0,focus(){},blur(){},remove(){},insertAdjacentHTML(where,h){this.dialog=h;elements['.dialog']=element('#dialog')},
    selectionStart:0,selectionEnd:0,setRangeText(v,a,b){this.value=this.value.slice(0,a)+v+this.value.slice(b);this.selectionStart=this.selectionEnd=a+v.length},contains(){return true}};
   }
   return elements[id];
 }
 function node(q){if(q==='.dialog'||q==='#capsule .transport:hover'||q==='#mixList'||q==='.focused'||q.includes('.dialog [data-a='))return elements[q]||null;return element(q)}
 const doc={querySelector:node,documentElement:element('html'),body:element('body'),addEventListener(e,fn){events[e]=fn}};
 const win={addEventListener(){},chrome:desktop?{webview:{postMessage(s){sent.push(s)},addEventListener(k,f){msg=f}}}:{}};
 let mockFetch=async url=>({ok:true,json:async()=>url.includes('geocoding')?{results:[{name:'Тула',latitude:54,longitude:37}]}:{hourly:{time:Array.from({length:48},(_,i)=>'2026-12-22T'+String(i).padStart(2,'0')+':00'),temperature_2m:Array(48).fill(5),is_day:Array(48).fill(1),weather_code:Array(48).fill(3)},current:{time:'2026-12-22T01:00',temperature_2m:4.6,apparent_temperature:2.5,is_day:1,weather_code:3,wind_speed_10m:5,relative_humidity_2m:80},daily:{time:Array.from({length:7},(_,i)=>'2026-12-2'+(i+2)),temperature_2m_max:[5,6,7,8,7,2,1],temperature_2m_min:[3,2,1,-1,0,1,1],weather_code:[3,0,2,71,61,1,2]}}});
 const gain={connect(){return this},gain:{setTargetAtTime(){},setValueAtTime(){},exponentialRampToValueAtTime(){}},start(){},stop(){},frequency:{},disconnect(){}};
 const sandbox={assert,views,events,sent,document:doc,window:win,innerHeight:900,innerWidth:1440,location:{origin:desktop?'https://luma.example':'null'},devicePixelRatio:1,
  localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},ResizeObserver:class{observe(){}},getComputedStyle:()=>({borderTopLeftRadius:'33px'}),
  setTimeout:later,clearTimeout:i=>jobs.delete(i),advance,setInterval(){},clearInterval(){},console,fetch:mockFetch,AbortController,
  AudioContext:class{currentTime=1;createGain(){return gain}createOscillator(){return gain}resume(){return Promise.resolve()}}};
 vm.createContext(sandbox);vm.runInContext(parts,sandbox);
 await vm.runInContext(`(async()=>{
  assert.equal(pages.length,7);
  assert.equal(pages[3][0],'assistant');
  assert.ok(qrImage('http://192.168.10.123:54822/#'+'a'.repeat(32)).includes('<path'));
  assert.ok(settings().includes('Автозапуск с Windows'));
  const enter=()=>events['#island:pointerenter']({pointerType:'mouse'});
  const leave=()=>events['#island:pointerleave']({pointerType:'mouse'});
  assert.equal(folded,true,'starts folded');
  enter();advance(100);leave();advance(500);assert.equal(folded,true,'passing by');
  enter();advance(159);assert.equal(folded,true);advance(1);assert.equal(folded,false,'dwell');
  leave();advance(479);assert.equal(folded,false);enter();advance(500);assert.equal(folded,false,'return cancels');
  events['#island:pointerdown']();events.pointerup();act('page','notes');leave();
  advance(480);assert.equal(folded,true,'still automatic after clicks');
  enter();advance(165);assert.equal(folded,false);act('pin');leave();advance(3200);assert.equal(folded,false,'pin');
  enter();act('pin');events['#island:pointerdown']();leave();advance(700);assert.equal(folded,false,'drag held');
  events.pointerup();advance(485);assert.equal(folded,true,'drag released');
  enter();advance(170);
  document.activeElement={matches:()=>true,blur(){}};
  leave();advance(5000);assert.equal(folded,false,'text entry protected');
  document.activeElement=null;events.focusout();advance(481);assert.equal(folded,true,'blur releases');
  enter();advance(200);events.keydown({key:'Escape'});advance(1000);
  assert.equal(folded,true,'no immediate reopen after Esc');
  leave();enter();advance(170);assert.equal(folded,false);
  options.autoClose=false;leave();advance(1000);assert.equal(folded,false);options.autoClose=true;
  fold(true);options.hover=false;enter();advance(1000);assert.equal(folded,true);options.hover=true;
  fold(false);events.input({target:{id:'delayOut',value:'750'}});leave();advance(749);
  assert.equal(folded,false);advance(1);assert.equal(folded,true,'custom close delay');
  events.input({target:{id:'delayIn',value:'80'}});enter();advance(80);assert.equal(folded,false);
  if(native)assert.ok(sent.includes('rect:176,0,218,44,22'));
  console.log('Auto open/close, interaction locks, pin, hover, motion settings OK');
  for(const [id] of pages){render(id);assert.ok(ui.innerHTML.includes('class="view '));views.push([id,ui.innerHTML]);}
  options.system=false;render('home');assert.ok(ui.innerHTML.includes('Afterglow'));
  fold(true);assert.ok(island.classList.contains('small'));fold(false);assert.equal(folded,false);
  act('play');assert.equal(playing,true);act('next');assert.equal(track,1);seek(70);assert.ok(getTime()===70);act('play');assert.equal(playing,false);
  act('minutes','15');act('timer');assert.ok(remaining()>894);act('timer');assert.equal(data.focusEnd,0);assert.ok(remaining()>894);act('reset');assert.equal(remaining(),0);
  render('tasks');let old=data.tasks.length;
  $('#taskInput').value='  Почитать <книгу>  ';events.submit({target:{id:'taskForm'},preventDefault(){}});
  assert.equal(data.tasks.length,old+1);const t=data.tasks[0];assert.equal(t.title,'Почитать <книгу>');assert.ok($('#taskRows').innerHTML.includes('&lt;книгу&gt;'));
  act('check',t.id);assert.equal(t.done,true);act('flag',t.id);assert.equal(t.flag,true);act('filter','open');assert.ok(!$('#taskRows').innerHTML.includes('Почитать'));
  act('edit',t.id);$('#taskInput').value='Купить молоко';events.submit({target:{id:'taskForm'},preventDefault(){}});assert.equal(t.title,'Купить молоко');
  render('clip');addClip('Привет');addClip('Привет');assert.equal(clips.length,1);act('pinClip',clips[0].id);for(let i=0;i<31;i++)addClip('строка '+i);assert.equal(clips.length,30);assert.ok(clips.some(c=>c.body==='Привет'&&c.pin));
  render('text');$('#draft').value='ghbdtn';updateDraft();transform('layout');assert.equal(data.draft,'привет');transform('upper');assert.equal(data.draft,'ПРИВЕТ');act('undo');assert.equal(data.draft,'привет');
  $('#draft').value='  два    слова  ';updateDraft();transform('clean');assert.equal(data.draft,'два слова');
  act('saveNote');assert.equal(page,'notes');assert.equal(data.notes[0].body,'два слова');
  events.input({target:{id:'noteTitle',value:'Заголовок'}});assert.equal(data.notes[0].title,'Заголовок');act('back');assert.ok($('#noteRows').innerHTML.includes('Заголовок'));
  act('tone','2');assert.equal(options.tone,2);act('opt','hover');assert.equal(options.hover,false);act('opt','hover');assert.equal(options.hover,true);
  render('weather');await findCity('Тула');assert.ok(ui.innerHTML.includes('Тула'));
  await refresh({name:'Тула',lat:54,lon:37});assert.equal(data.weather.temp,5);assert.equal(data.weather.days.length,7);assert.ok(ui.innerHTML.includes('Пасмурно'));
  if(native){
   options.system=true;render('home');radioState.bt=1;radioState.wifi=0;
   act('radio','bt');act('radio','wifi');assert.ok(sent.includes('bt:0')&&sent.includes('wifi:1'));
   receiveMedia({source:'Music',title:'Night <Mix>',artist:'Ana',play:true,next:true,prev:false,seek:true,duration:185,position:30});
   assert.ok(renderMusic().includes('Night &lt;Mix&gt;'));assert.ok(island.classList.contains('mini'));
   act('play');act('next');act('prev');seekTo(64);
   assert.ok(sent.includes('media:play')&&sent.includes('media:next')&&!sent.includes('media:prev')&&sent.includes('media:seek:64'));
   act('large');assert.ok(ui.innerHTML.includes('player wide'));act('large');
   events.input({target:{id:'brightness',value:'77'}});advance(100);assert.ok(sent.includes('light:77'));
   act('mixer');assert.ok(sent.includes('mixer:1'));assert.ok(sent.every(m=>!m.startsWith('settings:')));
   receiveMedia({});assert.equal(island.classList.contains('mini'),false);
   assert.ok(sent.includes('ready'));assert.ok(sent.includes('rect:0,0,570,376,33'));
   assert.ok(sent.includes('closed'));assert.ok(sent.includes('opened'));
   assert.ok(!sent.includes('readClip'));act('paste');assert.ok(sent.includes('readClip'));await copy('буфер');assert.ok(sent.includes('writeClip:буфер'));
  }
  assert.equal(JSON.parse(localStorage.getItem('luma_v1')).notes[0].title,'Заголовок');assert.ok(!localStorage.getItem('luma_v1').includes('строка 29'));
 })()`,sandbox);
 if(desktop){msg({data:'sound:83:0'});assert.equal(node('#level').textContent,'83%');msg({data:'toggle'});assert.ok(node('#island').classList.contains('small'))}
 console.log(desktop?'Windows bridge simulation OK':'Demo logic OK')
}
(async()=>{await check(false);await check(true);fs.writeFileSync('obj/views.json',JSON.stringify(views))})().catch(err=>{console.error(err);process.exit(1)});
