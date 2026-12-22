/* Luma Island 0.2.0 | Windows 10 and 11, x64 */
#include "win.h"
#define APP L"Luma Island"
#define CLASS_NAME L"LumaIsland.Native.02"
#define PAGE L"https://luma.example/index.html"
#define TRAY_MSG 0x8001
#define REVEAL_MSG 0x8002
#define FAIL_MSG 0x8003
#define HOT_ID 763
#define WM_CLOSE 16
#define TIMER_MOUSE 101
#define TIMER_REFRESH 102
#define TIMER_BOOT 103
#define WM_APPCOMMAND 0x319
static H module,window,controller,browser,environment,instanceMutex;
static TRAY tray;
static u32 taskbarCreated;
static int dpi,offset=12,ready,registered,expanded,inside,exiting,inMenu;
static int left,top,width,height,maskX,maskY,maskW,maskH,maskR,hasMask;
static W profile[1024],assets[1024],dllPath[1536];
static Text errorText;
static int px(int logical){return (logical*dpi+95)/96;}
static int minInt(int a,int b){return a<b?a:b;}
static int maxInt(int a,int b){return a>b?a:b;}
static void post(Text value){
 if(ready&&browser&&!exiting)call(browser,33,value);
}
static void problem(Text explanation){
 if(!errorText&&!exiting){errorText=explanation;PostMessageW(window,FAIL_MSG,0,0);}
}
static int installInterface(void){
 W folder[1024]={0};
 if(failed(SHGetFolderPathW(0,28,0,0,folder)))return 0;
 if(!append(folder,count(folder),L"\\LumaIsland"))return 0;
 CreateDirectoryW(folder,0);
 copyText(profile,count(profile),folder);
 copyText(assets,count(assets),folder);
 if(!append(profile,count(profile),L"\\Profile")||!append(assets,count(assets),L"\\UI-02"))return 0;
 CreateDirectoryW(assets,0);
 copyText(folder,count(folder),assets);
 if(!append(folder,count(folder),L"\\index.html"))return 0;
 H resource=FindResourceW(module,res(1),res(23));
 if(!resource)return 0;
 H bytes=LockResource(LoadResource(module,resource));
 u32 size=SizeofResource(module,resource),written=0;
 if(!bytes||!size)return 0;
 H file=CreateFileW(folder,0x40000000,1,0,2,0x80,0);
 if(file==(H)(ip)-1)return 0;
 int ok=WriteFile(file,bytes,size,&written,0);
 CloseHandle(file);
 return ok&&written==size;
}
static void volume(int level,int flip,int showError){
 static const GUID devices={0xbcde0395,0xe52f,0x467c,{0x8e,0x3d,0xc4,0x57,0x92,0x91,0x69,0x2e}};
 static const GUID enumerator={0xa95664d2,0x9614,0x4f35,{0xa7,0x46,0xde,0x8d,0xb6,0x36,0x17,0xe6}};
 static const GUID endpoint={0x5cdf2c82,0x841e,0x4546,{0x97,0x22,0x0c,0xf7,0x40,0x78,0x22,0x9a}};
 H e=0,device=0,v=0;
 int muted=0,ok=0;
 float scalar=0;
 if(failed(CoCreateInstance(&devices,0,1,&enumerator,&e))||!e)goto done;
 if(failed(call(e,4,0,1,&device))||!device)goto done;
 if(failed(call(device,3,&endpoint,23,(H)0,&v))||!v)goto done;
 if(failed(call(v,15,&muted)))goto done;
 if(level>=0){
  typedef int (*SetVolume)(H,float,const GUID*);
  SetVolume set=((SetVolume*)(*(H*)v))[7];
  if(failed(set(v,(float)level/100.f,0)))goto done;
  if(level>0&&muted)call(v,14,0,(H)0);
 }
 if(flip)call(v,14,!muted,(H)0);
 if(succeeded(call(v,9,&scalar))&&succeeded(call(v,15,&muted))){
  int val=minInt(100,maxInt(0,(int)(scalar*100.f+.5f)));
  W r[20]=L"sound:";int p=6;
  if(val==100)r[p++]='1';
  if(val>=10)r[p++]='0'+val/10%10;
  r[p++]='0'+val%10;r[p++]=':';r[p++]='0'+!!muted;r[p]=0;
  post(r);ok=1;
 }
done:
 release(v);release(device);release(e);
 if(!ok&&showError)post(L"info:Устройство вывода звука недоступно");
}
static void readClipboard(void){
 if(!OpenClipboard(window)){post(L"info:Буфер обмена занят");return;}
 H mem=GetClipboardData(13);
 W *s=mem?GlobalLock(mem):0,*msg=0;
 if(s){
  up n=GlobalSize(mem)/2,i=0;
  while(i<n&&i<=100000&&s[i])i++;
  if(i<=100000&&i<n){
   msg=GlobalAlloc(0,(i+11)*2);
   if(msg){copyText(msg,11,L"clipboard:");copyText(msg+10,i+1,s);}
  }
  GlobalUnlock(mem);
 }
 CloseClipboard();
 if(msg){post(msg);GlobalFree(msg);}
 else post(L"info:Вставьте текст длиной до 100 000 символов");
}
static void writeClipboard(Text value){
 int len=lstrlenW(value);
 if(len<=0||len>210000)return;
 H mem=GlobalAlloc(2,2*(len+1));
 W *dest=mem?GlobalLock(mem):0;
 if(dest){
  copyText(dest,len+1,value);GlobalUnlock(mem);
  if(OpenClipboard(window)){
   if(EmptyClipboard()&&SetClipboardData(13,mem))mem=0;
   CloseClipboard();
   if(!mem){post(L"info:Скопировано");return;}
  }
 }
 if(mem)GlobalFree(mem);
 post(L"info:Не удалось скопировать текст");
}
static void sizeBrowser(void){
 if(!controller)return;
 RECT r;GetClientRect(window,&r);
 typedef int (*Bounds)(H,RECT);
 Bounds set=((Bounds*)(*(H*)controller))[6];
 set(controller,r);
}
static void place(void){
 RECT area;
 if(!SystemParametersInfoW(48,0,&area,0)){area=(RECT){0,0,1024,768};}
 int w=minInt(px(570),area.right-area.left),h=minInt(px(376),area.bottom-area.top);
 int x=area.left+(area.right-area.left-w)/2,y=maxInt(area.top,minInt(area.top+px(offset),area.bottom-h));
 if(x==left&&y==top&&w==width&&h==height)return;
 left=x;top=y;width=w;height=h;
 if(window){
  SetWindowPos(window,(H)(ip)-1,x,y,w,h,0x0010);
  sizeBrowser();
  if(controller)call(controller,23);
  post(L"size");
 }
}
static void shape(Text spec){
 int v[5];
 for(int i=0;i<5;i++){
  v[i]=number(&spec);
  if(v[i]<0||v[i]>16000||(i<4&&*spec++!=','))return;
 }
 if(*spec||v[2]<40||v[3]<20||v[0]+v[2]>width+3||v[1]+v[3]>height+3)return;
 if(hasMask&&maskX==v[0]&&maskY==v[1]&&maskW==v[2]&&maskH==v[3]&&maskR==v[4])return;
 int round=2*minInt(v[4],v[3]/2);
 H region=CreateRoundRectRgn(v[0],v[1],v[0]+v[2]+1,v[1]+v[3]+1,round,round);
 if(region){
  if(SetWindowRgn(window,region,1)){
   maskX=v[0];maskY=v[1];maskW=v[2];maskH=v[3];maskR=v[4];hasMask=1;
  }else DeleteObject(region);
 }
}
static void mouseUpdate(void){
 // WebView2 can miss a pointerleave when Windows clips its parent between frames.
 POINT p;
 if(!hasMask||inMenu||!GetCursorPos(&p)||!ScreenToClient(window,&p))return;
 int dx=maxInt(0,maxInt(maskX+maskR-p.x,p.x-(maskX+maskW-maskR-1)));
 int dy=maxInt(0,maxInt(maskY+maskR-p.y,p.y-(maskY+maskH-maskR-1)));
 int hit=dx*dx+dy*dy<=maskR*maskR;
 if(hit!=inside){inside=hit;post(inside?L"inside":L"outside");}
}
static void reveal(Text what){
 if(!ready)return;
 if(!expanded||!same(what,L"toggle")){
  SetForegroundWindow(window);call(controller,12,0);
 }
 post(what);
}
static void launch(Text target){
 if((ip)ShellExecuteW(window,L"open",target,0,0,1)<=32)post(L"info:Не удалось открыть параметры");
}
static void notifyTimer(void){
 tray.flags=16;tray.infoFlags=1;tray.duration=5000;
 copyText(tray.heading,count(tray.heading),APP);
 copyText(tray.info,count(tray.info),L"Время вышло. Сделайте перерыв!");
 Shell_NotifyIconW(1,&tray);tray.flags=7;
}
static void handle(Text message){
 if(starts(message,L"rect:")){shape(message+5);return;}
 if(starts(message,L"offset:")){
  Text p=message+7;int n=number(&p);
  if(!*p&&n>=0&&n<=64){offset=n;place();}return;
 }
 if(same(message,L"closed")){expanded=0;return;}
 if(same(message,L"ready")){
  if(ready)return;
  ready=1;KillTimer(window,TIMER_BOOT);
  ShowWindow(window,4);SetTimer(window,TIMER_MOUSE,65,0);SetTimer(window,TIMER_REFRESH,1100,0);
  volume(-1,0,0);
  return;
 }
 if(!ready)return;
 if(same(message,L"opened")){
  expanded=1;volume(-1,0,0);
  if(!registered)post(L"info:Ctrl + Alt + I занято. Используйте значок в трее.");
 }
 else if(same(message,L"quit"))PostMessageW(window,WM_CLOSE,0,0);
 else if(same(message,L"timerDone"))notifyTimer();
 else if(same(message,L"readClip"))readClipboard();
 else if(starts(message,L"writeClip:"))writeClipboard(message+10);
 else if(same(message,L"mute"))volume(-1,1,1);
 else if(starts(message,L"volume:")){
  Text p=message+7;int n=number(&p);if(!*p&&n>=0&&n<=100)volume(n,0,1);
 }
 else if(same(message,L"settings:wifi"))launch(L"ms-settings:network-wifi");
 else if(same(message,L"settings:bt"))launch(L"ms-settings:bluetooth");
 else if(same(message,L"settings:display"))launch(L"ms-settings:display");
 else if(same(message,L"settings:time"))launch(L"ms-settings:dateandtime");
 else if(same(message,L"settings:sound"))launch(L"ms-settings:sound");
 else if(same(message,L"attribution"))launch(L"https://open-meteo.com/");
 else if(same(message,L"media:play"))SendMessageW(window,WM_APPCOMMAND,(up)window,14<<16);
 else if(same(message,L"media:next"))SendMessageW(window,WM_APPCOMMAND,(up)window,11<<16);
 else if(same(message,L"media:prev"))SendMessageW(window,WM_APPCOMMAND,(up)window,12<<16);
}
/* The callback objects live for the entire process. */
typedef struct Handler Handler;
typedef struct {
 int (*query)(Handler*,const GUID*,H*);
 u32 (*add)(Handler*);
 u32 (*dec)(Handler*);
 int (*invoke)(Handler*,up,H);
} Handlers;
struct Handler {const Handlers *methods;GUID iid;u32 refs;};
static u32 addRef(Handler* me){return __atomic_add_fetch(&me->refs,1,__ATOMIC_RELAXED);}
static u32 dropRef(Handler* me){return __atomic_sub_fetch(&me->refs,1,__ATOMIC_RELAXED);}
static int equalGUID(const GUID*a,const GUID*b){
 if(a->a!=b->a||a->b!=b->b||a->c!=b->c)return 0;
 for(int i=0;i<8;i++)if(a->rest[i]!=b->rest[i])return 0;
 return 1;
}
static int queryInterface(Handler* me,const GUID* id,H *out){
 static const GUID unknown={0,0,0,{0xc0,0,0,0,0,0,0,0x46}};
 if(!out)return (int)0x80004003;
 *out=0;
 if(equalGUID(id,&unknown)||equalGUID(id,&me->iid)){*out=me;addRef(me);return 0;}
 return (int)0x80004002;
}
#define HANDLER(name,...) static int name##Call(Handler*,up,H); \
 static const Handlers name##Methods={queryInterface,addRef,dropRef,name##Call}; \
 static Handler name={&name##Methods,{__VA_ARGS__},1}; \
 static int name##Call(Handler* self __attribute__((unused)),up sender __attribute__((unused)),H arg)
HANDLER(onMessage,0x57213f19,0x00e6,0x49fa,{0x8e,0x07,0x89,0x8e,0xa0,0x1e,0xcb,0xd2}){
 W *src=0,*message=0;
 if(!exiting&&arg&&succeeded(call(arg,3,&src))&&same(src,PAGE)
     &&succeeded(call(arg,5,&message))&&message&&lstrlenW(message)<210100)handle(message);
 CoTaskMemFree(src);CoTaskMemFree(message);return 0;
}
HANDLER(onNavigate,0x9adbe429,0xf36d,0x432b,{0x9d,0xdc,0xf8,0x88,0x1f,0xbd,0x76,0xe3}){
 W *uri=0;
 if(arg&&(failed(call(arg,3,&uri))||!same(uri,PAGE)))call(arg,8,1);
 CoTaskMemFree(uri);return 0;
}
HANDLER(onPopup,0xd4c185fe,0xc81c,0x4989,{0x97,0xaf,0x2d,0x3f,0xa7,0xab,0x56,0x51}){
 if(arg)call(arg,6,1);
 return 0;
}
HANDLER(onController,0x6c4819f3,0xc9b7,0x4260,{0x81,0x27,0xc9,0xf5,0xbd,0xe7,0xf6,0x8c}){
 static const GUID view3={0xa0d6df20,0x3b92,0x416d,{0xaa,0x0c,0x43,0x7a,0x9c,0x72,0x78,0x57}};
 H v3=0,settings=0;ip token=0;
 if(exiting)return 0;
 if(failed(sender)||!arg)goto fail;
 controller=arg;call(controller,1);
 if(failed(call(controller,25,&browser))||!browser)goto fail;
 if(failed(call(browser,0,&view3,&v3))||!v3)goto fail;
 // ICoreWebView2_3::SetVirtualHostNameToFolderMapping. Only our embedded page is served.
 if(failed(call(v3,71,L"luma.example",assets,0)))goto fail;
 release(v3);v3=0;
 if(succeeded(call(browser,3,&settings))&&settings){
  call(settings,6,1);call(settings,8,0);call(settings,10,0);call(settings,12,0);
  call(settings,14,0);call(settings,16,0);call(settings,18,0);release(settings);
 }
 if(failed(call(browser,7,&onNavigate,&token))||failed(call(browser,44,&onPopup,&token))
     ||failed(call(browser,34,&onMessage,&token)))goto fail;
 sizeBrowser();call(controller,4,1);
 if(failed(call(browser,5,PAGE)))goto fail;
 return 0;
fail:
 release(v3);problem(L"Не удалось открыть интерфейс. Обновите Microsoft Edge WebView2 Runtime и запустите Luma снова.");
 return 0;
}
HANDLER(onEnvironment,0x4e8a3389,0xc9d8,0x4bd2,{0xb6,0xb5,0x12,0x4f,0xee,0x6c,0xc1,0x4d}){
 if(exiting)return 0;
 if(succeeded(sender)&&arg){
  environment=arg;call(environment,1);
  if(succeeded(call(environment,3,window,&onController)))return 0;
 }
 problem(L"Не удалось создать окно WebView2. Проверьте установку среды и доступ к локальному профилю.");
 return 0;
}
static int startRuntime(void){
 // Resolve the installed Evergreen client, without a separate SDK download.
 // This internal runtime entry point is version-dependent.
 static const W key[]=L"SOFTWARE\\Microsoft\\EdgeUpdate\\ClientState\\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
 typedef int (*StartWebView)(u8,int,Text,H,Handler*);
 static const W versionKey[]=L"SOFTWARE\\Microsoft\\EdgeUpdate\\Clients\\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
 for(int attempt=0;attempt<4;attempt++){
  int user=attempt%2;
  H root=(H)(ip)(int)(user?0x80000001u:0x80000002u);
  u32 size=sizeof(dllPath);
  if(attempt<2){
   if(RegGetValueW(root,key,L"EBWebView",0x20002,0,dllPath,&size))continue;
  }else{
   W version[96]={0};size=sizeof(version);
   if(RegGetValueW(root,versionKey,L"pv",0x20002,0,version,&size)||!version[0])continue;
   int ok=1;
   for(int i=0;version[i];i++)if(version[i]!='.'&&(version[i]<'0'||version[i]>'9'))ok=0;
   if(!ok||failed(SHGetFolderPathW(0,user?28:42,0,0,dllPath)))continue;
   if(!append(dllPath,count(dllPath),L"\\Microsoft\\EdgeWebView\\Application\\")||!append(dllPath,count(dllPath),version))continue;
  }
  if(lstrlenW(dllPath)<4||dllPath[1]!=':'||dllPath[2]!='\\')continue;
  if(!append(dllPath,count(dllPath),L"\\EBWebView\\x64\\EmbeddedBrowserWebView.dll"))continue;
  H client=LoadLibraryExW(dllPath,0,0x900);
  if(!client)continue;
  StartWebView start=(StartWebView)GetProcAddress(client,"CreateWebViewEnvironmentWithOptionsInternal");
  if(start&&succeeded(start(1,0,profile,0,&onEnvironment)))return 1;
 }
 return 0;
}
static void trayMenu(void){
 POINT pos;
 if(!GetCursorPos(&pos))return;
 H menu=CreatePopupMenu();if(!menu)return;
 AppendMenuW(menu,0,1,L"Развернуть");
 AppendMenuW(menu,0,2,L"Настройки");
 AppendMenuW(menu,0x800,0,0);
 AppendMenuW(menu,0,3,L"Выйти из Luma");
 inMenu=1;SetForegroundWindow(window);
 int cmd=TrackPopupMenu(menu,0x102,pos.x,pos.y,0,window,0);
 PostMessageW(window,0,0,0);DestroyMenu(menu);inMenu=0;
 if(cmd==1)reveal(L"open");
 if(cmd==2)reveal(L"settings");
 if(cmd==3)PostMessageW(window,WM_CLOSE,0,0);
}
static ip procedure(H hwnd,u32 message,up wp,ip lp){
 if(taskbarCreated&&message==taskbarCreated){Shell_NotifyIconW(0,&tray);return 0;}
 switch(message){
 case TRAY_MSG:
  if(lp==0x202)reveal(L"toggle");
  if(lp==0x205)trayMenu();
  return 0;
 case REVEAL_MSG: reveal(L"open");return 0;
 case FAIL_MSG:
  if(errorText)MessageBoxW(0,errorText,APP,0x10010);
  PostMessageW(hwnd,WM_CLOSE,0,0);return 0;
 case 0x312:if(wp==HOT_ID)reveal(L"toggle");return 0;
 case 6:if(ready&&!inMenu)post((wp&0xffff)?L"active":L"hide");break;
 case 0x113:
  if(wp==TIMER_MOUSE)mouseUpdate();
  else if(wp==TIMER_REFRESH){if(expanded)volume(-1,0,0);}
  else if(wp==TIMER_BOOT)problem(L"Интерфейс не открылся за 30 секунд. Проверьте Microsoft Edge WebView2 Runtime.");
  return 0;
 case 0x7e:case 0x1a:if(window)place();break;
 case 0x0014:if(ready)return 1;break;
 case WM_CLOSE:
  if(exiting)return 0;
  exiting=1;ready=0;
  KillTimer(hwnd,TIMER_MOUSE);KillTimer(hwnd,TIMER_REFRESH);KillTimer(hwnd,TIMER_BOOT);
  if(registered)UnregisterHotKey(hwnd,HOT_ID);
  Shell_NotifyIconW(2,&tray);
  if(controller)call(controller,24);
  release(browser);release(controller);release(environment);
  browser=controller=environment=0;
  break;
 case 2:PostQuitMessage(0);return 0;
 }
 return DefWindowProcW(hwnd,message,wp,lp);
}
void entry(void){
 instanceMutex=CreateMutexW(0,0,L"Local\\LumaIsland_7576C47B");
 if(instanceMutex&&GetLastError()==183){
  H prior=FindWindowW(CLASS_NAME,APP);
  if(prior)PostMessageW(prior,REVEAL_MSG,0,0);
  else MessageBoxW(0,L"Luma уже запущена. Проверьте значок в трее.",APP,0x40);
  ExitProcess(0);
 }
 if(failed(CoInitializeEx(0,2))){MessageBoxW(0,L"Не удалось открыть COM.",APP,16);ExitProcess(1);}
 module=GetModuleHandleW(0);
 dpi=(int)GetDpiForSystem();if(dpi<72||dpi>768)dpi=96;
 place();
 WINCLASS cls={0};
 cls.length=sizeof(cls);cls.title=CLASS_NAME;cls.procedure=procedure;cls.module=module;
 cls.cursor=LoadCursorW(0,res(32512));cls.icon=LoadIconW(module,res(1));cls.smallIcon=cls.icon;
 cls.brush=CreateSolidBrush(0x161211);
 if(!RegisterClassExW(&cls)){MessageBoxW(0,L"Ошибка регистрации окна.",APP,16);ExitProcess(1);}
 window=CreateWindowExW(0x88,CLASS_NAME,APP,0x82000000u,left,top,width,height,0,0,module,0);
 if(!window){MessageBoxW(0,L"Ошибка создания окна.",APP,16);ExitProcess(1);}
 tray.size=sizeof(tray);tray.owner=window;tray.id=1;tray.message=TRAY_MSG;tray.icon=cls.icon;tray.flags=7;
 copyText(tray.tip,count(tray.tip),L"Luma Island  ·  Ctrl + Alt + I");
 taskbarCreated=RegisterWindowMessageW(L"TaskbarCreated");
 Shell_NotifyIconW(0,&tray);
 registered=RegisterHotKey(window,HOT_ID,0x4003,0x49);
 expanded=1;
 SetTimer(window,TIMER_BOOT,30000,0);
 if(!installInterface())problem(L"Не удалось записать интерфейс. Проверьте доступ к папке %LOCALAPPDATA%\\LumaIsland.");
 else if(!startRuntime()){
  if(MessageBoxW(0,L"Не найдена совместимая среда Microsoft Edge WebView2 Runtime x64. Открыть страницу загрузки Microsoft?",APP,0x10034)==6)
   launch(L"https://developer.microsoft.com/microsoft-edge/webview2/");
  PostMessageW(window,WM_CLOSE,0,0);
 }
 MSG msg;
 while(GetMessageW(&msg,0,0,0)>0){TranslateMessage(&msg);DispatchMessageW(&msg);}
 CoUninitialize();if(instanceMutex)CloseHandle(instanceMutex);ExitProcess(0);
}
