// UI state that must not be persisted in localStorage (conversation, pairing link, key status).
let startupEnabled=false,hasKey=false,dictating=false;
let phoneShare=null,phoneIndex=0,phoneStarting=false,phoneRetry=false,phoneError=false;
let promptText='',response={},pendingId='',sentQuestion='',useModel=false;
const modes={web:'Веб-поиск',local:'Ollama',free:'OpenRouter Free',paid:'OpenRouter'};
function assistant(){
 const mode=options.provider||'web',ai=useModel&&mode!=='web';
 const head=`<div class="toolbar aiTools">
 <div class="segment"><button data-a="mode:web" class="${!ai?'chosen':''}">Поиск</button><button data-a="mode:ai" class="${ai?'chosen':''}">${icon('assistant',15)} Нейросеть</button></div>
 <span class="space"></span><button class="modelName" data-a="models" title="Выбрать модель и голос"><span class="ellipsis">${esc(ai?modes[mode]:'Модели и голос')}</span>${icon('chevron',14)}</button></div>`;
 const search=`<form id="askForm" class="prompt">${icon('search',18)}
 <input id="question" autocomplete="off" maxlength="1200" aria-label="Запрос" value="${esc(promptText)}" placeholder="${dictating?'Продиктуйте вопрос и нажмите Enter':ai?'Спросите Luma…':'Что найти в интернете?'}">
 ${ib('dictate','mic','Голосовой ввод Windows · Win + H',dictating?'selected':'',19)}
 <button class="go" type="submit" title="Отправить" aria-label="Отправить" ${pendingId?'disabled':''}>${icon('send',18)}</button></form>`;
 const foot=`<div class="answerBar">
 ${ai?`<button class="contextSwitch ${options.useWeb?'selected':''}" data-a="context" aria-pressed="${!!options.useWeb}">${icon('search',14)} Интернет ${options.useWeb?'вкл.':'выкл.'}</button>`:`<span class="muted">${dictating?'Проверьте текст и нажмите Enter':'Википедия · DuckDuckGo'}</span>`}
 <span class="space"></span>${response.text?ib('speak','vol','Прочитать вслух')+ib('silence','mute','Остановить голос'):''}
 ${sentQuestion?btn('web','Весь поиск','arrow'):''}</div>`;
 let result=`<div class="welcome"><div class="orb">${icon('assistant',27)}</div><div><b>${dictating?'Слушает Windows':ai?'Задайте вопрос':'Чем помочь?'}</b>
 <span>${dictating?'После диктовки отправьте запрос':ai?(mode==='local'?'Локальная модель · '+esc(options.ollama):mode==='free'?'Бесплатная модель · лимиты провайдера':'Платная модель · '+esc(options.paid)):'Введите запрос или нажмите микрофон'}</span></div></div>`;
 if(pendingId)result=`<div class="welcome"><div class="orb pulse">${icon('assistant',25)}</div><b>Готовлю ответ…</b></div>`;
 else if(response.error)result=`<div class="answerText">${esc(response.error)}</div>`;
 else if(response.text)result=`<div class="answerText">${response.notice?`<p class="muted">${esc(response.notice)}</p>`:''}${esc(response.text)}
 <div class="links">${(response.sources||[]).map(s=>btn('wiki:'+s.id,esc(s.title),'arrow')).join('')}${response.instant?btn('web','DuckDuckGo','arrow'):''}</div></div>`;
 return head+`<div class="answer scroll" aria-live="polite">${result}</div>`+search+foot
}
function modelSettings(){
 const active=options.provider;
 const item=(id,label,hint)=>`<option value="${id}" ${active===id?'selected':''}>${label} · ${hint}</option>`;
 const provider=`<select aria-label="Модель" id="provider">
 ${item('web','Интернет','без ключа') }${item('local','Ollama','на ПК') }${item('free','OpenRouter','бесплатно') }${item('paid','OpenRouter','платно')}</select>`;
 const voice=`<select id="voiceMode" aria-label="Озвучка">${[['low','Атлас · низкий'],['system','Обычный'],['off','Без озвучки']].map(([id,t])=>`<option value="${id}" ${options.voiceMode===id?'selected':''}>${t}</option>`).join('')}</select>`;
 const cloud=active==='free'||active==='paid';
 return `<div class="toolbar">${ib('returnSettings','back','К настройкам')}<h2>Модели и голос</h2><span class="space"></span>${btn('goAsk','К поиску','assistant','primary')}</div>
 <div class="scroll settingsList">
 <div class="setrow"><span>Источник ответов</span>${provider}</div>
 ${active==='local'||active==='paid'?`<label class="setrow"><span>${cloud?'ID модели':'Модель в Ollama'}</span><input id="modelId" autocomplete="off" maxlength="128" value="${esc(cloud?options.paid:options.ollama)}" placeholder="${cloud?'Например, openai/gpt-4o-mini':'Например, llama3.2'}"></label>`:''}
 ${cloud?`<form id="keyForm" class="setrow"><input type="password" id="apiKey" autocomplete="off" maxlength="512" placeholder="${hasKey?'Ключ в памяти до выхода':'Введите ключ OpenRouter'}" aria-label="Ключ OpenRouter"><button type="submit" class="smallBtn">Сохранить</button>${hasKey?ib('forget','clear','Удалить ключ'):''}</form>`:''}
 <div class="setrow"><span>Голос Windows</span>${voice}${ib('sample','vol','Пример голоса')}</div>
 <div class="noteHint">${active==='local'?'Нужна запущенная Ollama с установленной моделью. Без веб-поиска вопрос остаётся на ПК.':cloud?(active==='free'?'openrouter/free · действуют лимиты. ':'Тарификация по условиям провайдера. ')+'Вопрос и выбранные веб-источники передаются в OpenRouter. Ключ хранится только до выхода из Luma.':'Краткие ответы из интернета работают без ключа. Для озвучки нужен русский голос Windows.'}</div>
 </div>`
}
function speech(text,preview=false){
 if(!text)return;
 if(options.voiceMode==='off'&&!preview)return;
 if(!native){toast('Озвучка доступна в приложении Windows');return}
 send('say:'+(options.voiceMode==='low'?'low:':'plain:')+text.slice(0,900))
}
function runQuestion(){
 if(pendingId)return;
 const q=$('#question').value.trim();if(!q)return;
 dictating=false;sentQuestion=promptText=q;
 const mode=useModel?options.provider:'web';
 if((mode==='free'||mode==='paid')&&!hasKey){render('models');toast('Введите ключ OpenRouter для этой сессии');return}
 if(!native){response={error:'Краткие ответы доступны в EXE. Можно открыть полный поиск.'};render();return}
 pendingId=fresh();response={};
 send('say:stop');
 send('ask:'+JSON.stringify({id:pendingId,query:q,mode,model:mode==='paid'?options.paid:options.ollama,search:mode==='web'||!!options.useWeb}));
 render()
}
function answerReceived(answer){
 if(!pendingId||pendingId!==answer.id)return;
 pendingId='';response=answer;
 if(page==='assistant'){
  render();if(answer.text&&!folded)speech(answer.text)
 }
}
function qrImage(url){
 const code=new LumaQR(-1,0);code.addData(url);code.make();
 let d='';const size=code.getModuleCount();
 for(let row=0;row<size;row++)for(let col=0;col<size;col++)if(code.isDark(row,col))d+=`M${col} ${row}h1v1h-1z`;
 return `<svg class="qrImage" role="img" aria-label="QR-код для телефона" viewBox="-4 -4 ${size+8} ${size+8}" shape-rendering="crispEdges"><rect x="-4" y="-4" width="${size+8}" height="${size+8}" fill="white"/><path d="${d}" fill="#10111d"/></svg>`
}
function receiveFiles(){
 const top=`<div class="toolbar">${ib('page:home','back','К панели')}<h2>С телефона на ПК</h2><span class="space"></span>${ib('inbox','folder','Открыть папку Загрузки / Luma')}</div>`;
 if(!phoneShare)return top+`<div class="transferIntro"><span class="orb">${icon('phone',25)}</span><b>Фото, видео и файлы</b>
 <div>Подключите телефон и ПК к одной сети. Приём по HTTP без шифрования. Используйте только доверенную сеть.</div>
 ${phoneStarting?'Открываю приём…':btn('startShare',phoneError?'Повторить':'Создать QR-код','phone','primary')}</div>`;
 return top+`<div class="transferBody">${qrImage(phoneShare.url)}<div>
 <b>Наведите камеру на код</b>
 <p class="ellipsis">${esc(phoneShare.name)} · <span id="expires">${fmt(Math.max(0,Math.ceil((phoneShare.expires-Date.now())/1000)))}</span></p>
 <p class="transferNote" id="arrivals">${esc(phoneShare.status)}</p>
 <div class="cluster">${btn('stopShare','Завершить','close') }${phoneShare.more?btn('nextShare','Другая сеть'):''}</div>
 </div></div>`
}
function startShare(){
 if(!native){toast('Для приёма файлов нужен EXE на компьютере');return}
 if(phoneStarting||phoneShare)return;
 phoneStarting=true;phoneError=false;send('share:start:'+phoneIndex);render('transfer')
}
function stopShare(){
 phoneRetry=false;
 if(phoneStarting||phoneShare)send('share:stop');
 phoneStarting=false;phoneShare=null;
}
function toolMessage(msg){
 if(msg.startsWith('share:')){
  const result=msg.slice(6);phoneStarting=false;
  if(result==='off'||result==='error'){
   phoneShare=null;phoneError=result==='error';
   if(page==='transfer'&&phoneRetry){phoneRetry=false;phoneIndex=(phoneIndex+1)%999;startShare();return}
   if(phoneError)toast('Не удалось открыть приём. Проверьте локальную сеть.');
  }else if(page==='transfer'){
   phoneShare={...JSON.parse(result),expires:Date.now()+600000,status:'До 512 МБ на файл. Сохранение в «Загрузки → Luma».'}
  }else{send('share:stop');return}
  if(page==='transfer')render()
 }
 if(msg.startsWith('arrived:')&&phoneShare){
  const [,count,name]=msg.split(':');phoneShare.status='Принято файлов — '+count+' · '+name;
  if($('#arrivals'))$('#arrivals').textContent=phoneShare.status
 }
 if(msg.startsWith('answer:'))answerReceived(JSON.parse(msg.slice(7)));
 if(msg.startsWith('key:')){hasKey=msg==='key:1';if(page==='models')render();toast(hasKey?'Ключ сохранён до выхода из Luma':'Ключ удалён')}
 if(msg.startsWith('startup:')){
  startupEnabled=msg==='startup:1';if(page==='settings')render()
 }
}
function toolAction(a,k){
 switch(a){
  case 'share':render('transfer');break;
  case 'startShare':phoneIndex=0;startShare();break;
  case 'inbox':if(native)send('share:folder');else toast('Папка доступна в Windows');break;
  case 'stopShare':stopShare();render();break;
  case 'nextShare':phoneRetry=true;send('share:stop');break;
  case 'startup':if(native)send(startupEnabled?'startup:off':'startup:on');else toast('Автозапуск доступен в Windows');break;
  case 'mode':
   if(pendingId)break;
   if(k==='ai'&&options.provider==='web'){render('models');break}
   useModel=k==='ai';response={};sentQuestion='';render();break;
  case 'goAsk':useModel=options.provider!=='web';response={};sentQuestion='';render('assistant');break;
  case 'context':options.useWeb=!options.useWeb;save();render();break;
  case 'returnSettings':render('settings');break;
  case 'models':render('models');break;
  case 'forget':send('key:');break;
  case 'sample':speech('Добрый день. Системы готовы. Чем могу помочь?',true);break;
  case 'speak':speech(response.text,true);break;
  case 'silence':send('say:stop');break;
  case 'wiki':send('wiki:'+k);break;
  case 'web':if(native)send('web:'+sentQuestion);else window.open('https://duckduckgo.com/?q='+encodeURIComponent(sentQuestion),'_blank','noopener,noreferrer');break;
  case 'dictate':
   if(!native){toast('Диктовка доступна в версии Windows');break}
   if(dictating){dictating=false;render();break}
   dictating=true;send('say:stop');render();$('#question').focus();send('dictate');break;
  case 'forecastMode':forecastMode=k;render();break;
 }
}
