'use strict';
const $=s=>document.querySelector(s), ui=$('#content'), island=$('#island');
const pages=[['home','Главная'],['tasks','Задачи'],['text','Текст'],['assistant','Поиск'],['notes','Заметки'],['clip','Буфер'],['weather','Погода']];
const tones=[['Сирень','#c6adff'],['Лёд','#86caff'],['Мята','#7be7c4'],['Персик','#ffbc91'],['Роза','#ff9dc9']];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const send=s=>{if(native)window.chrome.webview.postMessage(s)};
const ib=(a,k,title,cls='',size=18)=>`<button data-a="${a}" class="iBtn ${cls}" title="${title}" aria-label="${title}">${icon(k,size)}</button>`;
const btn=(a,t,k='',cls='smallBtn')=>`<button class="${cls}" data-a="${a}">${k?icon(k,16):''}${t}</button>`;
const fresh=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36);
const empty=(k,t)=>`<div class="empty">${icon(k,25)}<span>${t}</span></div>`;
const seedData={tasks:native?[]:['Забрать заказ','Разобрать фотографии','Составить плейлист'].map((title,i)=>({id:fresh(),title,flag:i===0,done:i===2})),notes:native?[]:[['Идеи на выходные','Велопрогулка вдоль реки, кофе на набережной.'],['В дорогу','Наушники, зарядка, термос и книга.']].map(([title,body])=>({id:fresh(),title,body,date:Date.now()})),city:{name:'Москва',lat:55.75,lon:37.62},options:{tone:0,hover:true,autoClose:true,delayIn:160,delayOut:480,motionSpeed:1,pin:false,motion:true,scene:1,system:false,minutes:25,top:12},draft:'',weather:null,focusEnd:0,remaining:0};
let data=seedData,canSave=true;
try{let stored=JSON.parse(localStorage.getItem('luma_v1'));if(stored)data={...data,...stored,options:{...data.options,...stored.options}}}catch{canSave=false}
const options=data.options;
options.provider??='web';options.ollama??='llama3.2';options.paid??='openai/gpt-4o-mini';options.voiceMode??='low';
useModel=options.provider!=='web';
if(data.weather&&!data.weather.hours)data.weather.time=0;
if(!options.mediaVersion){options.system=native;options.mediaVersion=1;options.mini=true}
// Apply new defaults to v0.1 profiles once. Retain all other user data.
if(options.autoVersion!==2){options.hover=true;options.autoVersion=2}

