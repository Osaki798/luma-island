/* Compile with -ffunction-sections and --gc-sections. No Windows services used. */
#include "src/luma.c"
static int regionUpdates,insideMessages,outsideMessages,failedTest;
static int pxMouse,pyMouse;
#define check(x) do{if(!(x)&&!failedTest)failedTest=__LINE__;}while(0)
H CreateRoundRectRgn(int x,int y,int r,int b,int w,int h){
 check(x>=0&&y>=0&&r>x&&b>y&&w==h);return (H)(ip)123;
}
int SetWindowRgn(H wnd,H r,int draw){check(draw==1&&r==(H)(ip)123);regionUpdates++;return 1;}
int DeleteObject(H obj){return obj!=0;}
int ScreenToClient(H wnd,POINT *pos){return 1;}
int GetCursorPos(POINT *p){p->x=pxMouse;p->y=pyMouse;return 1;}
int lstrlenW(Text s){int i=0;while(s[i])++i;return i;}
static int capture(H obj,Text s){
 if(same(s,L"inside"))insideMessages++;
 if(same(s,L"outside"))outsideMessages++;
 return 0;
}
static int fakeStart(u8 first,int type,Text path,H opts,Handler *cb){
 check(first&&type==0&&path==profile&&opts==0&&cb==&onEnvironment);return 0;
}
static int how;
int RegGetValueW(H root,Text key,Text name,u32 flags,u32 *type,H value,u32 *bytes){
 if(how==1&&same(name,L"pv"))copyText(value,*bytes/2,L"142.0.1.1");
 else if(!how&&same(name,L"EBWebView"))copyText(value,*bytes/2,L"C:\\Test\\142.0.1.1");
 else return 1;
 return 0;
}
int SHGetFolderPathW(H wnd,int kind,H token,u32 flags,W *out){
 check(kind==42);copyText(out,260,L"C:\\Test");return 0;
}
H LoadLibraryExW(Text p,H h,u32 flags){
 check(same(p,how?L"C:\\Test\\Microsoft\\EdgeWebView\\Application\\142.0.1.1\\EBWebView\\x64\\EmbeddedBrowserWebView.dll":L"C:\\Test\\142.0.1.1\\EBWebView\\x64\\EmbeddedBrowserWebView.dll"));
 return (H)(ip)1;
}
H GetProcAddress(H h,const char* name){return (H)fakeStart;}
int main(void){
 static Call table[34];
 table[33]=(Call)capture;Call *obj=table;browser=&obj;
 ready=1;width=570;height=376;
 shape(L"176,0,218,44,22");
 check(maskX==176&&maskY==0&&maskW==218&&maskH==44&&maskR==22);
 shape(L"176,0,218,44,22");check(regionUpdates==1);
 pxMouse=285;pyMouse=22;mouseUpdate();mouseUpdate();check(insideMessages==1);
 pxMouse=175;mouseUpdate();check(outsideMessages==1);
 pxMouse=176;pyMouse=0;mouseUpdate();check(insideMessages==1);
 shape(L"0,0,570,376,33");mouseUpdate();check(insideMessages==2);
 shape(L"0,0,999,400,40");shape(L"");shape(L"0,1,1,3,7");
 check(regionUpdates==2);
 pxMouse=83;pyMouse=200;
 shape(L"176,0,218,44,22");mouseUpdate();check(outsideMessages==2);
 for(int i=0;i<3;i++){dpi=96+24*i;check(px(44)==44+11*i);}
 check(startRuntime()==1);how=1;check(startRuntime()==1);how=2;check(startRuntime()==0);
 return failedTest;
}
