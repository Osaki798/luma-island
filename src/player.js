// Three original looping compositions. Generate audio only when the user presses play.
const tracks=[
 {title:'Afterglow',seconds:176,scale:[45,52,55,59,60,64,67,71],tones:[0,5,-4,3],step:.34},
 {title:'Northern Lights',seconds:202,scale:[38,45,50,53,57,60,64,65],tones:[0,-2,3,5],step:.44},
 {title:'Тёплый ветер',seconds:151,scale:[48,55,59,62,64,67,71,74],tones:[0,-3,2,-5],step:.3}
];
const fmt=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
let ctx,master,mix,epoch=0,position=0,playing=false,beat=0,seqTimer,track=0,loop=false,shuffle=false,volume=48,muted=false;
function adjustSound(){
 if(master) master.gain.setTargetAtTime(native?.72:(muted?0:volume/100),ctx.currentTime,.03);
}
function getTime(){return playing?Math.max(0,ctx.currentTime-epoch):position}
function songNote(key,t,len,level){
 const osc=ctx.createOscillator(),env=ctx.createGain();
 osc.type='sine';osc.frequency.value=440*2**((key-69)/12);
 env.gain.setValueAtTime(.00001,t);env.gain.exponentialRampToValueAtTime(level,t+Math.min(len*.19,.16));
 env.gain.exponentialRampToValueAtTime(.00001,t+len);
 osc.connect(env).connect(mix);osc.start(t);osc.stop(t+len+.01);
}
function schedule(){
 const {scale,tones,step,seconds}=tracks[track];
 if(!playing)return;
 if(getTime()>=seconds){skip(loop?0:1);return}
 beat=Math.max(beat,Math.floor(getTime()/step));
 while(epoch+beat*step<ctx.currentTime+.35){
   const t=Math.max(ctx.currentTime,epoch+beat*step),base=tones[Math.floor(beat/16)%4],q=beat%16;
   if(q%8===0){
     [0,1,2,4].forEach((n,j)=>songNote(scale[n]+base,t+j*.053,step*14,j?.093:.16));
   }
   const index=([5,-1,6,3,-1,4,7,-1,5,3,-1,4,2,-1,6,-1][q]);
   if(index>=0){
     const key=scale[index]+base+(Math.floor(beat/64)%3===1?12:0);
     songNote(key,t,step*5.8,.103);songNote(key+12,t+.007,step*2.7,.015);songNote(key,t+step*1.5,step*5,.026);
   }
   beat++;
 }
}
function stopMusic(){
 if(playing){position=getTime();mix.gain.setTargetAtTime(0,ctx.currentTime,.015);const old=mix;setTimeout(()=>old.disconnect(),160)}
 playing=false;clearInterval(seqTimer);document.body.classList.remove('playing');
}
function startMusic(){
 if(!ctx){ctx=new AudioContext();master=ctx.createGain();master.connect(ctx.destination);adjustSound()}
 ctx.resume().catch(()=>toast('Разрешите звук в браузере'));
 mix=ctx.createGain();mix.connect(master);epoch=ctx.currentTime-position;beat=Math.floor(position/tracks[track].step);
 playing=true;document.body.classList.add('playing');schedule();seqTimer=setInterval(schedule,110);
}
function skip(d){
 const was=playing;stopMusic();position=0;track=(track+(shuffle&&d===1?(Math.random()<.5?1:2):d)+3)%3;
 if(was)startMusic();refreshMusic();
}
function seek(n){
 const was=playing;stopMusic();position=Math.min(n,tracks[track].seconds-.05);if(was)startMusic();tickMusic()
}
function wave(){
 return '<span class="wave" aria-hidden="true">'+[9,19,14,22,10].map((n,i)=>'<i style="--z:'+n+'px;--d:-'+[.5,.82,.16,.68,.44][i]+'s"></i>').join('')+'</span>';
}
function range(id,label,value,max){return `<input type="range" id="${id}" aria-label="${label}" min="0" max="${max}" value="${value}" style="--val:${value/max*100}%">`}
let session={},sessionTime=0,large=false,dragSeek=false,holdSeek=0,pendingMusic=false;
const external=()=>native&&options.system;
const localArt=tracks.map((_,i)=>cover(i));
function song(){
 if(external())return session;
 const t=tracks[track];
 return {title:t.title,artist:'Luma Radio',source:'Luma Radio',album:'Встроенная коллекция',
  playing,cover:localArt[track],position:getTime(),duration:t.seconds,prev:true,next:true,play:true,seek:true}
}
function playhead(s){
 const elapsed=external()&&s.playing?(Date.now()-sessionTime)/1000:0;
 return Math.min(s.duration||0,Math.max(0,(s.position||0)+elapsed))
}
function receiveMedia(s){
 if(s.cover&&!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(s.cover))s.cover='';
 if(!('cover' in s)&&s.title===session.title&&s.source===session.source)s.cover=session.cover;
 const changed=['title','artist','source','album','cover','duration','playing','prev','next','play','seek','error'].some(k=>session[k]!==s[k]);
 if(s.title!==session.title || s.source!==session.source){holdSeek=0;dragSeek=false}
 if(holdSeek>Date.now()&&s.title===session.title)s.position=playhead(session);
 session=s;sessionTime=Date.now();
 if(!external())return;
 if(changed){if(dragSeek)pendingMusic=true;else refreshMusic()}else tickMusic()
}
function transport(s,mini=false){
 function key(a,k,t,cls,z){
  const button=ib(a,k,t,cls,z);
  return s[a]?button:button.replace('<button ','<button disabled ')
 }
 return key('prev','prev','Предыдущий трек','',mini?15:19)+
 key('play',s.playing?'pause':'play',s.playing?'Пауза':'Воспроизвести','mainPlay',mini?14:18)+
 key('next','next','Следующий трек','',mini?15:19)
}
function songInfo(s){
 const title=s.title||s.source,artist=s.artist||s.source;
 return `<span class="art">${s.cover?`<img draggable="false" alt="" src="${s.cover}">`:icon('music',26)}</span>
 <span class="track"><b title="${esc(title)}">${esc(title)}</b><span title="${esc(artist)}">${esc(artist)}</span></span>`
}
function miniPlayer(s){
 return `<button class="song" data-a="expand" aria-label="Открыть панель">${songInfo(s)}${s.playing?wave():''}</button>
 <div class="transport">${transport(s,true)}</div>`
}
function renderMusic(){
 const s=song();
 if(!s.source)return `<div class="player silent"><div class="song"><span class="art">${icon('music',26)}</span>
 <div class="track"><b>${s.error?'Плеер недоступен':'Сейчас тихо'}</b><span>${s.error?'Нет доступа к музыке':'Запустите музыку или видео'}</span></div></div>
 <button class="tryRadio" data-a="pick:radio">${icon('play',15)} Слушать Luma Radio</button></div>`;
 const live=!s.duration, n=playhead(s);
 const progress=live?`<div class="live">${wave()} Без шкалы времени</div>`:
 `<div class="seekWrap">${range('seek','Перемотка',n,s.duration).replace('<input ',s.seek?'<input step="0.1" ':'<input disabled ')}
 <div class="times"><span id="elapsed">${fmt(n)}</span><span>${fmt(s.duration)}</span></div></div>`;
 const side=(a,k,title,state)=>ib(a,k,title,'mode '+(state?'selected':''),16);
 const back=external()?side('back10','back10','Назад на 10 секунд').replace('<button ',s.seek?'<button ':'<button disabled '):side('shuffle','shuffle','Случайный порядок',shuffle);
 const forward=external()?side('forward10','forward10','Вперёд на 10 секунд').replace('<button ',s.seek?'<button ':'<button disabled '):side('repeat','repeat','Повтор трека',loop);
 return `<div class="player ${large?'wide':''}" style="--cover:${s.cover?`url('${s.cover}')`:'none'}">
 <div class="song">
 <button class="songOpen" data-a="large" title="${large?'Вернуться к панели':'Развернуть плеер'}">${songInfo(s)}</button>
 ${ib('large',large?'shrink':'expand',large?'К панели':'Развернуть плеер','growPlayer',16)}
 </div>
 <div class="deck"><button class="sourcePick" data-a="source" title="Выбрать плеер" aria-label="Выбрать плеер">${icon('music',14)}<span class="ellipsis">${esc(s.source)}</span>${icon('chevron',13)}</button>
 ${large?`<div class="album ellipsis">${esc(s.album||s.artist||s.source)}</div>`:''}
 ${progress}
 <div class="transport">${back}${transport(s)}${forward}</div></div></div>`
}
function refreshMusic(){
 pendingMusic=false;
 const s=song();
 document.body.classList.toggle('playing',!!s.playing);
 if(!s.source&&large){large=false;if(page==='home')render();return}
 if(page==='home'&&$('#music'))$('#music').innerHTML=renderMusic();
 updateTop()
}
function tickMusic(){
 if(dragSeek||folded||page!=='home'||!$('#seek'))return;
 const s=song(),n=playhead(s);
 if(!s.duration)return;
 $('#seek').value=n;$('#seek').style.setProperty('--val',n/s.duration*100+'%');$('#elapsed').textContent=fmt(n)
}
function seekTo(v){
 const s=song();dragSeek=false;if(pendingMusic)refreshMusic();
 if(!s.seek)return;
 const n=Math.max(0,Math.min(v,s.duration));
 if(external()){
  send('media:seek:'+Math.round(n));session.position=n;sessionTime=Date.now();holdSeek=sessionTime+650;tickMusic()
 }else seek(n)
}
function sources(){
 const item=(k,name,active)=>`<button class="row choice" data-a="pick:${k}">${icon(k==='radio'?'music':'win',17)}<span class="ellipsis">${esc(name)}</span>${active?icon('check',16):''}</button>`;
 show(`<h2>Источник музыки</h2><div class="scroll sourceList">
 ${native?item(0,'Windows · автоматически',external()&&!session.pick)+(session.sources||[]).map((s,i)=>item(i+1,s,external()&&session.pick===i+1)).join(''):''}
 ${item('radio','Luma Radio',!external())}
 ${!native?tracks.map((t,i)=>item('song'+i,t.title,i===track)).join(''):''}</div>`)
}
function chooseSource(k){
 $('.dialog')?.remove();stopMusic();
 options.system=native&&k!=='radio';save();
 if(external())send('media:pick:'+k);
 else if(k==='radio' || k.startsWith('song')){
  if(k!=='radio'){track=+k.slice(4);position=0}
  startMusic()
 }
 refreshMusic()
}
function musicCommand(a){
 if(a==='source'){sources();return}
 const s=song();
 if(a==='back10'||a==='forward10'){seekTo(playhead(s)+(a==='back10'?-10:10));return}
 if(['play','prev','next'].includes(a)&&!s[a])return;
 if(external()){send('media:'+a);return}
 switch(a){
  case 'play': playing?stopMusic():startMusic();break;
  case 'next':skip(1);return;
  case 'prev':skip(-1);return;
  case 'repeat':loop=!loop;break;
  case 'shuffle':shuffle=!shuffle;break;
 }
 refreshMusic()
}
let swipe,skipClickUntil=0,lastWheel=-1000;
document.addEventListener('pointerdown',e=>{
 if(e.target.closest('.song')&&e.button===0)swipe=[e.clientX,e.clientY];
});
document.addEventListener('pointerup',e=>{
 if(!swipe)return;
 const dx=e.clientX-swipe[0],dy=e.clientY-swipe[1];swipe=null;
 if(Math.abs(dx)>40&&Math.abs(dx)>1.5*Math.abs(dy)){
  skipClickUntil=Date.now()+320;musicCommand(dx<0?'next':'prev')
 }
});
document.addEventListener('pointercancel',()=>{swipe=null;dragSeek=false});
document.addEventListener('wheel',e=>{
 if(!e.target.closest('.player:not(.silent),.mini #capsule')||e.target.matches('input'))return;
 e.preventDefault();
 if(Date.now()-lastWheel<600)return;
 const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
 if(delta){if(folded)cancelAuto();lastWheel=Date.now();musicCommand(delta>0?'next':'prev')}
},{passive:false});