let page='home',folded=false,clips=[],filter='all',noteId='',edTask='',query='',cityMatches=[],loading=false,weatherErr='',lastWeatherTry=0,forecastSeq=0,undos=[],toastTimer,hoverTimer,resizeTimer,cursorInside=false,pressing=false,blockHover=false,canLeave=false,appBlurred=false,holdVolume=0;
function save(){
 try{localStorage.setItem('luma_v1',JSON.stringify(data));canSave=true}
 catch{canSave=false;toast('Данные останутся только до закрытия окна')}
}
function toast(t){
 const el=$('#toast');el.textContent=t;el.classList.add('show');
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2300)
}
function tune(){
 document.documentElement.style.setProperty('--accent',tones[options.tone][1]);
 document.body.classList.toggle('noanim',!options.motion);
 document.documentElement.style.setProperty('--tempo',options.motionSpeed);

 $('#pin').classList.toggle('selected',options.pin);
 $('#pin').title=options.pin?'Открепить':'Закрепить открытым';
 $('#pin').setAttribute('aria-label',$('#pin').title);$('#pin').setAttribute('aria-pressed',String(options.pin));
 if(!native&&options.demoOffset!=null)document.documentElement.style.setProperty('--edge',options.demoOffset+'px');
 send('offset:'+options.top)
}
function drawScene(){
 if(native)return;
 scene(options.scene);
 $('#brand').innerHTML=icon('brand',23)+'<b>Luma Island</b><span>Демо для Windows</span>';
 $('#scenes').innerHTML=['День','Закат','Ночь'].map((t,i)=>ib('scene:'+i,['sun','sunset','moon'][i],t,i===options.scene?'active':'',17)).join('')
}
function remaining(){return data.focusEnd?Math.max(0,Math.ceil((data.focusEnd-Date.now())/1000)):data.remaining}
function updateTop(){
 const d=new Date(),date=d.toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'long'}),time=d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
 let temp=getForecast(),status=temp?`${metIcon(temp.code,temp.day,24)}${temp.temp}°`:`${icon('weather',21)} —°`;
 const clock=`<b>${time}</b><span>${date[0].toUpperCase()+date.slice(1)}</span>`,brief=status;
 const t=remaining();
 const songNow=song(),mini=options.mini&&!!songNow.source&&(external()||playing||position>0);
 island.classList.toggle('mini',mini);
 const mediaFields=['title','artist','source','cover','prev','play','next','playing'];
 const redraw=mini&&(!updateTop.mini||mediaFields.some(k=>songNow[k]!==updateTop.mini[k]));
 updateTop.mini=mini?songNow:null;
 const cap=mini?(redraw?miniPlayer(songNow):updateTop.capsule):`<button data-a="expand" class="idle" title="Открыть Luma · Ctrl + Alt + I">
 <span class="miniCover">${icon(t?'focus':'brand',19)}</span><b>${t?fmt(t):time}</b><i class="line"></i><span class="briefTemp">${status}</span></button>`;
 $('#clock').title=t?'Фокус · '+fmt(t):'Таймер фокуса';
 for(let [key,html] of [['clock',clock],['brief',brief],['capsule',cap]])if(updateTop[key]!==html){$('#'+key).innerHTML=html;updateTop[key]=html}
 if($('#timerLabel'))$('#timerLabel').textContent=t?fmt(t):'Фокус';
 if($('#focusTime'))$('#focusTime').textContent=t?fmt(t):fmt(options.minutes*60);
}
function busy(){
 const el=document.activeElement;
 return !!phoneShare || phoneStarting || dictating || !!pendingId&&page==='assistant' || pressing || !!$('.dialog [data-a="confirm"]') || (!appBlurred && !!el?.matches?.('input:not([type=range]), textarea, select, [contenteditable=true]'))
}
function cancelAuto(){
 clearTimeout(hoverTimer);hoverTimer=undefined
}
function scheduleClose(){
 cancelAuto();
 if(folded||options.pin||!options.autoClose||!canLeave||cursorInside||busy())return;
 hoverTimer=setTimeout(()=>{
  hoverTimer=undefined;
  if(!folded&&!options.pin&&options.autoClose&&!cursorInside&&!busy())fold(true,true)
 },options.delayOut)
}
function pointerHere(){
 if(cursorInside)return;
 cursorInside=true;canLeave=true;cancelAuto();
 if(folded&&options.hover&&!blockHover&&!pressing){
  hoverTimer=setTimeout(()=>{
   hoverTimer=undefined;
   if(cursorInside&&folded&&options.hover&&!blockHover&&!pressing&&!$('#capsule .transport:hover'))fold(false,true)
  },options.delayIn)
 }
}
function pointerAway(){
 if(!cursorInside)return;
 cursorInside=false;blockHover=false;scheduleClose()
}
function fold(s,auto=false){
 cancelAuto();
 if(s===folded)return;
 folded=s;
 if(s){
  // Do not immediately reopen when Esc is pressed above the capsule.
  if(page==='transfer')stopShare();
  dictating=false;
  blockHover=!auto&&cursorInside;canLeave=false;closeMixer();dragSeek=false;
  document.activeElement?.blur();$('.dialog')?.remove();$('#toast').classList.remove('show')
 }else{canLeave=cursorInside||auto;blockHover=false;if(page==='transfer'||page==='assistant')render()}
 island.classList.toggle('small',s);$('#panel').inert=s;$('#capsule').inert=!s;
 $('#capsule').setAttribute('aria-expanded',String(!s));
 if(native){send(s?'closed':'opened');reportRect()}
}
let lastShape='';
function reportRect(){
 if(!native)return;
 const r=island.getBoundingClientRect();
 const shape=[r.x,r.y,r.width,r.height,Math.min(parseFloat(getComputedStyle(island).borderTopLeftRadius),r.height/2)].map(v=>Math.max(0,Math.round(v*devicePixelRatio))).join(',');
 if(shape!==lastShape){lastShape=shape;send('rect:'+shape)}
}
function show(dialog){
 $('.dialog')?.remove();
 ui.insertAdjacentHTML('beforeend',`<div class="dialog enter" role="dialog" aria-modal="true">${dialog}${ib('dismiss','close','Закрыть')}</div>`);
 $('.dialog button')?.focus({preventScroll:true})
}
function ask(label,body,ok,confirm='Удалить'){
 show(`<h2>${label}</h2><p>${body}</p><div class="cluster">${btn('dismiss','Отмена')}${btn('confirm',confirm,'','primary')}</div>`);
 $('.dialog [data-a="confirm"]').onclick=e=>{e.stopPropagation();$('.dialog').remove();ok()};
}
function render(next=page,animate=false){
 closeMixer();dragSeek=false;
 if(page==='transfer'&&next!==page)stopShare();
 if(next!=='assistant')dictating=false;
 if(next!=='home')large=false;
 if(next!==page){animate=true;noteId=edTask=query='';cityMatches=[];$('#toast').classList.remove('show')}
 page=next;
 $('#gear').classList.toggle('selected',page==='settings'||page==='models');
 $('#phone').classList.toggle('selected',page==='transfer');
 $('nav').innerHTML=pages.map(([id,t],i)=>`<button data-a="page:${id}" title="${t} · Alt + ${i+1}" aria-label="${t}" class="${id===page?'active':''}" aria-current="${id===page?'page':'false'}">${icon(id,id==='weather'?24:id==='assistant'?23:19)}${id==='weather'?'':t}</button>`).join('');
 const view=({home,settings,tasks,clip,text:editor,notes,weather,assistant,models:modelSettings,transfer:receiveFiles})[page]();
 ui.innerHTML='<div class="view '+(animate?'enter ':'')+(page==='weather'?'weatherPage':'')+'">'+view+'</div>';
 if(page==='tasks')renderTasks();
 if(page==='clip')renderClips();
 if(page==='text')count();
 if(page==='notes'&&!noteId)renderNotes();
 if(page==='home'){volumeUI();devicesUI()}
 updateTop()
}
let radioState={wifi:native?-1:1,bt:native?-1:1}, radioPending={},brightness=native?-1:68;
let holdLight=0,lightTimer,holdApp=0,appTimer,mixer={device:'',apps:[]},audioReady=!native;
function home(){
 const card=(k,t)=>`<button class="tile" data-a="radio:${k}" id="${k}" role="switch">
 <span class="tileTop">${icon(k,22)}<i></i></span><span>${t}</span><small></small></button>`;
 return `<div class="dash ${large?'detail':''}"><div id="music" style="display:contents">${renderMusic()}</div>
 ${large?'':`<div class="quick">${card('wifi','Wi-Fi')}${card('bt','Bluetooth')}
 <div class="brightness"><div class="cluster">${icon('sun',19)}Яркость<span class="space"></span><span id="lightLevel"></span></div>
 ${range('brightness','Яркость дисплея',Math.max(0,brightness),100)}</div></div>`}</div>
 <div class="volume">${ib('mute',muted||volume===0?'mute':'vol','Выключить или включить звук','',20)}${range('volume',native?'Громкость Windows':'Громкость Luma Radio',muted?0:volume,100)}<span id="level"></span><i class="line"></i>${ib('mixer','sound','Микшер громкости')}</div>`
}
function volumeUI(){
 if(!$('#volume'))return;
 const value=muted?0:volume;
 for(const id of ['volume','mixMaster']){
  const el=$('#'+id);if(!el)continue;
  el.disabled=!audioReady;el.value=audioReady?value:0;el.style.setProperty('--val',el.value+'%');
  $('#'+(id==='volume'?'level':'mixLevel')).textContent=audioReady?value+'%':'—'
 }
 const mute=$('[data-a=mute]');mute.disabled=!audioReady;mute.innerHTML=icon(value&&audioReady?'vol':'mute',20)
}
function devicesUI(){
 for(const key of ['wifi','bt']){
  const tile=$('#'+key);if(!tile)continue;
  const n=radioState[key],pending=!!radioPending[key];
  tile.classList.toggle('on',n===1);tile.disabled=n<0||pending;
  tile.setAttribute('aria-checked',String(n===1));
  tile.querySelector('small').textContent=pending?'Меняю…':n<0?'Недоступно':n?'Вкл.':'Выкл.';
  tile.title=n<0?'Нет доступного модуля':(n?'Выключить ':'Включить ')+(key==='wifi'?'Wi-Fi':'Bluetooth')
 }
 const el=$('#brightness');if(!el)return;
 el.disabled=brightness<0;el.value=Math.max(0,brightness);el.style.setProperty('--val',el.value+'%');
 $('#lightLevel').textContent=brightness<0?'Нет доступа':brightness+'%';
 el.parentElement.title=brightness<0?'Экран не поддерживает регулировку. Для внешнего монитора проверьте DDC/CI.':'Яркость экрана'
}
function toggleRadio(key){
 if(radioState[key]<0||radioPending[key])return;
 const value=1-radioState[key];
 if(native){
  radioPending[key]=setTimeout(()=>{delete radioPending[key];devicesUI()},10000);
  send(key+':'+value)
 }else radioState[key]=value;
 devicesUI()
}
function mixerUI(){
 const list=$('#mixList');if(!list||Date.now()<holdApp)return;
 $('#outputName').textContent=native?(mixer.device||(audioReady?'Основное устройство':'Нет доступного устройства')):'Демо · Luma Radio';
 const rows=mixer.apps.map(app=>`<label class="mixRow"><span class="ellipsis" title="${esc(app.name)}">${esc(app.name)}</span>
 ${range('app-'+app.id,esc(app.name),app.level,100)}<span>${app.level}%</span></label>`).join('');
 const html=rows||`<div class="muted">${native?'Здесь появятся приложения, которые воспроизводят звук':'В Windows здесь можно менять звук каждого приложения.'}</div>`;
 if(list.dataset.rows!==html&&!list.contains(document.activeElement)){list.innerHTML=html;list.dataset.rows=html}
}
function showMixer(){
 show(`<h2>Микшер громкости</h2><div class="ellipsis" id="outputName"></div>
 <label class="mixRow"><b>Общая громкость</b>${range('mixMaster','Общая громкость',volume,100)}<span id="mixLevel"></span></label>
 <div class="scroll" id="mixList"></div>`);
 send('mixer:1');volumeUI();mixerUI()
}
function closeMixer(){if($('#mixList'))send('mixer:0')}

