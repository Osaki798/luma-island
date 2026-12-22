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
function renderMusic(){
 const t=tracks[track],ext=options.system&&native;
 return `<div class="player" style="--cover:url('${cover(track)}')">
 <div class="song"><button class="art" data-a="source" title="Источник звука" aria-label="Источник звука">${ext?icon('win',26):`<img alt="" src="${cover(track)}">`}</button>
 <div class="track"><b>${ext?'Windows':t.title}</b><span>${ext?'Медиаклавиши':'Luma Radio'}</span></div>${ext?icon('vol'):wave()}</div>
 ${ext?'<button class="smallBtn" data-a="source">Включить Luma Radio</button>':`<div class="seekWrap">${range('seek','Перемотка',getTime(),t.seconds)}<div class="times"><span id="elapsed">${fmt(getTime())}</span><span>${fmt(t.seconds)}</span></div></div>`}
 <div class="transport">${ext?'<span></span>':ib('shuffle','shuffle','Случайный порядок','mode '+(shuffle?'selected':''),16)}
 ${ib('prev','prev','Предыдущий трек','',19)}
 ${ib('play',playing?'pause':'play',ext?'Воспроизведение или пауза':playing?'Пауза':'Воспроизвести','mainPlay',18)}
 ${ib('next','next','Следующий трек','',19)}
 ${ext?'<span></span>':ib('repeat','repeat','Повтор трека','mode '+(loop?'selected':''),16)}</div></div>`
}
function refreshMusic(){
 if($('#music'))$('#music').innerHTML=renderMusic();updateTop();
}
function tickMusic(){
 if(!$('#seek'))return;
 const val=Math.min(getTime(),tracks[track].seconds);
 $('#seek').value=val;$('#seek').style.setProperty('--val',val/tracks[track].seconds*100+'%');$('#elapsed').textContent=fmt(val);
}
function musicCommand(a){
 if(a==='source'){
  if(!native){toast('Luma Radio · 3 трека для фона');return}
  stopMusic();options.system=!options.system;save();refreshMusic();return
 }
 if(native&&options.system){send('media:'+a);toast('Команда отправлена плееру Windows');return}
 switch(a){
  case 'play': playing?stopMusic():startMusic();break;
  case 'next':skip(1);return;
  case 'prev':skip(-1);return;
  case 'repeat':loop=!loop;break;
  case 'shuffle':shuffle=!shuffle;break;
 }
 refreshMusic()
}
