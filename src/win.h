/* Win64 types used by the standalone Luma host. No C runtime dependency. */
typedef unsigned char u8;
typedef unsigned short W;
typedef unsigned int u32;
typedef unsigned long long up;
typedef long long ip;
typedef void *H;
typedef const W *Text;
typedef struct {int x,y;} POINT;
typedef struct {int left,top,right,bottom;} RECT;
typedef struct {u32 a; W b,c; u8 rest[8];} GUID;
typedef struct {H window;u32 message;up wp;ip lp;u32 time;POINT pt;u32 reserved;} MSG;
typedef ip (*Proc)(H,u32,up,ip);
typedef struct {u32 length,style;Proc procedure;int classExtra,windowExtra;H module,icon,cursor,brush;Text menu,title;H smallIcon;} WINCLASS;
typedef struct {
 u32 size;H owner;u32 id,flags,message;H icon;W tip[128];u32 state,mask;W info[256];u32 duration;W heading[64];u32 infoFlags;GUID guid;H balloon;
} TRAY;
_Static_assert(sizeof(void*)==8 && sizeof(L"0")==4 && sizeof(GUID)==16,"Win64 ABI with 16-bit wide characters required");
_Static_assert(sizeof(MSG)==48 && sizeof(WINCLASS)==80 && sizeof(TRAY)==976,"Win64 structure packing required");
#define count(a) ((int)(sizeof(a)/sizeof((a)[0])))
#define res(n) ((Text)(up)(n))
#define code(v) ((int)(v))
#define succeeded(x) ((int)(x)>=0)
#define failed(x) ((int)(x)<0)
#define api(lib,ret,name,args) extern ret name args
api(KERNEL32,void,ExitProcess,(u32)) __attribute__((noreturn));
api(KERNEL32,H,GetModuleHandleW,(Text));
api(KERNEL32,H,CreateMutexW,(H,int,Text));
api(KERNEL32,u32,GetLastError,(void));
api(KERNEL32,H,LoadLibraryExW,(Text,H,u32));
api(KERNEL32,H,GetProcAddress,(H,const char*));
api(KERNEL32,int,CloseHandle,(H));
api(KERNEL32,int,CreateDirectoryW,(Text,H));
api(KERNEL32,H,CreateFileW,(Text,u32,u32,H,u32,u32,H));
api(KERNEL32,int,WriteFile,(H,const void*,u32,u32*,H));
api(KERNEL32,H,FindResourceW,(H,Text,Text));
api(KERNEL32,H,LoadResource,(H,H));
api(KERNEL32,H,LockResource,(H));
api(KERNEL32,u32,SizeofResource,(H,H));
api(KERNEL32,H,GlobalAlloc,(u32,up));
api(KERNEL32,H,GlobalFree,(H));
api(KERNEL32,H,GlobalLock,(H));
api(KERNEL32,int,GlobalUnlock,(H));
api(KERNEL32,up,GlobalSize,(H));
api(KERNEL32,int,lstrlenW,(Text));
api(ADVAPI32,int,RegGetValueW,(H,Text,Text,u32,u32*,H,u32*));
api(USER32,int,MessageBoxW,(H,Text,Text,u32));
api(USER32,int,SystemParametersInfoW,(u32,u32,H,u32));
api(USER32,u32,GetDpiForSystem,(void));
api(USER32,int,RegisterHotKey,(H,int,u32,u32));
api(USER32,int,UnregisterHotKey,(H,int));
api(USER32,W,RegisterClassExW,(const WINCLASS*));
api(USER32,H,CreateWindowExW,(u32,Text,Text,u32,int,int,int,int,H,H,H,H));
api(USER32,H,FindWindowW,(Text,Text));
api(USER32,ip,DefWindowProcW,(H,u32,up,ip));
api(USER32,int,GetMessageW,(MSG*,H,u32,u32));
api(USER32,int,TranslateMessage,(const MSG*));
api(USER32,ip,DispatchMessageW,(const MSG*));
api(USER32,int,PostMessageW,(H,u32,up,ip));
api(USER32,ip,SendMessageW,(H,u32,up,ip));
api(USER32,void,PostQuitMessage,(int));
api(USER32,H,LoadCursorW,(H,Text));
api(USER32,H,LoadIconW,(H,Text));
api(USER32,int,ShowWindow,(H,int));
api(USER32,int,SetWindowPos,(H,H,int,int,int,int,u32));
api(USER32,int,SetWindowRgn,(H,H,int));
api(USER32,int,SetForegroundWindow,(H));
api(USER32,int,GetClientRect,(H,RECT*));
api(USER32,int,GetCursorPos,(POINT*));
api(USER32,int,ScreenToClient,(H,POINT*));
api(USER32,up,SetTimer,(H,up,u32,H));
api(USER32,int,KillTimer,(H,up));
api(USER32,u32,RegisterWindowMessageW,(Text));
api(USER32,H,CreatePopupMenu,(void));
api(USER32,int,AppendMenuW,(H,u32,up,Text));
api(USER32,int,TrackPopupMenu,(H,u32,int,int,int,H,const RECT*));
api(USER32,int,DestroyMenu,(H));
api(USER32,int,OpenClipboard,(H));
api(USER32,int,CloseClipboard,(void));
api(USER32,H,GetClipboardData,(u32));
api(USER32,int,EmptyClipboard,(void));
api(USER32,H,SetClipboardData,(u32,H));
api(GDI32,H,CreateRoundRectRgn,(int,int,int,int,int,int));
api(GDI32,H,CreateSolidBrush,(u32));
api(GDI32,int,DeleteObject,(H));
api(SHELL32,int,Shell_NotifyIconW,(u32,TRAY*));
api(SHELL32,int,SHGetFolderPathW,(H,int,H,u32,W*));
api(SHELL32,H,ShellExecuteW,(H,Text,Text,Text,Text,int));
api(OLE32,int,CoInitializeEx,(H,u32));
api(OLE32,void,CoUninitialize,(void));
api(OLE32,int,CoCreateInstance,(const GUID*,H,u32,const GUID*,H*));
api(OLE32,void,CoTaskMemFree,(H));

/* COM slots follow IUnknown and WebView2's published native ABI. Use typed
   calls for structs and floats rather than passing such arguments as scalars. */
typedef int (*Call)(H,...);
#define call(o,i,...) ((*(Call **)(o))[i])((o), ##__VA_ARGS__)
static void release(H obj){if(obj)call(obj,2);}
static int same(Text a,Text b){
 if(!a || !b)return 0;
 while(*a && *a==*b){a++;b++;}
 return *a==*b;
}
static int starts(Text a,Text prefix){
 while(*prefix)if(*a++!=*prefix++)return 0;
 return 1;
}
static void copyText(W *dest,int n,Text value){
 if(!dest||!n)return;
 while(--n>0&&*value)*dest++=*value++;
 *dest=0;
}
static int append(W *dest,int n,Text value){
 int len=lstrlenW(dest);
 if(len+lstrlenW(value)>=n)return 0;
 copyText(dest+len,n-len,value);
 return 1;
}
static int number(Text *at){
 Text s=*at;
 int v=0;
 if(*s<'0'||*s>'9')return -1;
 while(*s>='0'&&*s<='9'){
  if(v>16000)return -1;
  v=v*10+(*s++-'0');
 }
 *at=s;return v;
}