function timerDialog(){
 const t=remaining();
 show(`<h2>Таймер фокуса</h2><div class="bigTime" id="focusTime">${fmt(t||options.minutes*60)}</div>
 <div class="cluster">${[1,15,25,45,60].map(n=>btn('minutes:'+n,n+' мин','','filter '+(n===options.minutes?'chosen':''))).join('')}</div>
 <div class="cluster">${t?btn('reset','Сбросить','reload'):''}${btn('timer',data.focusEnd?'Пауза':t?'Продолжить':'Начать',data.focusEnd?'pause':'play','primary')}</div>`)
}
function checkTimer(){
 if(data.focusEnd&&Date.now()>=data.focusEnd){
  data.focusEnd=data.remaining=0;save();
  if($('#focusTime'))$('.dialog').remove();
  $('.focused')?.classList.remove('focused');send('timerDone');
  if(folded&&!native)fold(false);toast('Время вышло. Сделайте перерыв!');
 }
}
function settings(){
 const pick=(key,label,values)=>`<div class="setrow"><span>${label}</span><select id="${key}" aria-label="${label}">${values.map(([v,t])=>`<option value="${v}" ${options[key]===v?'selected':''}>${t}</option>`).join('')}</select></div>`;
 const wait=(key,label,values)=>pick(key,label,values.map(v=>[v,v?v+' мс':'Сразу']));
 const sw=(key,label)=>`<div class="setrow"><span>${label}</span><button class="switch ${options[key]?'on':''}" data-a="opt:${key}" role="switch" aria-label="${label}" aria-checked="${options[key]}"></button></div>`;
 return `<div class="toolbar"><h2>Настройки</h2><span class="space"></span><span class="muted">Luma · Ctrl + Alt + I</span>${native?btn('quit','Выход'):''}</div>
 <div class="scroll settingsList">
 <div class="setrow"><span>Автозапуск с Windows</span><button class="switch ${startupEnabled?'on':''}" data-a="startup" role="switch" aria-label="Автозапуск с Windows" aria-checked="${startupEnabled}"></button></div>
 <div class="setrow"><span>Модели и голос</span>${btn('models',esc(modes[options.provider]),'assistant')}</div>
 <div class="setrow"><span>Приём с телефона</span>${btn('share','QR-код','phone')}</div>
 <div class="setrow"><span>Цвет акцента</span><div class="swatches">${tones.map(([name,color],i)=>`<button class="swatch ${options.tone===i?'chosen':''}" title="${name}" aria-label="${name}" style="--tone:${color}" data-a="tone:${i}">${options.tone===i?icon('check',15):''}</button>`).join('')}</div></div>
 ${sw('hover','Раскрывать при наведении')}${sw('autoClose','Сворачивать при уходе курсора')}
 ${sw('pin','Закрепить открытым')}${sw('mini','Мини-плеер в капсуле')}
 ${options.hover?wait('delayIn','Задержка открытия',[0,80,160,250,400,600]):''}
 ${options.autoClose?wait('delayOut','Задержка сворачивания',[160,300,480,750,1000,1500,2500]):''}
 ${sw('motion','Плавные анимации')}
 ${options.motion?pick('motionSpeed','Скорость анимаций',[[.7,'Быстрее'],[1,'Обычная'],[1.35,'Медленнее']]):''}
 <div class="setrow"><span>Отступ сверху</span><select id="topOffset" aria-label="Отступ сверху">${[0,6,12,24,40,64].map(n=>`<option value="${n}" ${options.top===n?'selected':''}>${n} пикс.</option>`).join('')}</select></div>
 ${native?sw('system','Музыка из Windows'):''}
 <div class="setrow"><span>Город для погоды</span>${btn('forecast',esc(data.city.name.slice(0,20)),'weather')}</div>
 </div>`
}
function tasks(){
 return `<div class="toolbar"><h2>Задачи</h2><span id="taskCount" class="muted"></span><span class="space"></span>
 ${[['all','Все'],['open','В работе'],['done','Готово']].map(([k,v])=>btn('filter:'+k,v,'','filter '+(filter===k?'chosen':''))).join('')}</div>
 <form id="taskForm" class="cluster"><input id="taskInput" autocomplete="off" maxlength="160" placeholder="Что нужно сделать?" aria-label="Задача" required value="${esc(data.tasks.find(t=>t.id===edTask)?.title)}"><button class="primary" type="submit">${icon(edTask?'check':'plus',17)}${edTask?'Сохранить':'Добавить'}</button>${edTask?ib('cancelEdit','close','Отменить'):''}</form>
 <div id="taskRows" class="scroll"></div>`
}
function renderTasks(){
 const list=data.tasks.filter(t=>filter==='all'||(filter==='done')===t.done).sort((a,b)=>a.done-b.done||b.flag-a.flag);
 $('#taskCount').textContent=data.tasks.filter(t=>t.done).length+' / '+data.tasks.length;
 $('#taskRows').innerHTML=list.map(t=>`<div class="row ${t.done?'done':''}"><button role="checkbox" aria-label="Готово · ${esc(t.title)}" aria-checked="${t.done}" data-a="check:${t.id}" class="iBtn"><span class="checkcircle">${t.done?icon('check',13):''}</span></button><button class="titleBtn" data-a="edit:${t.id}" title="Изменить · ${esc(t.title)}">${esc(t.title)}</button>${ib('flag:'+t.id,'star','Важная задача','flag '+(t.flag?'selected':''),16)}${ib('remove:'+t.id,'close','Удалить задачу','',16)}</div>`).join('')||empty('tasks',filter==='done'?'Завершённых задач пока нет':filter==='open'?'Все задачи выполнены':'Добавьте первую задачу')
}
function clip(){
 return `<div class="toolbar"><h2>Буфер обмена</h2><span class="space"></span>${ib('clearClips','clear','Очистить список')}${btn('paste','Вставить','clip','primary')}</div>
 <div class="cluster"><input id="clipInput" value="${esc(query)}" autocomplete="off" aria-label="Поиск по фрагментам" placeholder="Найти фрагмент или вставить через Ctrl + V"></div>
 <div id="clipRows" class="scroll"></div><span class="muted">Только добавленный вручную текст · до закрытия</span>`
}
function renderClips(){
 const rows=clips.filter(c=>c.body.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.pin-a.pin);
 $('#clipRows').innerHTML=rows.map(c=>`<div class="row">${ib('copyClip:'+c.id,'copy','Копировать')}<button class="titleBtn" title="Открыть в редакторе" data-a="openClip:${c.id}">${esc(c.body.slice(0,120))}</button>${ib('pinClip:'+c.id,'pin','Закрепить фрагмент',c.pin?'selected':'',16)}${ib('delClip:'+c.id,'close','Удалить фрагмент','',16)}</div>`).join('')||empty('clip',query?'Ничего не найдено':'Нажмите «Вставить» или Ctrl + V')
}
function addClip(body){
 if(!body?.trim()){toast('В буфере нет текста');return}
 if(body.length>100000){toast('Максимум 100 000 символов');return}
 const found=clips.find(c=>c.body===body);
 if(found)clips.splice(clips.indexOf(found),1);
 if(clips.length>=30){
  const old=clips.slice().reverse().find(c=>!c.pin);if(!old){toast('Открепите один из 30 фрагментов');return}
  clips.splice(clips.indexOf(old),1);
 }
 clips.unshift(found||{body,id:fresh(),pin:false});query='';
 if(page==='clip'){$('#clipInput').value='';renderClips()}
}
async function paste(){
 if(native){send('readClip');return}
 try{receiveText(await navigator.clipboard.readText())}
 catch{(page==='clip'?$('#clipInput'):$('#draft'))?.focus();toast('Вставьте текст сочетанием Ctrl + V')}
}
function receiveText(body){
 if(page==='clip')addClip(body);
 if(page==='text'){
  const el=$('#draft');
  if(!body||body.length+el.value.length-(el.selectionEnd-el.selectionStart)>100000){toast('Нужен текст до 100 000 символов');return}
  remember();el.setRangeText(body,el.selectionStart,el.selectionEnd,'end');updateDraft();el.focus()
 }
}
async function copy(body){
 if(!body){toast('Нет текста для копирования');return}
 if(native){send('writeClip:'+body);return}
 try{await navigator.clipboard.writeText(body);toast('Скопировано')}
 catch{
  const area=document.createElement('textarea');area.value=body;area.style.position='fixed';document.body.appendChild(area);area.select();
  let ok=false;try{ok=document.execCommand('copy')}catch{}area.remove();toast(ok?'Скопировано':'Выделите текст и нажмите Ctrl + C')
 }
}
function editor(){
 return `<div class="toolbar"><h2>Текст</h2><span id="counts" class="muted"></span><span class="space"></span>${ib('undo','undo','Отменить преобразование')}${ib('erase','clear','Очистить')}${ib('paste','clip','Вставить')}${btn('copy','Копировать','copy','primary')}</div>
 <div class="pane"><textarea id="draft" maxlength="100000" placeholder="Введите или вставьте текст…" aria-label="Текст">${esc(data.draft)}</textarea>
 <div class="tools">${[['upper','АБВ'],['lower','абв'],['sentence','Аа'],['clean','Пробелы'],['layout','RU ⇄ EN']].map(([id,label])=>btn('transform:'+id,label)).join('')}<span class="space"></span>${ib('saveNote','notes','Сохранить как заметку')}</div></div>`
}
function count(){
 const s=$('#draft').value;$('#counts').textContent=Array.from(s).length+' зн. · '+(s.trim()?s.trim().split(/\s+/).length:0)+' сл.';
 $('[data-a=undo]').disabled=!undos.length
}
function remember(){if(undos.at(-1)!==data.draft)undos.push(data.draft);if(undos.length>10)undos.shift()}
function updateDraft(){data.draft=$('#draft').value;count();save()}
function transform(type){
 const el=$('#draft'),from=el.selectionStart,to=el.selectionEnd,part=from!==to;
 const en="`qwertyuiop[]asdfghjkl;'zxcvbnm,.",ru='ёйцукенгшщзхъфывапролджэячсмитьбю';
 const map=s=>{
  const [a,b]=/[а-яё]/i.test(s)?[ru,en]:[en,ru];
  return Array.from(s,c=>{let i=a.indexOf(c.toLowerCase());return i===-1?c:c!==c.toLowerCase()?b[i].toUpperCase():b[i]}).join('')
 };
 const f={upper:s=>s.toUpperCase(),lower:s=>s.toLowerCase(),clean:s=>s.replace(/[^\S\n]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim(),sentence:s=>s.toLowerCase().replace(/(^|[.!?]\s+|\n+)\p{L}/gu,c=>c.toUpperCase()),layout:map};
 remember();el.setRangeText(f[type](part?el.value.slice(from,to):el.value),part?from:0,part?to:el.value.length,part?'select':'end');updateDraft();el.focus()
}
function notes(){
 const note=data.notes.find(n=>n.id===noteId);
 if(note)return `<div class="toolbar">${ib('back','back','Все заметки')}<input class="noteTitle" id="noteTitle" maxlength="100" placeholder="Название" aria-label="Название" value="${esc(note.title)}">${ib('copyNote','copy','Копировать')}${ib('delNote','clear','Удалить заметку','danger')}</div>
 <div class="pane"><textarea maxlength="100000" id="noteBody" placeholder="Начните писать…" aria-label="Текст заметки">${esc(note.body)}</textarea><span class="muted" id="saved">${canSave?'Сохраняется на этом устройстве':'Хранилище недоступно'}</span></div>`;
 return `<div class="toolbar"><h2>Заметки</h2><input placeholder="Поиск" id="noteQuery" value="${esc(query)}" aria-label="Поиск заметок">${btn('newNote','Создать','plus','primary')}</div><div class="scroll" id="noteRows"></div>`
}
function renderNotes(){
 const notes=data.notes.filter(n=>(n.title+' '+n.body).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.date-a.date);
 $('#noteRows').innerHTML=notes.length?`<div class="notesGrid">${notes.map(n=>`<button data-a="note:${n.id}" class="note"><b class="ellipsis">${esc(n.title||'Без названия')}</b><span class="muted ellipsis">${esc(n.body.slice(0,100)||'Пустая заметка')}</span><time>${new Date(n.date).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</time></button>`).join('')}</div>`:empty('notes',query?'Ничего не найдено':'Создайте первую заметку')
}
function createNote(body=''){
 const n={id:fresh(),title:body?body.split('\n')[0].slice(0,44):'',body,date:Date.now()};
 data.notes.unshift(n);save();if(page!=='notes')render('notes');noteId=n.id;query='';render();$(body?'#noteBody':'#noteTitle').focus()
}
let forecastMode='day';
const demoWeather={demo:true,code:2,temp:-4,day:true,feel:-7,wind:3,humid:76,days:[[-3,-7,2],[-2,-5,71],[-5,-10,3],[-7,-11,1],[-6,-9,2],[-4,-8,0],[-1,-5,71]].map(([high,low,code],i)=>({high,low,code,label:i?new Date(Date.now()+86400000*i).toLocaleDateString('ru-RU',{weekday:'short'}):'Сегодня'})),
 hours:[[-4,2],[-3,1],[-4,3],[-6,71],[-7,1],[-6,3]].map(([temp,code],i)=>({hour:[9,13,17,21,1,5][i],temp,code,day:i<3}))};
function getForecast(){return data.weather||(!native&&data.city.name==='Москва'?demoWeather:null)}
const condition=c=>c===0?'Ясно':c===1?'Малооблачно':c===2?'Переменная облачность':c===3?'Пасмурно':c<50?'Туман':c<60?'Морось':c<70?'Дождь':c<80?'Снег':c<83?'Ливень':c<90?'Снегопад':'Гроза';
function forecastBoard(w){
 const week=forecastMode==='week',list=week?w.days:w.hours;
 const range=w.days[0]||{};
 const hero=`<div class="tempHero ${w.day?'daylight':'nightlight'}">
 <div class="tempNow"><strong>${w.temp}°</strong>${metIcon(w.code,w.day,46)}</div>
 <b>${condition(w.code)}</b><span>Ощущается как ${w.feel}°</span>
 <div class="hiLow">↑ ${range.high}°　↓ ${range.low}°</div></div>`;
 const items=list?.length?list.map((d,i)=>`<div class="skySlot" title="${condition(d.code)}"><span>${week?(i?esc(d.label):'Сег.'):String(d.hour).padStart(2,'0')+':00'}</span>
 ${metIcon(d.code,week||d.day,24)}<b>${week?d.high:d.temp}°</b>${week?`<small>${d.low}°</small>`:''}</div>`).join(''):'<span class="muted">Обновите прогноз</span>';
 return `<div class="weatherGrid">${hero}<div class="outlook">
 <div class="air"><span>${week?'7 дней':'Ближайшие 24 часа'}</span><span>${w.wind} м/с　·　${w.humid}%</span></div>
 <div class="skyLine">${items}</div></div></div>`
}
function weather(){
 const w=getForecast(),city=esc(data.city.name);
 const search=`<div class="toolbar skyTools"><form id="cityForm" class="cluster">
 <input id="city" aria-label="Город" placeholder="${city}" maxlength="70" minlength="2" required value="${esc(query)}">
 <button class="iBtn" type="submit" title="Найти город" aria-label="Найти город">${icon('search',17)}</button></form>
 <div class="segment">${[['day','День'],['week','Неделя']].map(([key,title])=>`<button class="${forecastMode===key?'chosen':''}" data-a="forecastMode:${key}">${title}</button>`).join('')}</div>
 ${ib('reload','reload','Обновить погоду')}</div>`;
 if(cityMatches.length)return search+'<div class="scroll">'+cityMatches.map((c,i)=>`<div class="row"><button class="titleBtn" data-a="city:${i}">${esc([c.name,c.admin1,c.country].filter(Boolean).join(', '))}</button></div>`).join('')+'</div>';
 const body=w?forecastBoard(w):empty('weather',loading?'Получаем прогноз…':'Прогноз недоступен. Проверьте сеть и обновите.');
 return search+body+`<div class="source"><span>${loading?'Обновление…':w?.demo?'Пример · нажмите ↻ для загрузки':w?'Обновлено '+new Date(w.time).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):''}${weatherErr?' · '+esc(weatherErr):''}</span><button data-a="attribution">Open-Meteo ↗</button></div>`
}
async function request(url){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),9000);
 try{
  const res=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error();return await res.json();
 }finally{clearTimeout(timeout)}
}
async function findCity(q){
 const call=++forecastSeq;weatherErr='';loading=true;query=q;cityMatches=[];
 if(page==='weather')render();
 try{
  const {results}=await request('https://geocoding-api.open-meteo.com/v1/search?language=ru&count=6&name='+encodeURIComponent(q));
  if(call!==forecastSeq)return;
  cityMatches=results||[];if(!cityMatches.length)toast('Город не найден')
 }catch{if(call===forecastSeq)toast('Проверьте интернет и повторите поиск')}
 finally{if(call===forecastSeq){loading=false;if(page==='weather'&&!$('.dialog'))render()}}
}
async function refresh(city=data.city,automatic=false){
 const call=++forecastSeq;
 lastWeatherTry=Date.now();loading=true;weatherErr='';cityMatches=[];if(!automatic)query='';
 if(!automatic&&page==='weather')render();
 try{
  const result=await request('https://api.open-meteo.com/v1/forecast?latitude='+encodeURIComponent(city.lat)+'&longitude='+encodeURIComponent(city.lon)+'&current=temperature_2m,apparent_temperature,is_day,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&hourly=temperature_2m,weather_code,is_day&wind_speed_unit=ms&timezone=auto&forecast_days=7');
  if(call!==forecastSeq)return;
  const {current:c,daily:d}=result;
  const days=d.time.slice(0,7).map((dt,i)=>({label:i?new Date(dt+'T12:00:00').toLocaleDateString('ru-RU',{weekday:'short'}):'Сегодня',high:Math.round(d.temperature_2m_max[i]),low:Math.round(d.temperature_2m_min[i]),code:d.weather_code[i]}));
  if(!Number.isFinite(c.temperature_2m)||days.length!==7)throw Error();
  const h=result.hourly,start=h.time.findIndex(dt=>dt.slice(0,13)===c.time.slice(0,13));
  if(start<0)throw Error();
  const hours=Array.from({length:6},(_,j)=>start+4*j).map(i=>({hour:Number(h.time[i].slice(11,13)),temp:Math.round(h.temperature_2m[i]),day:!!h.is_day[i],code:h.weather_code[i]}));
  data.weather={hours,temp:Math.round(c.temperature_2m),feel:Math.round(c.apparent_temperature),day:!!c.is_day,code:c.weather_code,wind:Math.round(c.wind_speed_10m),humid:c.relative_humidity_2m,days,time:Date.now()};
  data.city=city;save()
 }catch{
  if(call!==forecastSeq)return;
  weatherErr='Нет связи';if(!automatic)toast('Не удалось получить прогноз. Проверьте интернет.')
 }finally{
  if(call===forecastSeq){loading=false;updateTop();if(page==='weather'&&!$('.dialog')&&document.activeElement?.id!=='city')render()}
 }
}
function maybeRefresh(){if(native&&!loading&&page!=='weather'&&Date.now()-Math.max(lastWeatherTry,data.weather?.time||0)>1800000)refresh(data.city,true)}
function act(a,k){
 const task=data.tasks.find(t=>t.id===k),clip=clips.find(c=>c.id===k),note=data.notes.find(n=>n.id===noteId);
 switch(a){
 case 'page':large=false;if(k===page){noteId=edTask=query='';cityMatches=[]}render(k);break;
 case 'scene':options.scene=+k;save();drawScene();break;
 case 'fold':fold(true);break;
 case 'pin':options.pin=!options.pin;tune();save();if(page==='settings')render();toast(options.pin?'Островок закреплён':'Островок откреплён');break;
 case 'forecast':render('weather');break;
 case 'time':timerDialog();break;
 case 'expand':if(page!=='home'&&island.classList.contains('mini'))render('home');fold(false);break;
 case 'large':large=!large;render('home',true);break;
 case 'pick':chooseSource(k);break;
 case 'radio':toggleRadio(k);break;
 case 'mixer':showMixer();break;
 case 'dismiss':closeMixer();$('.dialog')?.remove();break;
 case 'play':case 'prev':case 'next':case 'source':case 'repeat':case 'shuffle':case 'back10':case 'forward10':musicCommand(a);break;
 case 'mute':if(native){send('mute')}else{if(volume===0){volume=48;muted=false}else muted=!muted;adjustSound();volumeUI()}break;
 case 'focus':timerDialog();break;
 case 'minutes':options.minutes=+k;data.focusEnd=data.remaining=0;save();render();timerDialog();break;
 case 'reset':data.focusEnd=data.remaining=0;save();render();break;
 case 'timer':
  if(data.focusEnd){data.remaining=remaining();data.focusEnd=0}
  else{data.focusEnd=Date.now()+1000*(data.remaining||options.minutes*60);data.remaining=0}
  save();render();break;
 case 'filter':filter=k;render();break;
 case 'check':case 'flag':task[a==='flag'?'flag':'done']=!task[a==='flag'?'flag':'done'];save();renderTasks();break;
 case 'remove':ask('Удалить задачу?',esc(task.title.slice(0,70)),()=>{data.tasks=data.tasks.filter(t=>t!==task);if(edTask===k)edTask='';save();render()});break;
 case 'cancelEdit':case 'edit':edTask=k||'';render();$('#taskInput').focus();break;
 case 'paste':paste();break;
 case 'copyClip':copy(clip.body);break;
 case 'openClip':{
  const insert=()=>{remember();data.draft=clip.body;save();render('text')};
  if(data.draft&&data.draft!==clip.body)ask('Заменить черновик?','Предыдущий текст можно вернуть кнопкой отмены.',insert,'Заменить');else insert();break
 }
 case 'pinClip':clip.pin=!clip.pin;renderClips();break;
 case 'delClip':clips.splice(clips.indexOf(clip),1);renderClips();break;
 case 'clearClips':if(clips.some(c=>!c.pin))ask('Очистить список?','Закреплённые фрагменты останутся. Системный буфер не изменится.',()=>{clips=clips.filter(c=>c.pin);renderClips()},'Очистить');else toast('Нет незакреплённых фрагментов');break;
 case 'copy':copy(data.draft);break;
 case 'erase':case 'undo':if(a==='erase')remember();$('#draft').value=a==='erase'?'':undos.pop()||'';updateDraft();break;
 case 'transform':transform(k);break;
 case 'saveNote':if(!data.draft.trim())toast('Сначала введите текст');else createNote(data.draft);break;
 case 'note':noteId=k;render();break;
 case 'back':noteId='';render();break;
 case 'newNote':createNote();break;
 case 'copyNote':copy([note.title,note.body].filter(Boolean).join('\n'));break;
 case 'delNote':ask('Удалить заметку?','Восстановить её не получится.',()=>{data.notes=data.notes.filter(n=>n!==note);noteId='';save();render()});break;
 case 'city':{const c=cityMatches[+k];refresh({name:c.name,lat:c.latitude,lon:c.longitude});break}
 case 'reload':refresh();break;
 case 'attribution':if(native)send('attribution');else window.open('https://open-meteo.com/','_blank','noopener,noreferrer');break;
 case 'opt':case 'tone':{
  const pos=$('.settingsList').scrollTop;
  if(a==='opt'){options[k]=!options[k];if(k==='system'){stopMusic();refreshMusic()}}else options.tone=+k;
  save();tune();render();$('.settingsList').scrollTop=pos;break
 }
 case 'quit':send('quit');break;
 default:toolAction(a,k);
 }
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button');
 if(!island.contains(e.target)){
  if(!options.pin&&!e.target.closest('footer'))fold(true);if(!button)return
 }
 if(Date.now()<skipClickUntil&&button?.closest('.song')){e.preventDefault();return}
 if(!button?.dataset.a)return;
 e.preventDefault();act(...button.dataset.a.split(':'))
});
document.addEventListener('submit',e=>{
 e.preventDefault();const kind=e.target.id;
 if(kind==='taskForm'){
  const title=$('#taskInput').value.trim();if(!title)return;
  if(edTask){data.tasks.find(t=>t.id===edTask).title=title;edTask=''}
  else{data.tasks.unshift({id:fresh(),title,flag:false,done:false});if(filter==='done')filter='all'}
  save();render();$('#taskInput').focus();
 }else if(kind==='askForm')runQuestion();
 else if(kind==='keyForm'){
  if(!native){toast('Ключ можно добавить в версии Windows');return}
  const input=$('#apiKey');if(input.value.trim()){send('key:'+input.value.trim());input.value=''}
 }else if(kind==='cityForm'){
  const q=$('#city').value.trim();if(q.length>=2)findCity(q)
 }
});
document.addEventListener('input',e=>{
 const el=e.target,v=el.value;
 if(el.id.startsWith('app-')){
  el.style.setProperty('--val',v+'%');el.nextElementSibling.textContent=v+'%';
  holdApp=Date.now()+450;
  clearTimeout(appTimer);appTimer=setTimeout(()=>send('app:'+el.id.slice(4)+':'+v),60);return
 }
 switch(el.id){
  case 'mixMaster':case 'volume':volume=+v;muted=false;holdVolume=Date.now()+320;if(native)send('volume:'+v);else adjustSound();volumeUI();break;
  case 'brightness':
   brightness=+v;devicesUI();holdLight=Date.now()+500;
   clearTimeout(lightTimer);lightTimer=setTimeout(()=>send('light:'+v),90);break;
  case 'seek':
   dragSeek=true;el.style.setProperty('--val',v/el.max*100+'%');$('#elapsed').textContent=fmt(+v);break;
  case 'question':promptText=v;break;
  case 'provider':options.provider=v;useModel=v!=='web';save();render();break;
  case 'modelId':options[options.provider==='local'?'ollama':'paid']=v.trim();save();break;
  case 'voiceMode':options.voiceMode=v;save();send('say:stop');break;
  case 'draft':updateDraft();break;
  case 'clipInput':query=v;renderClips();break;
  case 'noteQuery':query=v;renderNotes();break;
  case 'city':query=v;break;
  case 'noteTitle':case 'noteBody':{
   const n=data.notes.find(n=>n.id===noteId);
   n[el.id==='noteTitle'?'title':'body']=v;n.date=Date.now();save();$('#saved').textContent=canSave?'Сохранено на этом устройстве':'Не удалось сохранить';break
  }
  case 'motionSpeed':case 'delayIn':case 'delayOut':options[el.id]=+v;save();tune();break;
  case 'topOffset':options.top=+v;if(!native)options.demoOffset=+v;save();tune();break;
 }
});
document.addEventListener('change',e=>{
 if(e.target.id==='seek')seekTo(+e.target.value);
 if(e.target.tagName==='SELECT')e.target.blur()
});
document.addEventListener('paste',e=>{
 if(!folded&&page==='clip'&&!$('.dialog')){e.preventDefault();addClip(e.clipboardData.getData('text/plain'))}
});
document.addEventListener('keydown',e=>{
 if(e.ctrlKey&&e.altKey&&e.code==='KeyI'){e.preventDefault();fold(!folded);return}
 if(e.key==='Escape'){
  if($('.dialog')){closeMixer();$('.dialog').remove()}
  else if(page==='models')render('settings');
  else if(page==='transfer')render('home');
  else if(large&&!folded){large=false;render()}
  else if(noteId){noteId='';render()}
  else if(edTask){edTask='';render()}
  else if(cityMatches.length){cityMatches=[];render()}
  else fold(true);return
 }
 if(e.altKey&&!e.ctrlKey&&pages[+e.key-1]){e.preventDefault();fold(false);render(pages[+e.key-1][0])}
 if(e.key==='Tab'&&$('.dialog')){
  const btns=[...$('.dialog').querySelectorAll('button:not(:disabled),input:not(:disabled)')],i=btns.indexOf(document.activeElement);
  e.preventDefault();btns[(i+(e.shiftKey?-1:1)+btns.length)%btns.length].focus()
 }
});
island.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen')pointerHere()});
island.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')pointerAway()});
island.addEventListener('pointerdown',()=>{pressing=true;cancelAuto()});
function releasePointer(){
 if(!pressing)return;
 pressing=false;
 if(!cursorInside)scheduleClose()
}
document.addEventListener('pointerup',releasePointer,true);
document.addEventListener('pointercancel',releasePointer,true);
document.addEventListener('focusin',()=>{if(!folded&&busy())cancelAuto()});
document.addEventListener('focusout',()=>{if(!folded&&!cursorInside)setTimeout(scheduleClose,0)});
window.addEventListener('focus',()=>{appBlurred=false;if(busy())cancelAuto()});
function deactivate(){
 appBlurred=true;pressing=false;
 if(!folded&&!cursorInside){canLeave=true;scheduleClose()}
}
window.addEventListener('blur',deactivate);
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(native)reportRect();else drawScene()},130)});
if(native){
 window.chrome.webview.addEventListener('message',e=>{
  const msg=e.data;toolMessage(msg);
  if(msg==='toggle')fold(!folded);
  if(msg==='open')fold(false);
  if(msg==='hide')deactivate();
  if(msg==='active')appBlurred=false;
  if(msg==='inside')pointerHere();
  if(msg==='outside')pointerAway();
  if(msg==='released')releasePointer();
  if(msg==='settings'){fold(false);render('settings')}
  if(msg==='size'){lastShape='';reportRect()}
  if(msg.startsWith('clipboard:'))receiveText(msg.slice(10));
  if(msg.startsWith('info:'))toast(msg.slice(5));
  if(msg.startsWith('media:'))receiveMedia(JSON.parse(msg.slice(6)));
  if(msg.startsWith('radios:')){
   const [,wifi,bt]=msg.split(':');radioState={wifi:+wifi,bt:+bt};
   for(const k of Object.keys(radioPending))clearTimeout(radioPending[k]);
   radioPending={};devicesUI()
  }
  if(msg.startsWith('light:')&&(msg==='light:-1'||Date.now()>holdLight)){brightness=+msg.slice(6);devicesUI()}
  if(msg.startsWith('mixer:')){mixer=JSON.parse(msg.slice(6));mixerUI()}
  if(msg.startsWith('sound:')&&(msg.startsWith('sound:-1:')||Date.now()>holdVolume)){
   const parts=msg.split(':');audioReady=+parts[1]>=0;volume=Math.max(0,+parts[1]);muted=parts[2]==='1';volumeUI();
   if(!audioReady){mixer={device:'',apps:[]};mixerUI()}
  }
 });
 new ResizeObserver(reportRect).observe(island);
 island.addEventListener('transitionend',reportRect);
}
$('#gear').innerHTML=icon('settings',18);$('#phone').innerHTML=icon('phone',18);$('#pin').innerHTML=icon('pin',17);$('#fold').innerHTML=icon('up',18);$('#capsule').inert=true;
tune();drawScene();render('home');
if(!options.pin){
 island.classList.add('starting');fold(true,true);
 void island.offsetWidth;
 island.classList.remove('starting')
}
reportRect();send('ready');
if(!canSave)toast('Хранилище недоступно. Данные останутся до закрытия.')
maybeRefresh();
setInterval(()=>{
 checkTimer();updateTop();
 if(phoneShare&&$('#expires'))$('#expires').textContent=fmt(Math.max(0,Math.ceil((phoneShare.expires-Date.now())/1000)))
},1000);
setInterval(()=>{if(!folded&&(external()?session.playing:playing))tickMusic()},300);
setInterval(maybeRefresh,60000);
